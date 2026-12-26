export const urlSite = () => (process.env.URL_SITE || 'http://127.0.0.1:5340').replace(/\/$/, '');
// Les numéros internes changent à chaque import : chaîne + heure de début désigne un programme durablement.
export const ref = (p) => `${p.chaine}-${p.debut / 1000}`;
export const parRef = (db, r) => {
  const m = /^([\w.]+)-(\d{9,11})$/.exec(r ?? '');
  return m ? db.prepare('SELECT * FROM programmes WHERE chaine = ? AND debut = ?').get(m[1], m[2] * 1000) : undefined;
};
export const lienAcces = (personne, vers) => `${urlSite()}/acces/${personne.jeton}${vers ? `?vers=${vers}` : ''}`;
export const versPermis = (v) => (/^\/(gouts|semaine)$/.test(v ?? '') ? v : '/');
