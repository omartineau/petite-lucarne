import { ouvrir, creerPersonne, personnes } from './db.js';
import { importer } from './xmltv.js';
import { selectionner } from './selection.js';
import { writeFileSync } from 'node:fs';
import { creerPdf } from './pdf.js';
import { envoyer, imprimer } from './mail.js';

const db = ouvrir();
const [cmd, ...a] = process.argv.slice(2);
const url = (process.env.URL_SITE || 'http://127.0.0.1:5340').replace(/\/$/, '');
const actions = {
  async ajouter() { if (!a[0]) throw new Error('usage : ajouter <nom> [email]'); const p = creerPersonne(db, a[0], a[1] ?? null); console.log(`${p.nom} : ${url}/acces/${p.jeton}`); },
  async email() { if (!a[1]) throw new Error('usage : email <nom> <adresse>'); console.log(db.prepare('UPDATE personnes SET email = ? WHERE nom = ?').run(a[1], a[0]).changes ? 'Adresse enregistrée' : 'Personne inconnue'); },
  async imprimante() { if (!a[1]?.includes('@')) throw new Error('usage : imprimante <nom> <adresse de l’imprimante>'); console.log(db.prepare('UPDATE personnes SET imprimante = ? WHERE nom = ?').run(a[1], a[0]).changes ? 'Imprimante enregistrée' : 'Personne inconnue'); },
  async imprimer() { for (const p of personnes(db)) if (!a[0] || p.nom === a[0]) console.log(`${p.nom} : ${await imprimer(db, p)}`); },
  async liens() { for (const p of personnes(db)) console.log(`${p.nom} <${p.email ?? 'sans adresse'}> : ${url}/acces/${p.jeton}`); },
  async importer() { console.log(`${await importer(db)} programmes`); },
  async selection() { for (const p of personnes(db)) console.log(`${p.nom} : ${await selectionner(db, p, { refaire: a[0] === 'refaire' })} choix`); },
  async pdf() { for (const p of personnes(db)) { const b = await creerPdf(db, p), f = `data/semaine-${p.id}.pdf`; if (b) writeFileSync(f, b); console.log(`${p.nom} : ${b ? `${f} (${Math.round(b.length / 1024)} Ko)` : 'aucune sélection'}`); } },
  async mail() { for (const p of personnes(db)) if (!a[0] || p.nom === a[0]) console.log(`${p.nom} : ${await envoyer(db, p, { imprimee: !!p.imprimante })}`); },
};
if (!actions[cmd]) { console.log(`Commandes : ${Object.keys(actions).join(', ')}`); process.exit(1); }
try { await actions[cmd](); } catch (e) { console.error(e.message); process.exit(1); }
