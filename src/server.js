import { serve } from '@hono/node-server';
import { ouvrir, appliquerReglages } from './db.js';
import { creerApp } from './app.js';
import { demarrer } from './planning.js';

const db = ouvrir();
const reglages = appliquerReglages(db);
if (reglages) console.log(`Réglages : ${reglages}`);
const hostname = process.env.HOTE || '127.0.0.1', port = +(process.env.PORT || 5340);
serve({ fetch: creerApp(db).fetch, hostname, port }, () => console.log(`Petite Lucarne : http://${hostname}:${port}`));
demarrer(db);
// Dans un conteneur, Node ne s'arrête pas de lui-même quand on le lui demande.
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { db.close(); process.exit(0); });
