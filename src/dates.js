// Tout est affiché à l'heure de Paris, quel que soit le fuseau du serveur.
const fmt = new Intl.DateTimeFormat('fr-CA', {
  timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export function paris(ms) {
  const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute };
}
export const plusJours = (jour, n) =>
  new Date(Date.parse(jour + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const jourSemaine = (jour) => new Date(jour + 'T12:00:00Z').getUTCDay();

// La journée de télé va jusqu'à 5 h du matin : un film à 0 h 30 appartient à la veille.
export function jourTele(ms) {
  const { jour, h } = paris(ms);
  return h < 5 ? plusJours(jour, -1) : jour;
}
export function heure(ms) {
  const { h, m } = paris(ms);
  return `${h} h ${String(m).padStart(2, '0')}`;
}
// Espace insécable avant la ponctuation double, pour ne jamais commencer une ligne par « : ».
export const typo = (s) => s?.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') ?? null;
// Minutes depuis minuit, en prolongeant la soirée au-delà de 24 h.
export function minutes(ms) {
  const { h, m } = paris(ms);
  return (h < 5 ? h + 24 : h) * 60 + m;
}
const nom = (opts) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...opts });
const long = nom({ weekday: 'long', day: 'numeric', month: 'long' });
const court = nom({ weekday: 'short' });
export const jourLong = (j) => long.format(new Date(j + 'T12:00:00Z'));
export const jourCourt = (j) => court.format(new Date(j + 'T12:00:00Z')).replace('.', '');
export function duree(debut, fin) {
  const m = Math.round((fin - debut) / 6e4);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;
}
export const nomJour = (j) => nom({ weekday: 'long' }).format(new Date(j + 'T12:00:00Z'));
export const dateSeule = (j) => nom({ day: 'numeric', month: 'long' }).format(new Date(j + 'T12:00:00Z'));
// Chaque jour a sa couleur, comme les onglets d'un magazine (dimanche = 0).
export const COULEURS_JOURS = ['#0a6f80', '#1f5fbf', '#0b7552', '#b84300', '#7a2e9e', '#c4124a', '#8f1d1d'];
export const couleurJour = (j) => COULEURS_JOURS[jourSemaine(j)];
