import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { CHAINES } from './chaines.js';

const GOUTS_DEPART = {
  aime: "Les fictions et feuilletons français courts (mini-séries, téléfilms, séries policières régionales), les reportages et documentaires (histoire, régions, patrimoine, nature, société), les films français, et certaines émissions de qualité (culture, découverte, musique, grands jeux familiaux).",
  aime_pas: "La téléréalité, les séries américaines à rallonge, la violence et l'horreur, les débats politiques et l'info en continu.",
};

export function ouvrir(chemin = process.env.BASE || 'data/guide.db') {
  if (chemin !== ':memory:') mkdirSync(dirname(chemin), { recursive: true });
  const db = new DatabaseSync(chemin);
  db.exec(`
    PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS personnes (
      id INTEGER PRIMARY KEY, nom TEXT NOT NULL, email TEXT, jeton TEXT NOT NULL UNIQUE,
      aime TEXT NOT NULL, aime_pas TEXT NOT NULL, chaines TEXT NOT NULL, dernier_mail TEXT);
    CREATE TABLE IF NOT EXISTS programmes (
      id INTEGER PRIMARY KEY, chaine TEXT NOT NULL, debut INTEGER NOT NULL, fin INTEGER NOT NULL,
      jour TEXT NOT NULL, titre TEXT NOT NULL, sous_titre TEXT, cle TEXT NOT NULL, resume TEXT,
      genre TEXT, pays TEXT, annee TEXT, saison INTEGER, episode INTEGER, image TEXT, csa TEXT, avec TEXT);
    CREATE INDEX IF NOT EXISTS prog_jour ON programmes (jour, chaine, debut);
    CREATE TABLE IF NOT EXISTS choix (
      personne INTEGER NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
      jour TEXT NOT NULL, chaine TEXT NOT NULL, debut INTEGER NOT NULL, cle TEXT NOT NULL,
      accroche TEXT NOT NULL, raison TEXT NOT NULL, interet INTEGER NOT NULL, par_ia INTEGER NOT NULL,
      PRIMARY KEY (personne, chaine, debut));
    CREATE TABLE IF NOT EXISTS avis (
      personne INTEGER NOT NULL REFERENCES personnes(id) ON DELETE CASCADE,
      cle TEXT NOT NULL, titre TEXT NOT NULL, genre TEXT, valeur INTEGER NOT NULL, le INTEGER NOT NULL,
      PRIMARY KEY (personne, cle));
    CREATE TABLE IF NOT EXISTS types (cle TEXT PRIMARY KEY, type TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS etat (nom TEXT PRIMARY KEY, valeur TEXT);
  `);
  // Colonnes ajoutées après la première version
  const presentes = new Set(db.prepare('PRAGMA table_info(personnes)').all().map((c) => c.name));
  for (const c of ['imprimante', 'derniere_impression']) if (!presentes.has(c)) db.exec(`ALTER TABLE personnes ADD COLUMN ${c} TEXT`);
  if (!db.prepare('PRAGMA table_info(programmes)').all().some((c) => c.name === 'type')) db.exec('ALTER TABLE programmes ADD COLUMN type TEXT');
  if (!presentes.has('jeux')) db.exec('ALTER TABLE personnes ADD COLUMN jeux INTEGER NOT NULL DEFAULT 1');
  return db;
}

export function transaction(db, f) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export function creerPersonne(db, nom, email = null) {
  const jeton = randomBytes(24).toString('base64url');
  db.prepare('INSERT INTO personnes (nom,email,jeton,aime,aime_pas,chaines) VALUES (?,?,?,?,?,?)')
    .run(nom, email, jeton, GOUTS_DEPART.aime, GOUTS_DEPART.aime_pas,
      JSON.stringify(CHAINES.filter((c) => c.d).map((c) => c.id)));
  return parJeton(db, jeton);
}
const lire = (p) => p && { ...p, chaines: JSON.parse(p.chaines) };
export const parJeton = (db, j) => lire(db.prepare('SELECT * FROM personnes WHERE jeton = ?').get(j));
export const personnes = (db) => db.prepare('SELECT * FROM personnes ORDER BY id').all().map(lire);
export const avisDe = (db, id) => db.prepare('SELECT * FROM avis WHERE personne = ? ORDER BY le DESC').all(id);
export const lireEtat = (db, nom) => db.prepare('SELECT valeur FROM etat WHERE nom = ?').get(nom)?.valeur;
export const ecrireEtat = (db, nom, v) =>
  db.prepare('INSERT INTO etat VALUES (?,?) ON CONFLICT(nom) DO UPDATE SET valeur = excluded.valeur').run(nom, v);

// Les choix encore présents dans la grille, avec leur programme.
export const choixDe = (db, id, du, au = du) => db.prepare(`
  SELECT p.*, c.accroche, c.raison, c.interet, c.par_ia, a.valeur AS avis
  FROM choix c JOIN programmes p ON p.chaine = c.chaine AND p.debut = c.debut AND p.cle = c.cle
  LEFT JOIN avis a ON a.personne = c.personne AND a.cle = c.cle
  WHERE c.personne = ? AND c.jour BETWEEN ? AND ?
  ORDER BY p.jour, c.interet DESC, p.debut`).all(id, du, au);

// Réglages de l'hébergeur : NOM, IMPRIMANTE et MAIL_A, sans passer par la ligne de commande.
// Dès qu'une adresse est donnée, elles remplacent celles de la base : sans MAIL_A, aucun mail ne part.
export function appliquerReglages(db, env = process.env) {
  const lireVar = (n) => env[n]?.trim() || null;
  const nom = lireVar('NOM'), imprimante = lireVar('IMPRIMANTE'), email = lireVar('MAIL_A');
  if (!nom && !imprimante && !email) return null;
  for (const [n, a] of [['IMPRIMANTE', imprimante], ['MAIL_A', email]]) if (a && !/^[^\s@]+@[^\s@]+$/.test(a)) return `${n} n'est pas une adresse valide : réglages ignorés`;
  const tous = personnes(db);
  let p = nom ? tous.find((x) => x.nom === nom) : tous[0];
  if (!nom && tous.length > 1) return 'plusieurs personnes : précisez NOM';
  p ??= creerPersonne(db, nom ?? 'Maman');
  if (imprimante || email) db.prepare('UPDATE personnes SET imprimante = ?, email = ? WHERE id = ?').run(imprimante, email, p.id);
  else return `${p.nom} : adresses de la base conservées`;
  return `${p.nom} : ${[imprimante && 'impression', email && 'mail'].filter(Boolean).join(' et ')} chaque semaine`;
}
