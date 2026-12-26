// Chaînes gratuites de la TNT, dans l'ordre de la télécommande. `d` : cochée au départ.
export const CHAINES = [
  ['TF1.fr', 1, 'TF1', 1], ['France2.fr', 2, 'France 2', 1], ['France3.fr', 3, 'France 3', 1],
  ['France4.fr', 4, 'France 4', 1], ['France5.fr', 5, 'France 5', 1], ['M6.fr', 6, 'M6', 1],
  ['Arte.fr', 7, 'Arte', 1], ['LaChaineParlementaire.fr', 8, 'LCP', 1], ['W9.fr', 9, 'W9', 1],
  ['TMC.fr', 10, 'TMC', 1], ['NT1.fr', 11, 'TFX', 0], ['Gulli.fr', 12, 'Gulli', 0],
  ['BFMTV.fr', 13, 'BFM TV', 0], ['CNews.fr', 14, 'CNews', 0], ['LCI.fr', 15, 'LCI', 0],
  ['FranceInfo.fr', 16, 'franceinfo', 0], ['CStar.fr', 17, 'CStar', 0], ['T18.fr', 18, 'T18', 1],
  ['NOVO19.fr', 19, 'NOVO19', 1], ['TF1SeriesFilms.fr', 20, 'TF1 Séries Films', 1],
  ['LEquipe21.fr', 21, "L'Équipe", 0], ['6ter.fr', 22, '6ter', 1], ['Numero23.fr', 23, 'RMC Story', 1],
  ['RMCDecouverte.fr', 24, 'RMC Découverte', 1], ['Cherie25.fr', 25, 'RMC Life', 1],
].map(([id, numero, nom, d]) => ({ id, numero, nom, d: !!d }));
// Une couleur par chaîne pour la repérer d'un coup d'œil (texte blanc lisible dessus).
const COULEURS = { 1: '#1b3fae', 2: '#d3122c', 3: '#1668c7', 4: '#7a2ea0', 5: '#1f7d3c', 6: '#3a3a3a', 7: '#c03a08', 8: '#0f6f8a', 9: '#a3186e', 10: '#5a3fc0', 18: '#a11d1d', 19: '#0b6e5f', 20: '#2c4a8a', 22: '#b0257f', 23: '#8a3b12', 24: '#9c4400', 25: '#b21e5b' };
for (const c of CHAINES) c.couleur = COULEURS[c.numero] ?? '#444444';
export const parId = new Map(CHAINES.map((c) => [c.id, c]));
