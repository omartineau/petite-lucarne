// Jeux fabriqués sur place : pas de source extérieure, pas de droits, une solution garantie.
export function hasard(graine) {
  let a = [...String(graine)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.entier = (n) => Math.floor(r() * n);
  r.melange = (l) => { const m = [...l]; for (let i = m.length - 1; i > 0; i--) { const j = r.entier(i + 1); [m[i], m[j]] = [m[j], m[i]]; } return m; };
  return r;
}

/* ---------- Sudoku ---------- */
const VOISINS = Array.from({ length: 81 }, (_, i) => [...Array(81).keys()].filter((j) => j !== i
  && (((i / 9) | 0) === ((j / 9) | 0) || i % 9 === j % 9 || (((i / 27) | 0) === ((j / 27) | 0) && (((i % 9) / 3) | 0) === (((j % 9) / 3) | 0)))));
const UNITES = [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => [
  [...Array(9).keys()].map((k) => n * 9 + k), [...Array(9).keys()].map((k) => k * 9 + n),
  [...Array(9).keys()].map((k) => ((n / 3) | 0) * 27 + (n % 3) * 3 + ((k / 3) | 0) * 9 + (k % 3))]);
const possibles = (g, i) => { const v = new Set(VOISINS[i].map((j) => g[j])); return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((x) => !v.has(x)); };

function remplir(g, r) {
  let mieux = -1, choix = null;
  for (let i = 0; i < 81; i++) if (!g[i]) { const p = possibles(g, i); if (!choix || p.length < choix.length) { mieux = i; choix = p; } }
  if (mieux < 0) return true;
  for (const v of r.melange(choix)) { g[mieux] = v; if (remplir(g, r)) return true; }
  g[mieux] = 0;
  return false;
}

// Résout sans jamais deviner. Réussir prouve aussi que la solution est unique.
// `facile` : seulement « ce chiffre n'a qu'une case possible dans la ligne, la colonne ou le carré ».
export function resoudre(grille, facile = false) {
  const g = [...grille];
  for (let avance = true; avance;) {
    avance = false;
    for (const u of UNITES) for (let v = 1; v <= 9; v++) {
      if (u.some((i) => g[i] === v)) continue;
      const c = u.filter((i) => !g[i] && possibles(g, i).includes(v));
      if (c.length === 1) { g[c[0]] = v; avance = true; }
    }
    if (!facile) for (let i = 0; i < 81; i++) if (!g[i]) { const p = possibles(g, i); if (p.length === 1) { g[i] = p[0]; avance = true; } }
  }
  return g.includes(0) ? null : g;
}

export function sudoku(r, indices, facile) {
  const solution = Array(81).fill(0);
  remplir(solution, r);
  const grille = [...solution];
  let reste = 81;
  // On retire les chiffres deux par deux, en symétrie, comme dans les magazines.
  for (const i of r.melange([...Array(41).keys()])) {
    const paire = [...new Set([i, 80 - i])];
    if (reste - paire.length < indices) continue;
    const avant = paire.map((k) => grille[k]);
    for (const k of paire) grille[k] = 0;
    if (resoudre(grille, facile)) reste -= paire.length; else paire.forEach((k, n) => { grille[k] = avant[n]; });
  }
  return { grille, solution };
}

/* ---------- Mots ---------- */
export const THEMES = {
  'Au jardin': 'arrosoir râteau rosier tulipe pivoine lavande potager semis terreau bouture muguet jonquille verger pelouse sécateur dahlia hortensia glycine brouette jardinier',
  'En cuisine': 'casserole fouet cannelle beurre tarte gratin recette marmite farine vanille persil moutarde cuillère soufflé ragoût tablier noisette caramel brioche échalote',
  'Villes de France': 'Bordeaux Marseille Toulouse Nantes Annecy Colmar Avignon Biarritz Rouen Quimper Grenoble Limoges Perpignan Besançon Poitiers Orléans Bayonne Chartres Dijon Angers',
  'Au bord de la mer': 'phare marée coquillage falaise voilier mouette galet sable vague dune crabe pêcheur horizon plage rocher corail bateau embrun algue jetée',
  'À la montagne': 'glacier sommet chalet marmotte edelweiss refuge torrent sapin vallée randonnée bouquetin alpage avalanche piolet cascade sentier crampon névé cordée fondue',
  'Les animaux': 'écureuil hérisson renard blaireau chevreuil hirondelle mésange grenouille coccinelle papillon tortue cigogne sanglier belette loutre dauphin girafe éléphant mouton chouette',
  'Les métiers': 'boulanger menuisier infirmier facteur coiffeur libraire vigneron horloger fleuriste professeur musicien couturier berger pharmacien maçon forgeron architecte cuisinier marin notaire',
  'La musique': 'violon accordéon trompette guitare mélodie orchestre refrain chanson partition clarinette harpe tambour chorale valse concert soliste piano couplet opérette flûte',
  'Le cinéma': 'acteur caméra scénario décor costume réalisateur projecteur figurant écran générique cascade comédie tournage dialogue affiche séance vedette intrigue maquillage pellicule',
  'En voyage': 'valise passeport boussole croisière bagage itinéraire souvenir gondole pyramide désert frontière aventure escale auberge paysage carte train aéroport excursion caravane',
  'La maison': 'fenêtre cheminée escalier grenier canapé armoire tapis lampe rideau étagère buffet miroir coussin horloge fauteuil balcon cuisine chambre couloir plancher',
  'Fruits et légumes': 'abricot cerise framboise poireau carotte artichaut courgette mirabelle pastèque groseille épinard radis aubergine clémentine navet châtaigne prune concombre myrtille citron',
  "Les oiseaux": 'rossignol alouette pinson moineau corbeau faucon chardonneret perdrix héron cormoran pélican cygne canard tourterelle merle autruche flamant colibri perroquet martinet',
  "Les fleurs": 'marguerite coquelicot violette iris orchidée camélia géranium pâquerette bleuet magnolia narcisse jasmin capucine pensée bégonia anémone lilas primevère tournesol mimosa',
  "L'histoire de France": 'château royaume couronne chevalier révolution république empereur bastille gaulois dynastie croisade régent monarque armure seigneur traité mousquetaire dauphin versailles blason',
  "En Bretagne": 'menhir crêpe cidre korrigan granit ajonc calvaire dolmen goéland bruyère sardine fougère légende lande galette chapelle bolée hermine marin bombarde',
  "En forêt": 'chêne hêtre champignon mousse clairière bouleau écorce feuillage racine lisière bûcheron noisetier girolle ruisseau tronc branche gland châtaignier sentier lichen',
  "À table": 'assiette fourchette couteau nappe serviette carafe saladier dessert convive plateau soupière bouquet corbeille théière bougie verre apéritif fromage entrée salière',
  "Les vêtements": 'chemise pantalon écharpe manteau bonnet chaussette ceinture gilet cravate jupe corsage pyjama blouson chapeau tricot robe sandale imperméable mitaine foulard',
  "Couture et tricot": 'aiguille bobine ciseaux dentelle ourlet broderie bouton laine patron velours épingle maille ruban canevas crochet tissu coton pelote fermeture doublure',
  "Le temps qu'il fait": 'nuage orage tonnerre brouillard averse éclaircie grêle verglas canicule tempête bourrasque rosée givre soleil neige mistral bruine éclair thermomètre',
  "Les sports": 'natation escrime cyclisme tennis rugby équitation aviron judo football gymnastique marathon pétanque patinage basket voile escalade volley athlétisme lutte handball',
  "À l'école": 'cartable cahier trousse gomme tableau craie dictée récitation maîtresse pupitre calcul règle crayon grammaire géographie récréation encrier leçon élève buvard',
  "Pays du monde": 'Portugal Espagne Italie Norvège Japon Maroc Canada Brésil Irlande Pologne Autriche Mexique Islande Croatie Sénégal Finlande Belgique Vietnam Argentine Égypte',
};
export const capitales = (m) => m.normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').toUpperCase();
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [-1, 1]]; // toujours lisible de gauche à droite ou de haut en bas
const LETTRES = 'EEEEEEAAAAIIISSSNNNRRRTTTOOLLUUDDCMPGBVHF';

export const compter = (g, mot) => {
  let n = 0;
  for (let l = 0; l < g.length; l++) for (let c = 0; c < g[0].length; c++) for (let dl = -1; dl <= 1; dl++) for (let dc = -1; dc <= 1; dc++) {
    if ((dl || dc) && [...mot].every((x, k) => g[l + dl * k]?.[c + dc * k] === x)) n++;
  }
  return n;
};

export function motsMeles(r, theme, lignes = 14, colonnes = 14, nombre = 16) {
  for (;;) {
    const g = Array.from({ length: lignes }, () => Array(colonnes).fill(''));
    const places = [];
    for (const affiche of r.melange(THEMES[theme].split(' ')).sort((a, b) => b.length - a.length)) {
      const mot = capitales(affiche);
      if (places.length >= nombre || places.some((p) => p.mot.includes(mot) || mot.includes(p.mot))) continue;
      const essais = [];
      for (const [dl, dc] of DIRECTIONS) for (let l = 0; l < lignes; l++) for (let c = 0; c < colonnes; c++) {
        const fl = l + dl * (mot.length - 1), fc = c + dc * (mot.length - 1);
        if (fl < 0 || fl >= lignes || fc >= colonnes) continue;
        if ([...mot].every((x, k) => ['', x].includes(g[l + dl * k][c + dc * k]))) essais.push([dl, dc, l, c]);
      }
      if (!essais.length) continue;
      const [dl, dc] = r.melange([...new Set(essais.map((e) => `${e[0]},${e[1]}`))])[0].split(',').map(Number);
      const [, , l, c] = r.melange(essais.filter((e) => e[0] === dl && e[1] === dc))[0];
      [...mot].forEach((x, k) => { g[l + dl * k][c + dc * k] = x; });
      places.push({ mot, l, c, dl, dc });
    }
    const pleine = g.map((ligne) => ligne.map((x) => x || LETTRES[r.entier(LETTRES.length)]));
    // Le remplissage ne doit pas recréer un mot ailleurs par hasard.
    if (places.length >= 12 && places.every((p) => compter(pleine, p.mot) === 1)) return { theme, grille: pleine, places: places.sort((a, b) => a.mot.localeCompare(b.mot)) };
  }
}

export function lettresMelangees(r, theme, n = 8) {
  const mots = r.melange(THEMES[theme].split(' ')).filter((m) => m.length >= 5 && m.length <= 8).slice(0, n).map(capitales);
  return { theme, mots: mots.map((mot) => { let m; do m = r.melange([...mot]).join(''); while (m === mot); return { mot, melange: m }; }) };
}

/* ---------- Le bon compte ---------- */
export function bonCompte(r, taille) {
  for (;;) {
    const nombres = r.melange([...r.melange([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).slice(0, taille - 1), r.melange([25, 50, 75, 100])[0]]);
    const pile = r.melange(nombres), etapes = [];
    let v = pile[0], bon = true;
    for (const n of pile.slice(1)) {
      const op = r.melange([v + n <= 999 && ['+', v + n], v > n && v - n !== n && ['-', v - n], n > 1 && v > 1 && v * n <= 999 && ['×', v * n]].filter(Boolean))[0];
      if (!op) { bon = false; break; }
      etapes.push(`${v} ${op[0]} ${n} = ${op[1]}`);
      v = op[1];
    }
    if (bon && v >= 100 && !nombres.includes(v) && etapes.some((e) => e.includes('×'))) return { nombres: nombres.sort((a, b) => a - b), cible: v, etapes };
  }
}

/* ---------- Titres coupés en deux ---------- */
export function titresCoupes(r, titres, n = 7) {
  const paires = [], vus = new Set();
  for (const t of titres) {
    const mots = t.split(' ');
    if (mots.length < 3 || t.length > 36 || /[\d:;()"«».…/]/.test(t)) continue;
    let k = Math.floor(mots.length / 2);
    if (/^(d[eu]s?|la|les?|à|au|aux|en|et|un|une|sur|dans|pour)$/i.test(mots[k - 1]) && k > 1) k--;
    const debut = mots.slice(0, k).join(' '), fin = mots.slice(k).join(' ');
    // Deux moitiés identiques rendraient la réponse ambiguë.
    if (debut.length < 3 || vus.has(debut) || vus.has(fin)) continue;
    vus.add(debut).add(fin);
    paires.push({ debut, fin });
    if (paires.length === n) break;
  }
  if (paires.length < 4) return null;
  let ordre;
  do ordre = r.melange([...paires.keys()]); while (ordre.some((x, i) => x === i)); // jamais la réponse juste en face
  return { paires, ordre };
}

// Les thèmes tournent dans l'ordre, un par semaine : aucun ne revient avant d'avoir vu tous les autres.
export function themesDe(semaine) {
  const t = Object.keys(THEMES), i = semaine % t.length;
  return [t[i], t[(i + t.length / 2) % t.length]];
}
export function creerJeux(graine, titres, semaine = 0) {
  const r = hasard(graine), [t1, t2] = themesDe(semaine);
  return {
    facile: sudoku(r, 42, true), moyen: sudoku(r, 32, false), meles: motsMeles(r, t1),
    comptes: [bonCompte(r, 4), bonCompte(r, 4), bonCompte(r, 5)], lettres: lettresMelangees(r, t2), titres: titresCoupes(r, titres),
  };
}
