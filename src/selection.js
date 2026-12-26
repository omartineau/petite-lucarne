import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { parId } from './chaines.js';
import { avisDe, transaction } from './db.js';
import { heure, jourLong, jourTele, minutes, plusJours, typo } from './dates.js';

const MODELE = process.env.MODELE_IA || 'claude-haiku-5-5';
const PAR_JOUR = 3;
const EXCLUS = /météo|journal|infos|clips|dessin|anim(é|ation)|enfant|jeunesse|téléréalité|télé-réalité|sport|football|rugby|golf|indéterminé|débat|politique|loterie|téléachat|^fin$/i;

const Reponse = z.object({
  choix: z.array(z.object({
    id: z.number().int().describe('Numéro du programme dans la liste'),
    accroche: z.string().describe('Deux phrases qui donnent envie, 45 mots au plus'),
    raison: z.string().describe('Pourquoi ce programme lui correspond, 12 mots au plus'),
    interet: z.number().int().describe('De 1 (sympathique) à 5 (à ne pas manquer)'),
  })),
});

const CONSIGNES = `Tu prépares la sélection télé d'une téléspectatrice française qui dit souvent « il n'y a jamais rien de beau à la télé ». Ton rôle : trouver dans la grille ce qui lui plaira vraiment et lui donner envie de le regarder.

Choisir
- Pour chaque jour de la grille, retiens 2 ou 3 programmes, dont au moins un en soirée (à partir de 20 h 30). Les autres peuvent être l'après-midi. Un jour pauvre peut n'en avoir qu'un.
- Ses goûts écrits et ses avis priment. Un avis « aime » vaut aussi pour ce qui ressemble au programme ; un avis « n'aime pas » écarte aussi ce qui lui ressemble de près.
- Varie les genres et les chaînes sur la semaine. Ne propose un même titre qu'une fois, sauf un feuilleton qui se poursuit.
- N'inclus rien qui contredise ce qu'elle n'aime pas, même pour remplir un jour.

Écrire
- Adresse-toi à elle en la vouvoyant, dans un français simple et chaleureux, comme une amie qui connaît bien la télé.
- L'accroche dit de quoi il s'agit, puis ce qui rend ce programme attirant : un lieu, une intrigue, une question, une ambiance. Pas de superlatifs publicitaires, pas de points d'exclamation, et ne dévoile pas la fin.
- N'affirme que ce que la grille indique. N'invente ni acteur, ni prix, ni rediffusion, ni lieu.
- L'horaire et la chaîne sont déjà affichés à côté : n'en parle pas, et ne parle pas du moment de la journée.
- Le genre est déjà affiché à côté : n'écris pas « Ce documentaire… », « Une série qui… » ni « Une comédie… ». Parle du contenu.
- La raison relie le programme à ce qu'elle a dit aimer, ou à un programme qu'elle a aimé, sans répéter l'accroche. Par exemple : « Vous aimez les enquêtes en région : direction Chartres ».`;

export function candidats(db, personne, jours) {
  const refuses = new Set(avisDe(db, personne.id).filter((a) => a.valeur < 0).map((a) => a.cle));
  const sortie = [];
  for (const jour of jours) {
    const vus = new Set();
    for (const p of db.prepare('SELECT * FROM programmes WHERE jour = ? ORDER BY debut').all(jour)) {
      const m = minutes(p.debut), dur = (p.fin - p.debut) / 6e4;
      const soir = m >= 20 * 60 + 30;
      if (!personne.chaines.includes(p.chaine) || refuses.has(p.cle) || vus.has(p.cle)) continue;
      if (p.debut < Date.now() || m < 13 * 60 || m > 23 * 60 || dur < (soir ? 20 : 45)) continue;
      if ((!p.genre && !p.resume) || EXCLUS.test(p.genre ?? '') || /^-?(16|18)$/.test(p.csa ?? '')) continue;
      vus.add(p.cle);
      sortie.push(p);
    }
  }
  return sortie;
}

function demande(personne, avis, liste, dejaChoisis) {
  const noms = (v) => avis.filter((a) => a.valeur === v).slice(0, 60).map((a) => `${a.titre}${a.genre ? ` (${a.genre})` : ''}`).join(' ; ') || 'aucun pour le moment';
  let jour = '';
  const grille = liste.map((p, i) => {
    const entete = p.jour === jour ? '' : `\n## ${jourLong((jour = p.jour))}\n`;
    const infos = [p.type, p.genre, p.pays, p.annee, p.saison && `saison ${p.saison}`, p.episode && `épisode ${p.episode}`, p.avec && `avec ${p.avec}`].filter(Boolean).join(', ');
    return `${entete}[${i + 1}] ${heure(p.debut)}, ${parId.get(p.chaine).nom}, ${Math.round((p.fin - p.debut) / 6e4)} min : ${p.titre}${p.sous_titre ? ` / ${p.sous_titre}` : ''} (${infos}) ${(p.resume ?? '').slice(0, 260)}`;
  }).join('\n');
  return `# Ses goûts
Elle aime : ${personne.aime}
Elle n'aime pas : ${personne.aime_pas}

# Ses avis sur des programmes
Aime : ${noms(1)}
N'aime pas : ${noms(-1)}

# Déjà proposés cette semaine (évite de les répéter)
${dejaChoisis.join(' ; ') || 'rien'}

# La grille
${grille}`;
}

async function parApi(contenu) {
  const r = await new Anthropic().messages.parse({
    model: MODELE, max_tokens: 16000, system: CONSIGNES,
    messages: [{ role: 'user', content: contenu }],
    output_config: { effort: 'medium', format: zodOutputFormat(Reponse) },
  });
  if (r.stop_reason !== 'end_turn' || !r.parsed_output) throw new Error(`réponse inutilisable (${r.stop_reason})`);
  return r.parsed_output;
}

// Pour les essais seulement : passe par Claude Code, déjà connecté sur la machine.
function parCli(contenu) {
  const args = ['-p', '--model', MODELE, '--output-format', 'text', '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--system-prompt', CONSIGNES];
  const format = '\n\nRéponds uniquement par un objet JSON, sans balises : {"choix":[{"id":1,"accroche":"…","raison":"…","interet":4}]}\naccroche : deux phrases, 45 mots au plus. raison : 12 mots au plus. interet : de 1 à 5.';
  return new Promise((ok, ko) => {
    const p = execFile('claude', args, { cwd: tmpdir(), timeout: 300_000, maxBuffer: 1e7 }, (e, out) => {
      if (e) return ko(e);
      try { ok(Reponse.parse(JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)))); } catch (x) { ko(x); }
    });
    p.stdin.end(contenu + format);
  });
}

export function moteurIA() {
  if (process.env.IA === 'claude-cli') return parCli;
  if (process.env.ANTHROPIC_API_KEY) return parApi;
  return null;
}

// On ne garde que ce qui existe vraiment dans la liste envoyée.
export function verifier(reponse, liste) {
  const pris = new Map(), vus = new Set(), sortie = [];
  for (const c of [...reponse.choix].sort((a, b) => b.interet - a.interet)) {
    const p = liste[c.id - 1];
    if (!p || vus.has(c.id) || (pris.get(p.jour) ?? 0) >= PAR_JOUR || !c.accroche.trim()) continue;
    vus.add(c.id);
    pris.set(p.jour, (pris.get(p.jour) ?? 0) + 1);
    sortie.push({ p, accroche: typo(c.accroche.trim()), raison: typo(c.raison.trim()), interet: Math.min(5, Math.max(1, c.interet)), ia: 1 });
  }
  return sortie;
}

// Secours sans IA : quelques règles simples, pour que le guide ne soit jamais vide.
export function parRegles(liste, avis) {
  const aimes = new Set(avis.filter((a) => a.valeur > 0).map((a) => a.cle));
  const note = (p) => (aimes.has(p.cle) ? 6 : 0) + (minutes(p.debut) >= 20 * 60 + 30 ? 3 : 0)
    + (/france/i.test(p.pays ?? '') ? 2 : 0) + (/histoire|découverte|société|culturel|animalier/i.test(p.genre ?? '') ? 2 : 0)
    + (/polici|téléfilm|comédie|drame/i.test(p.genre ?? '') ? 1 : 0) + (/^(France [235]|Arte)$/.test(parId.get(p.chaine).nom) ? 2 : 0)
    + (p.resume ? 1 : -3);
  const pris = new Map(), vus = new Set(), sortie = [];
  for (const p of [...liste].sort((a, b) => note(b) - note(a))) {
    if ((pris.get(p.jour) ?? 0) >= 2 || vus.has(p.cle)) continue;
    vus.add(p.cle);
    pris.set(p.jour, (pris.get(p.jour) ?? 0) + 1);
    sortie.push({ p, accroche: p.resume ?? p.genre, raison: '', interet: 3, ia: 0 });
  }
  return sortie;
}

const enCours = new Map();
export const occupe = (id) => enCours.has(id);

// Complète les 7 prochains jours qui n'ont pas encore de sélection (tout, si `refaire`).
export function selectionner(db, personne, { refaire = false, moteur = moteurIA() } = {}) {
  if (enCours.has(personne.id)) return enCours.get(personne.id);
  const travail = (async () => {
    const auj = jourTele(Date.now());
    const jours = [];
    const existants = db.prepare('SELECT DISTINCT jour FROM choix WHERE personne = ? AND jour >= ?').all(personne.id, auj).map((x) => x.jour);
    for (let i = 0; i < 7; i++) { const j = plusJours(auj, i); if (refaire || !existants.includes(j)) jours.push(j); }
    const liste = candidats(db, personne, jours);
    if (!liste.length) return 0;
    const avis = avisDe(db, personne.id);
    const deja = refaire ? [] : db.prepare(`SELECT DISTINCT p.titre FROM choix c JOIN programmes p USING (chaine, debut, cle) WHERE c.personne = ?`).all(personne.id).map((x) => x.titre);
    let choix = [];
    if (moteur) {
      try { choix = verifier(await moteur(demande(personne, avis, liste, deja)), liste); }
      catch (e) { console.error('Sélection IA impossible, règles simples utilisées :', e.message); }
    }
    if (!choix.length) choix = parRegles(liste, avis);
    transaction(db, () => {
      const vider = db.prepare('DELETE FROM choix WHERE personne = ? AND jour = ? AND debut > ?');
      for (const j of jours) vider.run(personne.id, j, Date.now());
      const ins = db.prepare('INSERT OR REPLACE INTO choix VALUES (?,?,?,?,?,?,?,?,?)');
      for (const c of choix) ins.run(personne.id, c.p.jour, c.p.chaine, c.p.debut, c.p.cle, c.accroche, c.raison, c.interet, c.ia);
    });
    return choix.length;
  })().finally(() => enCours.delete(personne.id));
  enCours.set(personne.id, travail);
  return travail;
}
