import { personnes, lireEtat, ecrireEtat } from './db.js';
import { importer } from './xmltv.js';
import { selectionner } from './selection.js';
import { envoyer, imprimer } from './mail.js';
import { paris, jourSemaine } from './dates.js';

// Une grille fraîche chaque matin (la source est mise à jour vers 4 h), puis le mail du dimanche.
export async function tour(db, maintenant = Date.now()) {
  const { jour, h } = paris(maintenant);
  const dernier = lireEtat(db, 'import');
  if (!dernier || (h >= 6 && paris(Date.parse(dernier)).jour < jour)) {
    console.log(`Import : ${await importer(db)} programmes`);
    for (const p of personnes(db)) console.log(`Sélection de ${p.nom} : ${await selectionner(db, p)} choix`);
  }
  if (jourSemaine(jour) !== +(process.env.MAIL_JOUR ?? 0) || h < +(process.env.MAIL_HEURE ?? 9)) return;
  // L'impression d'abord, pour que le mail puisse l'annoncer. Suivis séparément : si l'un échoue, l'autre n'est pas renvoyé.
  const erreurs = [];
  for (const p of personnes(db)) for (const [nom, colonne, action] of [['Impression', 'derniere_impression', imprimer],
    ['Mail', 'dernier_mail', (d, x) => envoyer(d, x, { imprimee: !!x.imprimante && x.derniere_impression === jour })]]) {
    if (p[colonne] === jour) continue;
    if (nom === 'Mail' ? !p.email && p.imprimante : !p.imprimante) continue;
    try {
      console.log(`${nom} de ${p.nom} : ${await action(db, p)}`);
      db.prepare(`UPDATE personnes SET ${colonne} = ? WHERE id = ?`).run(jour, p.id);
      p[colonne] = jour;
    } catch (e) { erreurs.push(`${nom} de ${p.nom} : ${e.message}`); }
  }
  if (erreurs.length) throw new Error(erreurs.join(' ; '));
}

export function demarrer(db) {
  let actif = false, attendre = 0;
  const pas = async () => {
    if (actif || Date.now() < attendre) return;
    actif = true;
    try { await tour(db); }
    catch (e) { console.error('Planning :', e.message); attendre = Date.now() + 15 * 60_000; }
    finally { actif = false; }
  };
  pas();
  return setInterval(pas, 60_000);
}
