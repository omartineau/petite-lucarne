import { gunzipSync } from 'node:zlib';
import { XMLParser } from 'fast-xml-parser';
import { parId } from './chaines.js';
import { jourTele, typo } from './dates.js';
import { typeDe, typePrecis } from './types.js';
import { transaction, ecrireEtat } from './db.js';

const SOURCE = 'https://xmltvfr.fr/xmltv/xmltv_tnt.xml.gz';
const LISTES = new Set(['programme', 'channel', 'category', 'title', 'sub-title', 'desc', 'country', 'icon', 'rating', 'actor', 'director', 'presenter']);

const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false,
  isArray: (n) => LISTES.has(n), processEntities: { enabled: true, maxTotalExpansions: 1e7, maxExpandedLength: 1e8 },
});
const texte = (x) => String((typeof x === 'object' ? x?.['#text'] : x) ?? '').trim();
const premier = (l) => texte(l?.[0]) || null;

export function instant(s) {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d) ([+-]\d\d)(\d\d)$/.exec(s ?? '');
  return m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]}:${m[8]}`) : NaN;
}

// Les sources n'écrivent pas les titres pareil : « Alex Hugo (Seuls au monde) S7 (3/4) »
// chez l'une, titre + sous-titre + numéro chez l'autre. On ramène tout à la même forme.
// « S2 | Finlande » devient « Finlande », et « S14 » seul ne dit rien d'utile.
export const sansSaison = (s) => s?.replace(/^S\d+\s*(\||$)\s*/, '').trim() || null;

export function decouperTitre(brut) {
  let t = brut.trim(), saison = null, episode = null, sousTitre = null;
  let m = /\s+S(\d+)(?:\s*[E(]\s*(?:n°\s*)?(\d+)(?:\/\d+)?\)?)?$/.exec(t);
  if (m) { saison = +m[1]; episode = m[2] ? +m[2] : null; t = t.slice(0, m.index); }
  else if ((m = /\s+\((?:n°\s*(?=\d+\))|(?=\d+\/))(\d+)(?:\/\d+)?\)$/.exec(t))) { episode = +m[1]; t = t.slice(0, m.index); }
  if ((saison !== null || episode !== null) && (m = /^(.+?)\s+\((.+)\)$/.exec(t))) { t = m[1]; sousTitre = m[2]; }
  return { titre: t, sousTitre, saison, episode };
}
export const cleTitre = (t) =>
  t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function lireXmltv(xml) {
  const vus = new Set(), sortie = [];
  for (const p of parser.parse(xml).tv?.programme ?? []) {
    const chaine = p['@channel'], debut = instant(p['@start']), fin = instant(p['@stop']);
    const brut = premier(p.title);
    if (!parId.has(chaine) || !brut || !(fin > debut) || vus.has(chaine + debut)) continue;
    vus.add(chaine + debut);
    const t = decouperTitre(brut);
    const num = /^(\d*)\s*\.\s*(\d*)/.exec(texte(p['episode-num']?.[0] ?? p['episode-num']));
    let resume = premier(p.desc);
    const tete = resume && /^«\s*(.+?)\s*»\s*/.exec(resume);
    if (tete) resume = resume.slice(tete[0].length) || null;
    const cr = p.credits ?? {};
    const image = p.icon?.[0]?.['@src']?.replace(/^http:/, 'https:');
    sortie.push({
      chaine, debut, fin, jour: jourTele(debut), titre: typo(t.titre),
      // Arte met souvent le titre allemand en sous-titre.
      sous_titre: typo((chaine === 'Arte.fr' ? null : sansSaison(premier(p['sub-title']))) ?? t.sousTitre ?? (tete ? tete[1] : null)),
      cle: cleTitre(t.titre) || t.titre, resume: typo(resume),
      genre: (p.category ?? []).map(texte).filter((g) => g && !g.includes('<')).slice(0, 2).join(', ') || null,
      pays: premier(p.country), annee: texte(p.date).slice(0, 4) || null,
      saison: t.saison ?? (num?.[1] ? +num[1] + 1 : null), episode: t.episode ?? (num?.[2] ? +num[2] + 1 : null),
      image: image?.startsWith('https://') ? image : null,
      csa: texte(p.rating?.[0]?.value) || null,
      avec: [...(cr.director ?? []), ...(cr.presenter ?? []), ...(cr.actor ?? [])].map(texte).filter(Boolean).slice(0, 5).join(', ') || null,
    });
  }
  return sortie;
}

const COLS = ['chaine', 'debut', 'fin', 'jour', 'titre', 'sous_titre', 'cle', 'resume', 'genre', 'pays', 'annee', 'saison', 'episode', 'image', 'csa', 'avec', 'type'];

export function enregistrer(db, programmes) {
  transaction(db, () => {
    db.exec('DELETE FROM programmes');
    const ins = db.prepare(`INSERT INTO programmes (${COLS}) VALUES (${COLS.map(() => '?')})`);
    // Un genre précis déjà vu pour ce titre l'emporte sur un genre vague (« Policier », « Information »).
    const retenir = db.prepare('INSERT INTO types VALUES (?,?) ON CONFLICT(cle) DO UPDATE SET type = excluded.type');
    for (const p of programmes) { const t = typePrecis(p.genre); if (t) retenir.run(p.cle, t); }
    const connus = new Map(db.prepare('SELECT * FROM types').all().map((t) => [t.cle, t.type]));
    for (const p of programmes) ins.run(...COLS.map((c) => (c === 'type' ? typePrecis(p.genre) ?? connus.get(p.cle) ?? typeDe(p) : p[c])));
    // Un choix dont l'horaire a un peu bougé suit son programme ; un choix déprogrammé disparaît.
    const proche = db.prepare(`SELECT debut, jour FROM programmes WHERE chaine = ? AND cle = ?
      AND abs(debut - ?) <= 5400000 ORDER BY abs(debut - ?) LIMIT 1`);
    for (const c of db.prepare('SELECT rowid AS r, * FROM choix WHERE debut >= ?').all(Date.now())) {
      const n = proche.get(c.chaine, c.cle, c.debut, c.debut);
      if (!n) db.prepare('DELETE FROM choix WHERE rowid = ?').run(c.r);
      else if (n.debut !== c.debut) db.prepare('UPDATE OR REPLACE choix SET debut = ?, jour = ? WHERE rowid = ?').run(n.debut, n.jour, c.r);
    }
  });
}

export async function importer(db) {
  const r = await fetch(process.env.XMLTV_URL || SOURCE, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`XMLTV : réponse ${r.status}`);
  const programmes = lireXmltv(gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8'));
  // Un fichier vide ou tronqué ne doit pas effacer une grille valable.
  const futurs = programmes.filter((p) => p.debut > Date.now()).length;
  if (futurs < 1000) throw new Error(`XMLTV : seulement ${futurs} programmes à venir, import abandonné`);
  enregistrer(db, programmes);
  ecrireEtat(db, 'import', new Date().toISOString());
  return programmes.length;
}
