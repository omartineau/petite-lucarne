import { html, raw } from 'hono/html';
import { CHAINES, parId } from './chaines.js';
import { heure, duree, jourLong, jourCourt, plusJours, minutes, nomJour, dateSeule, couleurJour, jourTele } from './dates.js';

import { ref } from './liens.js';

const maj = (s) => s[0].toUpperCase() + s.slice(1);
const h = (ms) => heure(ms).replace(/ /g, '\u00a0');
const ico = (d) => raw(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`);
const ICONES = {
  soir: 'M3 7h18v12H3zM8 2l4 5 4-5', semaine: 'M4 5h16v15H4zM4 10h16M8 2v5M16 2v5',
  imprimer: 'M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z',
  gouts: 'M12 20S3 14.5 3 8.5A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.5C21 14.5 12 20 12 20z', non: 'M5 5l14 14M19 5L5 19',
};
// La source propose ses photos en petit (_A) et en grand (_D).
export const grande = (url) => url?.replace(/(voomotion\.be\/.+)_A\.jpg$/, '$1_D.jpg');

export const page = (titre, actif, contenu, { recharge = false, nom = '', jeton = '', jour = jourTele(Date.now()) } = {}) => html`<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="#d9001b">
  ${recharge ? raw('<meta http-equiv="refresh" content="5">') : ''}
  <title>${titre}</title>
  <link rel="icon" href="/favicon.ico" sizes="32x32">
  <link rel="icon" href="/icone.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" sizes="180x180" href="/icone-180.png">
  <meta name="apple-mobile-web-app-title" content="Télé${nom ? ` ${nom}` : ''}">
  ${jeton ? html`<link rel="manifest" href="/acces/${jeton}/app.webmanifest">` : ''}
  <link rel="preload" href="/polices/sofia.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/style.css">
  <script src="/app.js" defer></script>
</head>
<body style="--jour:${couleurJour(jour)}">
  <div class="une"><div>
    <a class="logo" href="/">Télé${nom ? html` <b>${nom}</b>` : ''}</a>
    ${actif ? html`<nav aria-label="Pages">
      ${[['/', 'Ce soir', 'soir'], ['/semaine', 'Ma semaine', 'semaine'], ['/gouts', 'Mes goûts', 'gouts']].map(([u, n, i]) =>
        html`<a href="${u}" ${actif === u ? raw('aria-current="page"') : ''}>${ico(ICONES[i])}${n}</a>`)}
    </nav>` : ''}
  </div></div>
  <main>${contenu}</main>
</body>
</html>`;

const boutons = (p) => html`<form class="avis" method="post" action="/avis">
  <input type="hidden" name="ref" value="${ref(p)}">
  <button name="valeur" value="1" aria-pressed="${p.avis === 1}">${ico(ICONES.gouts)}J'aime</button>
  <button name="valeur" value="-1" aria-pressed="${p.avis === -1}">${ico(ICONES.non)}Pas pour moi</button>
  <p role="status"></p>
</form>`;

const details = (p) => maj([
  p.type, p.saison && `saison ${p.saison}`, p.episode && `épisode ${p.episode}`, duree(p.debut, p.fin),
].filter(Boolean).join(', '));

const puce = (chaine) => html`<span class="puce" style="--c:${chaine.couleur}"><b>${chaine.numero}</b> ${chaine.nom}</span>`;
const etoiles = (p) => {
  const n = Math.max(1, p.interet - 2);
  return p.par_ia ? html`<span class="etoiles" role="img" aria-label="${n} étoile${n > 1 ? 's' : ''} sur 3">${[1, 2, 3].map((i) => html`<svg viewBox="0 0 24 24" class="${i > n ? 'vide-e' : ''}"><path d="M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6l-6.4 3.7 1.6-7.1L1.8 9.4 9 8.6z"/></svg>`)}</span>` : '';
};
const photo = (p, taille = '') => html`<div class="photo ${taille}">${p.image
  ? html`<img src="${taille === 'xl' ? grande(p.image) : p.image}" alt="" loading="${taille === 'xl' ? 'eager' : 'lazy'}" referrerpolicy="no-referrer">`
  : html`<span>${parId.get(p.chaine).nom}</span>`}</div>`;

const couverture = (p) => html`<article class="couverture">
  ${photo(p, 'xl')}
  <p class="macaron"><strong>${h(p.debut)}</strong> ${parId.get(p.chaine).nom}</p>
  <div class="titre"><h2>${p.titre}</h2>${p.sous_titre ? html`<p>${p.sous_titre}</p>` : ''}</div>
  <div class="texte">
    <p class="ligne">${puce(parId.get(p.chaine))} ${etoiles(p)}</p>
    <p class="accroche">${p.accroche}</p>
    ${p.raison ? html`<p class="raison">${p.raison}</p>` : ''}
    <p class="details">${details(p)}</p>
    ${boutons(p)}
  </div>
</article>`;

const article = (p) => html`<article class="article">
  ${photo(p)}
  <div class="tete">
    <p class="ligne">${puce(parId.get(p.chaine))}</p>
    <p class="ligne"><strong class="heure">${h(p.debut)}</strong> ${etoiles(p)}</p>
    <h3>${p.titre}</h3>
    ${p.sous_titre ? html`<p class="sous">${p.sous_titre}</p>` : ''}
  </div>
  <div class="texte">
    <p>${p.accroche}</p>
    ${p.raison ? html`<p class="raison">${p.raison}</p>` : ''}
    <p class="details">${details(p)}</p>
    ${boutons(p)}
  </div>
</article>`;

const depliant = (p) => html`<div class="deplie">
  <p>${p.resume ?? 'Pas de résumé pour ce programme.'}</p>
  <p class="details">${details(p)}</p>
  ${boutons(p)}
</div>`;

const tuile = ({ chaine, prime: p }) => html`<details class="tuile ${p.avis === -1 ? 'non' : ''}">
  <summary>${photo(p)}${puce(chaine)}
    <span class="heure">${h(p.debut)}${p.choisi ? html` <em>Notre choix</em>` : ''}</span>
    <span class="nom">${p.titre}</span>
    ${p.sous_titre ? html`<small>${p.sous_titre}</small>` : ''}
  </summary>
  ${depliant(p)}
</details>`;

const rangee = (chaine, p) => html`<details class="rangee ${p.avis === -1 ? 'non' : ''}">
  <summary><span class="heure">${h(p.debut)}</span>
    <span><span class="nom">${p.titre}</span>${p.sous_titre ? html`<small>${p.sous_titre}</small>` : ''}</span>${puce(chaine)}</summary>
  ${depliant(p)}
</details>`;

export function soiree({ nom, jeton, jour, auj, choix, grille, enCours }) {
  const ceSoir = jour === auj;
  const soir = choix.filter((p) => minutes(p.debut) >= 20 * 60 + 30), journee = choix.filter((p) => !soir.includes(p));
  const [premier, ...autres] = soir;
  const liste = (cle) => grille.filter((l) => l[cle]).map((l) => rangee(l.chaine, l[cle]));
  const avant = liste('avant'), apres = liste('apres');
  return page(`${ceSoir ? 'Ce soir' : maj(jourLong(jour))} à la télé`, '/', html`
    <div class="onglets" role="navigation" aria-label="Choisir un jour">
      ${[...Array(7).keys()].map((i) => plusJours(auj, i)).map((j) =>
        html`<a href="/?jour=${j}" style="--c:${couleurJour(j)}" aria-label="${jourLong(j)}" ${j === jour ? raw('aria-current="date"') : ''}>${jourCourt(j)} <b>${+j.slice(8)}</b></a>`)}
    </div>
    <header class="bandeau"><h1>${ceSoir ? 'Ce soir' : maj(nomJour(jour))}</h1><p>${ceSoir ? jourLong(jour) : dateSeule(jour)}</p></header>
    ${premier ? couverture(premier) : html`<p class="vide">${enCours ? 'La sélection se prépare, elle arrive dans un instant.' : 'Pas de coup de cœur pour cette soirée. Voici tout ce qui passe.'}</p>`}
    ${autres.length ? html`<section><h2 class="rubrique">À voir aussi</h2><div class="articles">${autres.map(article)}</div></section>` : ''}
    <section><h2 class="rubrique">À 21 h sur vos chaînes</h2><p class="aide">Touchez un programme pour lire son résumé.</p>
      <div class="tuiles">${grille.map(tuile)}</div></section>
    ${avant.length ? html`<section><h2 class="rubrique">Juste avant</h2><div class="rangees">${avant}</div></section>` : ''}
    ${apres.length ? html`<section><h2 class="rubrique">Plus tard dans la soirée</h2><div class="rangees">${apres}</div></section>` : ''}
    ${journee.length ? html`<section><h2 class="rubrique">Dans l'après-midi</h2><div class="articles">${journee.map(article)}</div></section>` : ''}`,
  { recharge: enCours && !premier, nom, jeton, jour });
}

export const rienAImprimer = (nom) => page('Pas de sélection', '/', html`
  <header class="intro"><h1>Rien à imprimer</h1></header>
  <p class="vide">La sélection de la semaine n'est pas encore prête. <a href="/semaine">Voir ma semaine</a></p>`, { nom });

export function semaine({ nom, jeton, auj, choix, enCours }) {
  const jours = [...new Set(choix.map((p) => p.jour))];
  return page('Ma semaine télé', '/semaine', html`
    <header class="intro"><h1>Ma semaine</h1><p>${choix.length ? `${choix.length} programmes qui valent d'allumer la télé.` : 'La sélection des sept prochains jours.'}</p>
      ${choix.length && !enCours ? html`<a class="bouton" href="/programme.pdf">${ico(ICONES.imprimer)}Imprimer ma semaine</a>` : ''}</header>
    ${enCours ? html`<p class="vide">Une nouvelle sélection se prépare. La page se mettra à jour toute seule.</p>` : ''}
    ${jours.map((j) => html`<section style="--jour:${couleurJour(j)}">
      <h2 class="bandeau"><span>${j === auj ? "Aujourd'hui" : maj(nomJour(j))}</span> <small>${dateSeule(j)}</small></h2>
      <div class="articles">${choix.filter((p) => p.jour === j).sort((a, b) => a.debut - b.debut).map(article)}</div>
    </section>`)}
    ${!jours.length && !enCours ? html`<p class="vide">Aucune sélection pour le moment.</p>` : ''}`, { recharge: enCours, nom, jeton });
}

export function gouts({ personne, avis, enregistre }) {
  const liste = (v) => avis.filter((a) => a.valeur === v);
  const bloc = (titre, l, vide) => html`<section><h2 class="rubrique">${titre}</h2>
    ${l.length ? html`<ul class="mes-avis">${l.map((a) => html`<li><span>${a.titre}</span>
      <form method="post" action="/avis/oublier"><input type="hidden" name="cle" value="${a.cle}"><button aria-label="Retirer ${a.titre}">Retirer</button></form></li>`)}</ul>`
      : html`<p class="vide">${vide}</p>`}</section>`;
  return page('Mes goûts', '/gouts', html`
    <header class="intro"><h1>Mes goûts</h1><p>Plus vous en dites, mieux la sélection vous ressemble.</p></header>
    ${enregistre ? html`<p class="ok" role="status">C'est enregistré.</p>` : ''}
    <form class="gouts" method="post" action="/gouts">
      <label class="rubrique" for="aime">J'aime</label>
      <textarea id="aime" name="aime" rows="6" maxlength="1500">${personne.aime}</textarea>
      <label class="rubrique" for="aime_pas">Je n'aime pas</label>
      <textarea id="aime_pas" name="aime_pas" rows="4" maxlength="1500">${personne.aime_pas}</textarea>
      <fieldset><legend class="rubrique">Mes chaînes</legend>
        ${CHAINES.map((c) => html`<label style="--c:${c.couleur}"><input type="checkbox" name="chaines" value="${c.id}" ${personne.chaines.includes(c.id) ? raw('checked') : ''}><span><b>${c.numero}</b> ${c.nom}</span></label>`)}
      </fieldset>
      <fieldset class="seul"><legend class="rubrique">Sur la feuille imprimée</legend>
        <label style="--c:var(--encre)"><input type="checkbox" name="jeux" value="1" ${personne.jeux ? raw('checked') : ''}><span>Ajouter la page de jeux</span></label>
      </fieldset>
      <div class="actions">
        <button name="refaire" value="1" class="principal">Enregistrer et refaire ma sélection</button>
        <button>Enregistrer seulement</button>
      </div>
    </form>
    ${bloc("Les programmes que j'aime", liste(1), "Touchez « J'aime » sur un programme pour le retrouver ici.")}
    ${bloc('Ceux qui ne sont pas pour moi', liste(-1), 'Rien pour le moment.')}`, { nom: personne.nom, jeton: personne.jeton });
}

export const porte = () => page('Ma semaine télé', null, html`
  <header class="intro"><h1>Votre semaine télé</h1></header>
  <p class="vide">Pour entrer, ouvrez le lien reçu par email. Il n'y a pas de mot de passe à retenir.</p>`);
