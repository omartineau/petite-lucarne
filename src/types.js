// La grille contient plus de cent genres, qui changent d'une source à l'autre :
// on les ramène à quelques mots de tous les jours.
const PRECIS = [
  [/court.métrage/i, 'Court métrage'],
  [/téléfilm/i, 'Téléfilm'],
  [/feuilleton/i, 'Feuilleton'],
  [/série/i, 'Série'],
  [/reportage|(magazine|mag|émissions?|emissions?) (de |d')?(société|découvertes?)/i, 'Reportage'],
  [/\bdoc/i, 'Documentaire'],
  [/concert|musicale?|emissions? musique|clips/i, 'Musique'],
  [/spectacle|théâtre|ballet|cirque|opéra/i, 'Spectacle'],
  [/\bjeux?\b/i, 'Jeu'],
  [/magazine|\bmag\b|[ée]missions?|divertissement|variétés|talk|débat|interview|culture infos|téléréalité|télé-réalité/i, 'Émission'],
  [/films?\b/i, 'Film'],
];
// Genres vagues : ils décrivent un sujet, pas un format.
const VAGUES = [
  [/journal|météo|information, /i, 'Émission'],
  [/histoire|nature|animalier|découverte|science(?!.fiction)|voyage|information|culture|société/i, 'Documentaire'],
  [/musique/i, 'Musique'],
  [/sport|football|rugby|golf|tennis|cyclisme/i, 'Sport'],
];
const FICTION = /policier|drame|comédie|fiction|fantastique|aventure|thriller|suspense|western|guerre|romance|historique|animation|action|cinéma|sentimental/i;
const chercher = (regles, g) => regles.find(([r]) => r.test(g))?.[1] ?? null;

export const typePrecis = (genre) => (genre ? chercher(PRECIS, genre.normalize('NFC')) : null);
export function typeDe({ genre, saison, episode, sous_titre }) {
  if (!genre) return null;
  const g = genre.normalize('NFC');
  return typePrecis(g) ?? chercher(VAGUES, g) ?? (FICTION.test(g) ? (saison || episode || sous_titre ? 'Série' : 'Film') : 'Émission');
}
