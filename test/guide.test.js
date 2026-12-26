import test from 'node:test';
import assert from 'node:assert/strict';
import { ouvrir, creerPersonne, choixDe, personnes, appliquerReglages, ecrireEtat } from '../src/db.js';
import { decouperTitre, sansSaison, instant, lireXmltv, enregistrer, cleTitre } from '../src/xmltv.js';
import { verifier, selectionner, candidats } from '../src/selection.js';
import { creerApp } from '../src/app.js';
import PDFDocument from 'pdfkit';
import { creerPdf, repartir } from '../src/pdf.js';
import { adresseRectoVerso, composer, envoyer, imprimer } from '../src/mail.js';
import { creerJeux, resoudre, compter, THEMES, hasard, motsMeles, themesDe, titresCoupes } from '../src/jeux.js';
import { tour } from '../src/planning.js';
import { typeDe } from '../src/types.js';
import { jourTele, plusJours, heure } from '../src/dates.js';

const H = 36e5;
const demain = plusJours(jourTele(Date.now()), 1);
const soir = instant(demain.replaceAll('-', '') + '201000 +0000');
const prog = (o = {}) => ({ chaine: 'France3.fr', debut: soir, fin: soir + 1.5 * H, jour: demain, titre: 'Alex Hugo', sous_titre: null, cle: 'alex hugo', resume: 'Une enquête en montagne.', genre: 'Série', pays: null, annee: null, saison: null, episode: null, image: null, csa: null, avec: null, ...o });
const ia = async () => ({ choix: [{ id: 1, accroche: 'Une belle enquête.', raison: 'Montagne', interet: 5 }, { id: 99, accroche: 'Inventé', raison: '', interet: 5 }] });

test('les titres des deux sources se rejoignent', () => {
  assert.deepEqual(decouperTitre('Alex Hugo (Seuls au monde) S7 (3/4)'), { titre: 'Alex Hugo', sousTitre: 'Seuls au monde', saison: 7, episode: 3 });
  assert.deepEqual(decouperTitre('Commissaire Dupin (Poison blanc) S1 (n°3)'), { titre: 'Commissaire Dupin', sousTitre: 'Poison blanc', saison: 1, episode: 3 });
  assert.deepEqual(decouperTitre('Prodiges (2/3)'), { titre: 'Prodiges', sousTitre: null, saison: null, episode: 2 });
  assert.equal(decouperTitre('Le Bon, la Brute et le Truand (version restaurée)').titre, 'Le Bon, la Brute et le Truand (version restaurée)');
  assert.deepEqual(['S2 | Finlande', 'S14', 'Saison des amours', null].map(sansSaison), ['Finlande', null, 'Saison des amours', null]);
  assert.equal(cleTitre('Un été à Étretat !'), 'un ete a etretat');
});
test('heures de Paris, hiver comme été, et nuit rattachée à la veille', () => {
  assert.equal(heure(instant('20261224211000 +0100')), '21 h 10');
  assert.equal(heure(instant('20260724211000 +0200')), '21 h 10');
  assert.equal(jourTele(instant('20261225003000 +0100')), '2026-12-24');
});
test('lecture du XMLTV', () => {
  const [p] = lireXmltv(`<tv><programme start="20261224211000 +0100" stop="20261224223000 +0100" channel="France3.fr"><title lang="fr">Tom &amp; Lola (A contre courant) S3 (9/12)</title><desc>«A contre courant»Une série de vols.</desc><category>Série</category><icon src="http://x.fr/a.jpg"/></programme></tv>`);
  assert.equal(p.titre, 'Tom & Lola'); assert.equal(p.resume, 'Une série de vols.'); assert.equal(p.image, 'https://x.fr/a.jpg');
});
test("un programme inventé par l'IA est écarté", () => {
  const r = verifier({ choix: [{ id: 0, accroche: 'a', raison: '', interet: 5 }, { id: 2, accroche: 'a', raison: '', interet: 5 }, { id: 1, accroche: 'b', raison: '', interet: 9 }] }, [prog()]);
  assert.equal(r.length, 1); assert.equal(r[0].interet, 5);
});
test('sélection, changement de grille et panne IA', async () => {
  const db = ouvrir(':memory:'), p = creerPersonne(db, 'Test');
  enregistrer(db, [prog()]);
  await selectionner(db, p, { moteur: ia });
  assert.equal(choixDe(db, p.id, demain)[0].accroche, 'Une belle enquête.');
  enregistrer(db, [prog({ debut: soir + 6e5 })]);
  assert.equal(choixDe(db, p.id, demain)[0].debut, soir + 6e5, 'le choix suit le décalage');
  enregistrer(db, [prog({ titre: 'Autre', cle: 'autre' })]);
  assert.equal(choixDe(db, p.id, demain).length, 0, 'le choix déprogrammé disparaît');
  await selectionner(db, p, { moteur: async () => { throw new Error('panne simulée'); } });
  assert.equal(choixDe(db, p.id, demain)[0].par_ia, 0);
});
test('accès par lien, avis et échappement', async () => {
  const db = ouvrir(':memory:'), p = creerPersonne(db, 'Test'), app = creerApp(db);
  enregistrer(db, [prog({ titre: '<script>x</script>' })]);
  await selectionner(db, p, { moteur: ia });
  assert.equal((await app.request('/')).status, 401);
  assert.equal((await app.request('/acces/faux')).status, 404);
  const cookie = (await app.request('/acces/' + p.jeton)).headers.get('set-cookie').split(';')[0];
  const page = await (await app.request('/?jour=' + demain, { headers: { cookie } })).text();
  assert.ok(page.includes('Une belle enquête.') && !page.includes('<script>x'));
  for (const u of ['/', '/semaine', '/gouts']) assert.ok((await (await app.request(u, { headers: { cookie } })).text()).includes(`/acces/${p.jeton}/app.webmanifest`), u);
  const manifeste = await (await app.request(`/acces/${p.jeton}/app.webmanifest`)).json();
  assert.deepEqual([manifeste.name, manifeste.scope], ['Télé Test', '/']);
  assert.equal((await app.request(manifeste.start_url)).headers.get('location'), '/', "l'icône ouvre le guide");
  for (const u of [...manifeste.icons.map((i) => i.src), '/icone-180.png', '/favicon.ico']) assert.equal((await app.request(u)).status, 200, u);
  assert.equal((await app.request('/acces/faux/app.webmanifest')).status, 404);
  const ref = `France3.fr-${soir / 1000}`;
  const voter = () => app.request('/avis', { method: 'POST', headers: { cookie, accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }, body: `ref=${ref}&valeur=-1` }).then((r) => r.json());
  assert.equal((await app.request(`/acces/${p.jeton}?vers=/gouts`)).headers.get('location'), '/gouts');
  assert.equal((await app.request(`/acces/${p.jeton}?vers=//mechant.fr`)).headers.get('location'), '/');
  assert.deepEqual(await voter(), { avis: -1 });
  assert.equal(candidats(db, p, [demain]).length, 0, 'un programme refusé n’est plus proposé');
  assert.deepEqual(await voter(), { avis: 0 });
});

test('le PDF tient toujours sur deux pages, même bien rempli', async () => {
  const db = ouvrir(':memory:'), p = creerPersonne(db, 'Test');
  assert.equal(await creerPdf(db, p), null);
  const grille = [];
  for (let j = 0; j < 6; j++) for (let k = 0; k < 3; k++) grille.push(prog({ jour: plusJours(demain, j), debut: soir + j * 24 * H + k * 6e5, fin: soir + j * 24 * H + 2 * H, titre: 'Un titre vraiment très long pour un programme de télévision du soir ' + j + k, cle: 'x' + j + k, sous_titre: 'Un sous-titre lui aussi interminable pour voir ce que cela donne' }));
  enregistrer(db, grille);
  await selectionner(db, p, { moteur: async () => ({ choix: grille.map((_, i) => ({ id: i + 1, accroche: 'Une phrase longue '.repeat(14) + 'fin.', raison: '', interet: 4 })) }) });
  const pages = async (jeux) => (await creerPdf(db, { ...p, jeux })).toString('latin1').match(/\/Type \/Page\b(?!s)/g).length;
  assert.equal(await pages(0), 2);
  assert.equal(await pages(1), 4);
});

test('la feuille imprimée tient dans la page et garde au moins la première phrase entière', () => {
  const doc = new PDFDocument({ size: 'A4' });
  for (const n of ['titre', 'texte', 'gras']) doc.registerFont(n, `src/polices/${n}.woff`);
  const accroche = 'Une première phrase de longueur habituelle qui raconte le sujet du programme. ' + 'Une seconde phrase qui donne envie de le regarder ce soir en famille.';
  const jours = [0, 1, 2, 3].map((j) => ({ jour: plusJours(demain, j), programmes: [0, 1, 2].map(() => prog({ accroche, titre: 'Un titre qui prend deux lignes sur la feuille', sous_titre: 'Un sous-titre' })) }));
  const rangs = repartir(doc, jours, 790);
  assert.ok(rangs.reduce((t, r) => t + r.h, 0) + 27 <= 790.01);
  assert.ok(rangs.every((r) => r.h - 28 - r.bloc >= 40 && r.textes.every((t) => accroche.startsWith(t) && t.endsWith('.'))));
});

test('les genres deviennent des types simples', () => {
  const cas = { 'Magazine de découvertes': 'Reportage', 'Doc Histoire': 'Documentaire', 'Série Policière': 'Série', 'Film fantastique': 'Film', Comédie: 'Film', 'Téléfilm mélodramatique': 'Téléfilm', Divertissement: 'Émission', Jeu: 'Jeu' };
  for (const [g, t] of Object.entries(cas)) assert.equal(typeDe({ genre: g }), t, g);
  assert.equal(typeDe({ genre: null }), null);
  assert.equal(typeDe({ genre: 'Policier', saison: 3 }), 'Série');
  assert.equal(typeDe({ genre: 'Drame' }), 'Film');
  const db = ouvrir(':memory:');
  enregistrer(db, [prog({ genre: 'Doc Histoire' })]);
  enregistrer(db, [prog({ genre: 'Fiction' })]);
  assert.equal(db.prepare('SELECT type FROM programmes').get().type, 'Documentaire', 'le type précis est retenu');
});

test("l'imprimante reçoit seulement le PDF, en recto verso", async () => {
  assert.equal(adresseRectoVerso('abc123@print.epsonconnect.com'), 'abc123=+dl@print.epsonconnect.com');
  assert.equal(adresseRectoVerso('abc=+bk+ds@print.epsonconnect.com'), 'abc=+bk+ds@print.epsonconnect.com');
  assert.equal(adresseRectoVerso('a@exemple.fr'), 'a@exemple.fr');
  const db = ouvrir(':memory:'), p = creerPersonne(db, 'Test');
  enregistrer(db, [prog()]);
  await selectionner(db, p, { moteur: ia });
  const envois = [];
  await imprimer(db, { ...p, imprimante: 'abc@print.epsonconnect.com' }, { sendMail: async (m) => envois.push(m) });
  assert.equal(envois[0].to, 'abc=+dl@print.epsonconnect.com');
  assert.equal(envois[0].text, '');
  assert.equal(envois[0].html, undefined);
  assert.equal(envois[0].attachments[0].content.subarray(0, 4).toString(), '%PDF');
});

test('les jeux ont toujours une solution, sur 40 semaines', () => {
  for (let s = 0; s < 40; s++) {
    const j = creerJeux(`semaine-${s}`, [], s);
    assert.equal(j.lettres.mots.length, 8);
    for (const [g, facile] of [[j.facile, true], [j.moyen, false]]) {
      assert.deepEqual(resoudre(g.grille, facile), g.solution);
      assert.ok(g.grille.every((v, i) => !v || v === g.solution[i]));
    }
    assert.ok(j.meles.places.length >= 12 && j.meles.places.every((p) => compter(j.meles.grille, p.mot) === 1));
    for (const m of j.lettres.mots) assert.equal([...m.melange].sort().join(''), [...m.mot].sort().join(''));
    for (const c of j.comptes) {
      const libres = [...c.nombres];
      let v = null;
      for (const e of c.etapes) {
        const [a, op, b, , res] = e.split(' '), prendre = (x) => { const i = libres.indexOf(x); assert.ok(i >= 0, e); libres.splice(i, 1); };
        if (v === null) prendre(+a); else assert.equal(+a, v);
        prendre(+b);
        v = op === '+' ? +a + +b : op === '-' ? a - b : a * b;
        assert.equal(v, +res);
      }
      assert.equal(v, c.cible);
    }
  }
  assert.deepEqual(creerJeux('x', []), creerJeux('x', []), 'même feuille toute la semaine');
  const noms = Object.keys(THEMES);
  assert.equal(new Set(noms.map((_, s) => themesDe(2900 + s)[0])).size, noms.length, 'chaque thème une fois par cycle');
  for (const t of noms) {
    const mots = THEMES[t].split(' ');
    assert.ok(new Set(mots).size === mots.length && mots.every((m) => /^\p{L}{4,14}$/u.test(m)), t);
  }
  for (const t of Object.keys(THEMES)) assert.ok(motsMeles(hasard(t), t).places.length >= 12, t);
  assert.equal(titresCoupes(hasard(1), ['Un village français']), null);
});
test("les variables d'environnement règlent les envois", () => {
  const db = ouvrir(':memory:');
  assert.equal(appliquerReglages(db, {}), null);
  assert.equal(personnes(db).length, 0);
  appliquerReglages(db, { NOM: 'Maman', IMPRIMANTE: ' abc@print.epsonconnect.com ', MAIL_A: '' });
  const [p] = personnes(db);
  assert.deepEqual([p.nom, p.imprimante, p.email], ['Maman', 'abc@print.epsonconnect.com', null]);
  db.prepare("UPDATE personnes SET email = 'essai@exemple.fr'").run();
  appliquerReglages(db, { IMPRIMANTE: 'def@print.epsonconnect.com' });
  const [q] = personnes(db);
  assert.deepEqual([q.jeton, q.imprimante, q.email], [p.jeton, 'def@print.epsonconnect.com', null], 'même lien, plus de mail');
  assert.match(appliquerReglages(db, { IMPRIMANTE: 'pas une adresse' }), /ignorés/);
  creerPersonne(db, 'Papa');
  assert.match(appliquerReglages(db, { IMPRIMANTE: 'x@y.fr' }), /précisez NOM/);
  assert.equal(personnes(db)[0].imprimante, 'def@print.epsonconnect.com');
});
test("avec l'imprimante seule, le dimanche ne prépare aucun mail", async () => {
  const db = ouvrir(':memory:'), dimanche = Date.parse('2026-12-27T10:00:00+01:00');
  ecrireEtat(db, 'import', new Date(dimanche).toISOString());
  appliquerReglages(db, { NOM: 'Maman', IMPRIMANTE: 'abc@print.epsonconnect.com' });
  // Sans programme, chaque envoi tenté échoue : seule l'impression doit l'être.
  await assert.rejects(tour(db, dimanche), (e) => /Impression/.test(e.message) && !/Mail/.test(e.message));
  assert.equal(personnes(db)[0].dernier_mail, null);
});
test("le mail annonce l'impression, sinon il joint la feuille", async () => {
  const db = ouvrir(':memory:'), p = { ...creerPersonne(db, 'Test'), email: 'a@exemple.fr' }, envois = [];
  enregistrer(db, [prog()]);
  await selectionner(db, p, { moteur: ia });
  const transport = { sendMail: async (m) => envois.push(m) };
  await envoyer(db, p, { transport, imprimee: true });
  await envoyer(db, p, { transport });
  assert.match(envois[0].subject, /imprimante/);
  assert.ok(envois[0].html.includes(`/acces/${p.jeton}`) && envois[0].text.includes(`/acces/${p.jeton}`));
  assert.deepEqual(envois.map((m) => m.attachments.length), [0, 1]);
  assert.doesNotMatch(envois[1].html, /imprimante/);
  assert.doesNotMatch(envois[0].html, /pièce jointe/);
  assert.ok(composer(db, p));
});
