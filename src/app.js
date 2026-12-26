import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { serveStatic } from '@hono/node-server/serve-static';
import { CHAINES, parId } from './chaines.js';
import { avisDe, choixDe, parJeton } from './db.js';
import { jourTele, minutes, plusJours } from './dates.js';
import { occupe, selectionner } from './selection.js';
import { composer } from './mail.js';
import { creerPdf } from './pdf.js';
import { parRef, versPermis } from './liens.js';
import * as vues from './vues.js';

// Le programme de 21 h, celui d'avant et celui d'après, pour une chaîne.
export function decouperSoiree(programmes) {
  const soir = programmes.filter((x) => minutes(x.debut) >= 1230 && minutes(x.debut) < 1440 && x.fin - x.debut >= 15 * 6e4);
  const duree = (x) => x.fin - x.debut;
  const prime = soir.find((x) => minutes(x.debut) >= 1250 && minutes(x.debut) <= 1305 && duree(x) >= 40 * 6e4)
    ?? soir.filter((x) => minutes(x.debut) <= 1350).sort((a, b) => duree(b) - duree(a))[0];
  if (!prime) return {};
  const i = soir.indexOf(prime);
  return { prime, avant: soir[i - 1], apres: soir.slice(i + 1).find((x) => x.cle !== prime.cle || x.sous_titre !== prime.sous_titre) };
}

export function creerApp(db) {
  const app = new Hono();
  app.use(secureHeaders({
    referrerPolicy: 'same-origin',
    contentSecurityPolicy: { defaultSrc: ["'self'"], imgSrc: ["'self'", 'https:'], styleSrc: ["'self'", "'unsafe-inline'"], formAction: ["'self'"], frameAncestors: ["'none'"] },
    strictTransportSecurity: (process.env.URL_SITE ?? '').startsWith('https:') ? 'max-age=15552000' : false,
    crossOriginOpenerPolicy: false, originAgentCluster: false,
  }));

  // Pas de compte à créer : le lien du mail contient un jeton secret, gardé ensuite en cookie.
  app.get('/acces/:jeton', (c) => {
    const p = parJeton(db, c.req.param('jeton'));
    if (!p) return c.html(vues.porte(), 404);
    setCookie(c, 'guide', p.jeton, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: 400 * 86400, secure: (process.env.URL_SITE ?? '').startsWith('https:') });
    return c.redirect(versPermis(c.req.query('vers')));
  });
  // Le raccourci posé sur l'écran d'accueil ne partage pas toujours les cookies du navigateur (iPhone) : il s'ouvre donc par le lien personnel.
  app.get('/acces/:jeton/app.webmanifest', (c) => {
    const p = parJeton(db, c.req.param('jeton'));
    if (!p) return c.notFound();
    const icone = (t, purpose = 'any') => ({ src: `/icone-${t}.png`, sizes: `${t}x${t}`, type: 'image/png', purpose });
    return c.body(JSON.stringify({ id: '/', name: `Télé ${p.nom}`, short_name: `Télé ${p.nom}`, start_url: `/acces/${p.jeton}`, scope: '/', display: 'standalone',
      background_color: '#ffffff', theme_color: '#d9001b', lang: 'fr', icons: [icone(192), icone(512), icone(512, 'maskable')] }),
    200, { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store' });
  });
  app.use(serveStatic({ root: './public' }));
  app.use(async (c, suite) => {
    const p = parJeton(db, getCookie(c, 'guide') ?? '');
    if (!p) return c.html(vues.porte(), 401);
    c.set('p', p);
    c.header('Cache-Control', 'no-store');
    await suite();
  });

  app.get('/', (c) => {
    const p = c.get('p'), auj = jourTele(Date.now()), dem = c.req.query('jour') ?? '';
    const jour = /^\d{4}-\d\d-\d\d$/.test(dem) && dem >= auj && dem <= plusJours(auj, 6) ? dem : auj;
    const choix = choixDe(db, p.id, jour);
    const choisis = new Set(choix.map((x) => x.id));
    const avis = new Map(avisDe(db, p.id).map((a) => [a.cle, a.valeur]));
    const tous = db.prepare('SELECT * FROM programmes WHERE jour = ? ORDER BY debut').all(jour);
    const grille = CHAINES.filter((ch) => p.chaines.includes(ch.id)).map((chaine) => ({ chaine, ...decouperSoiree(
      tous.filter((x) => x.chaine === chaine.id).map((x) => ({ ...x, choisi: choisis.has(x.id), avis: avis.get(x.cle) }))) })).filter((l) => l.prime);
    // La soirée d'abord ; ce qui est déjà terminé ne sert plus à rien.
    const visibles = choix.filter((x) => x.fin > Date.now() && x.avis !== -1)
      .sort((a, b) => (minutes(b.debut) >= 1230) - (minutes(a.debut) >= 1230) || b.interet - a.interet || (b.fin - b.debut) - (a.fin - a.debut));
    return c.html(vues.soiree({ nom: p.nom, jeton: p.jeton, jour, auj, choix: visibles, grille, enCours: occupe(p.id) }));
  });

  app.get('/semaine', (c) => {
    const p = c.get('p'), auj = jourTele(Date.now());
    const choix = choixDe(db, p.id, auj, plusJours(auj, 6)).filter((x) => x.fin > Date.now() && x.avis !== -1);
    return c.html(vues.semaine({ nom: p.nom, jeton: p.jeton, auj, choix, enCours: occupe(p.id) }));
  });

  app.get('/programme.pdf', async (c) => {
    const pdf = await creerPdf(db, c.get('p'));
    if (!pdf) return c.html(vues.rienAImprimer(c.get('p').nom), 404);
    return c.body(pdf, 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="ma-semaine-tele.pdf"' });
  });

  app.post('/avis', async (c) => {
    const p = c.get('p'), f = await c.req.parseBody(), v = Number(f.valeur);
    const x = parRef(db, String(f.ref ?? ''));
    if (!x || ![1, -1].includes(v)) return c.text('Programme introuvable', 404);
    // Toucher une seconde fois le même bouton annule l'avis.
    const avant = db.prepare('SELECT valeur FROM avis WHERE personne = ? AND cle = ?').get(p.id, x.cle)?.valeur;
    if (avant === v) db.prepare('DELETE FROM avis WHERE personne = ? AND cle = ?').run(p.id, x.cle);
    else db.prepare('INSERT OR REPLACE INTO avis VALUES (?,?,?,?,?,?)').run(p.id, x.cle, x.titre, x.genre, v, Date.now());
    if (c.req.header('accept')?.includes('application/json')) return c.json({ avis: avant === v ? 0 : v });
    return c.redirect(`/?jour=${x.jour}`, 303);
  });
  app.post('/avis/oublier', async (c) => {
    const f = await c.req.parseBody();
    db.prepare('DELETE FROM avis WHERE personne = ? AND cle = ?').run(c.get('p').id, String(f.cle ?? ''));
    return c.redirect('/gouts', 303);
  });

  app.get('/gouts', (c) => c.html(vues.gouts({ personne: c.get('p'), avis: avisDe(db, c.get('p').id), enregistre: c.req.query('ok') === '1' })));
  app.post('/gouts', async (c) => {
    const p = c.get('p'), f = await c.req.parseBody({ all: true });
    const chaines = [f.chaines ?? []].flat().filter((x) => parId.has(x));
    const texte = (x) => String(x ?? '').trim().slice(0, 1500);
    db.prepare('UPDATE personnes SET aime = ?, aime_pas = ?, chaines = ?, jeux = ? WHERE id = ?')
      .run(texte(f.aime), texte(f.aime_pas), JSON.stringify(chaines.length ? chaines : p.chaines), f.jeux ? 1 : 0, p.id);
    if (!f.refaire) return c.redirect('/gouts?ok=1', 303);
    selectionner(db, parJeton(db, p.jeton), { refaire: true }).catch((e) => console.error('Sélection :', e));
    return c.redirect('/semaine', 303);
  });

  app.get('/mail', (c) => {
    const m = composer(db, c.get('p'), { imprimee: !!c.get('p').imprimante });
    return m ? c.html(m.html) : c.text('Aucune sélection à envoyer pour le moment.');
  });
  return app;
}
