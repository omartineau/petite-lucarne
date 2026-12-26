import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { fileURLToPath } from 'node:url';
import { parId } from './chaines.js';
import { choixDe } from './db.js';
import { heure, duree, dateSeule, jourLong, jourTele, nomJour, plusJours, couleurJour } from './dates.js';
import { pagesJeux } from './pdf-jeux.js';
import { grande } from './vues.js';
import { lienAcces } from './liens.js';

const police = (n) => fileURLToPath(new URL(`./polices/${n}.woff`, import.meta.url));
const maj = (s) => s[0].toUpperCase() + s.slice(1);
const [L, H, M] = [595.28, 841.89, 26]; // A4, et une marge que toutes les imprimantes respectent
const ROUGE = '#d9001b', JAUNE = '#ffd800', ENCRE = '#17161a';
const CORPS = [11, 10.5, 10], ESPACE = 12;

export const choixImprimables = (db, personne) => {
  const auj = jourTele(Date.now());
  return choixDe(db, personne.id, auj, plusJours(auj, 6)).filter((p) => p.debut > Date.now() && p.avis !== -1);
};

// Une photo absente ou trop lente ne bloque pas l'impression : une bande de couleur la remplace.
async function chargerPhoto(url) {
  if (!url?.startsWith('https://')) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const b = Buffer.from(await r.arrayBuffer());
    const jpeg = b[0] === 0xff && b[1] === 0xd8, png = b.readUInt32BE(0) === 0x89504e47;
    return r.ok && (jpeg || png) && b.length < 3e6 ? b : null;
  } catch { return null; }
}

function photo(doc, p, donnees, x, y, l, h, couleur) {
  doc.save().rect(x, y, l, h).clip();
  doc.rect(x, y, l, h).fill(couleur);
  if (donnees) {
    try {
      const im = doc.openImage(donnees), e = Math.max(l / im.width, h / im.height);
      // Une vignette trop petite serait toute pixelisée : mieux vaut la couleur du jour.
      if (im.width >= 280) doc.image(im, x - (im.width * e - l) / 2, y - (im.height * e - h) * 0.25, { width: im.width * e, height: im.height * e });
    } catch { /* image illisible : la bande de couleur suffit */ }
  }
  doc.restore();
}

function etoile(doc, x, y, t, couleur) {
  doc.save().translate(x, y).scale(t / 24).path('M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6l-6.4 3.7 1.6-7.1L1.8 9.4 9 8.6z').fill(couleur).restore();
}

const premierePhrase = (t) => /^.{25,}?[.!?…](?=\s+\p{Lu})/u.exec(t)?.[0] ?? t;

// Coupe un titre en deux lignes au plus ; les points de suspension ne viennent qu'à la fin.
export function lignesTitre(doc, titre, l) {
  doc.font('titre').fontSize(18);
  const lignes = [''];
  for (const mot of titre.split(' ')) {
    const essai = lignes.at(-1) ? `${lignes.at(-1)} ${mot}` : mot;
    if (doc.widthOfString(essai) <= l) lignes[lignes.length - 1] = essai;
    else if (lignes.at(-1)) lignes.push(mot); else lignes[0] = mot;
  }
  const deux = lignes.slice(0, 2);
  const raccourcir = (t, coupe) => {
    if (!coupe && doc.widthOfString(t) <= l) return t;
    while (t && doc.widthOfString(`${t}…`) > l) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  };
  return deux.map((t, i) => raccourcir(t, i === 1 && lignes.length > 2));
}
const PAS_TITRE = 18;

// Hauteur de tout ce qui est sous la photo.
const PIED = 14;
function mesurer(doc, p, l, texte, corps) {
  const lignes = lignesTitre(doc, p.titre, l), titre = lignes.length * PAS_TITRE + 1;
  const sous = p.sous_titre ? Math.min(25, doc.font('gras').fontSize(10).heightOfString(p.sous_titre, { width: l })) + 2 : 0;
  const hTexte = doc.font('texte').fontSize(corps).heightOfString(texte, { width: l });
  return { lignes, titre, sous, total: 10 + titre + sous + 2 + hTexte + PIED };
}

function programme(doc, p, donnees, texte, x, y, l, hPhoto, hTotal, couleur, corps) {
  photo(doc, p, donnees, x, y, l, hPhoto, couleur);
  const chaine = parId.get(p.chaine);
  doc.font('titre').fontSize(12.5);
  const num = String(chaine.numero), lNum = doc.widthOfString(num) + 6, lNom = doc.widthOfString(chaine.nom);
  doc.rect(x, y + hPhoto - 12, lNum + lNom + 13, 18).fill(chaine.couleur);
  doc.rect(x + 3, y + hPhoto - 9, lNum, 12).fill('#fff');
  doc.fillColor(chaine.couleur).text(num, x + 6, y + hPhoto - 10, { lineBreak: false });
  doc.fillColor('#fff').text(chaine.nom, x + lNum + 8, y + hPhoto - 10, { lineBreak: false });
  doc.font('titre').fontSize(17);
  const n = p.par_ia ? Math.max(1, p.interet - 2) : 0, lEtoiles = n ? n * 9 + 3 : 0;
  const h = heure(p.debut).replace(/ /g, '\u00a0'), lH = doc.widthOfString(h) + lEtoiles + 10;
  doc.rect(x + l - lH, y + hPhoto - 14, lH, 20).fill(JAUNE);
  for (let i = 0; i < n; i++) etoile(doc, x + l - lH + 4 + i * 9, y + hPhoto - 9, 9.5, ROUGE);
  doc.fillColor(ENCRE).text(h, x + l - lH + lEtoiles + 5, y + hPhoto - 13.5, { lineBreak: false });
  let cy = y + hPhoto + 10;
  const m = mesurer(doc, p, l, texte, corps);
  doc.font('titre').fontSize(18).fillColor(ENCRE);
  m.lignes.forEach((t, i) => doc.text(t, x, cy + i * PAS_TITRE - 1, { lineBreak: false }));
  cy += m.titre;
  if (p.sous_titre) { doc.font('gras').fontSize(10).fillColor(ENCRE).text(p.sous_titre, x, cy, { width: l, height: m.sous, ellipsis: true }); cy += m.sous; }
  cy += 2;
  doc.font('texte').fontSize(corps).fillColor(ENCRE);
  // Dernier recours seulement : couper avec « … » un texte qui déborde encore.
  const place = y + hTotal - PIED - cy;
  doc.text(texte, x, cy, { width: l, ...(doc.heightOfString(texte, { width: l }) > place + 0.5 ? { height: place, ellipsis: true } : {}) });
  // Le type et la durée, alignés en bas de la rangée
  const yPied = y + hTotal - 12;
  doc.font('gras').fontSize(10.5).fillColor(couleur).text(p.type ?? '', x, yPied, { lineBreak: false });
  const d = duree(p.debut, p.fin);
  doc.font('texte').fontSize(10.5).fillColor(ENCRE).text(d, x + l - doc.widthOfString(d), yPied, { lineBreak: false });
}

const largeur = (n) => (L - 2 * M - (n - 1) * ESPACE) / n;
const BANDEAU = 28, PHOTO_MIN = 40, PHOTO_MAX = 130, ENTRE = 9;

function rangee(doc, { jour, programmes, textes, bloc, corps }, photos, y, h) {
  const couleur = couleurJour(jour), l = largeur(programmes.length);
  doc.rect(M, y, L - 2 * M, 22).fill(couleur);
  doc.font('titre').fontSize(19).fillColor('#fff').text(maj(nomJour(jour)), M + 8, y - 0.5, { lineBreak: false });
  const x = M + 8 + doc.widthOfString(maj(nomJour(jour))) + 8;
  doc.font('gras').fontSize(11).text(dateSeule(jour), x, y + 4.5, { lineBreak: false });
  const hI = h - BANDEAU, hPhoto = Math.max(PHOTO_MIN, hI - bloc);
  programmes.forEach((p, i) => programme(doc, p, photos.get(p.id), textes[i], M + i * (l + ESPACE), y + BANDEAU, l, hPhoto, hI, couleur, corps));
}

// La feuille est imprimée : aucun texte ne doit renvoyer ailleurs. Chaque jour reçoit la hauteur
// dont il a besoin, puis la place restante sert aux accroches entières, et enfin aux photos.
export function repartir(doc, jours, dispo) {
  let corps;
  const bloc = (r) => Math.max(...r.programmes.map((p, i) => mesurer(doc, p, largeur(r.programmes.length), r.textes[i], corps).total));
  const rangs = jours.map(({ jour, programmes }) => ({ jour, programmes, textes: programmes.map((p) => premierePhrase(p.accroche)) }));
  let reste;
  for (corps of CORPS) {
    for (const r of rangs) Object.assign(r, { corps, bloc: bloc(r) });
    reste = dispo - rangs.reduce((t, r) => t + BANDEAU + PHOTO_MIN + r.bloc, 0) - (rangs.length - 1) * ENTRE;
    if (reste >= 0) break;
  }
  for (const r of rangs) r.programmes.forEach((p, i) => {
    const court = r.textes[i];
    r.textes[i] = p.accroche;
    const b = bloc(r);
    if (b - r.bloc <= Math.max(0, reste)) { reste -= b - r.bloc; r.bloc = b; } else r.textes[i] = court;
  });
  const part = reste / rangs.length;
  for (const r of rangs) r.h = BANDEAU + r.bloc + Math.min(PHOTO_MAX, PHOTO_MIN + part);
  return rangs;
}

function qrcode(doc, url, x, y, t) {
  const { size, data } = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules;
  const u = t / (size + 8); // 4 modules blancs autour, exigés par les lecteurs
  doc.rect(x, y, t, t).fill('#fff');
  for (let l = 0; l < size; l++) for (let c = 0; c < size; c++) if (data[l * size + c]) doc.rect(x + (c + 4) * u, y + (l + 4) * u, u + 0.05, u + 0.05);
  doc.fill('#000');
}

export async function creerPdf(db, personne) {
  const choix = choixImprimables(db, personne);
  if (!choix.length) return null;
  const jours = [...new Set(choix.map((p) => p.jour))];
  const photos = new Map(await Promise.all(choix.map(async (p) => [p.id, (await chargerPhoto(grande(p.image))) ?? (await chargerPhoto(p.image))])));
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, lang: 'fr-FR',
    info: { Title: `Télé ${personne.nom}, du ${jourLong(jours[0])} au ${jourLong(jours.at(-1))}` } });
  const fin = new Promise((ok, ko) => { const m = []; doc.on('data', (d) => m.push(d)).on('end', () => ok(Buffer.concat(m))).on('error', ko); });
  // Pour l'impression automatique : recto verso, retourné sur le grand côté, sans mise à l'échelle.
  doc._root.data.ViewerPreferences = doc.ref({ DisplayDocTitle: true, Duplex: 'DuplexFlipLongEdge', PrintScaling: 'None' });
  for (const n of ['titre', 'logo', 'texte', 'gras']) doc.registerFont(n, police(n));
  const poser = (liste, y, bas) => {
    const jours = liste.map((jour) => ({ jour, programmes: choix.filter((p) => p.jour === jour).sort((a, b) => a.debut - b.debut) }));
    for (const r of repartir(doc, jours, bas - y)) { rangee(doc, r, photos, y, r.h); y += r.h + ENTRE; }
  };

  // Recto : le titre, les premiers jours, et le QR code
  const recto = jours.slice(0, Math.max(1, Math.floor(jours.length / 2))), verso = jours.slice(recto.length);
  doc.addPage();
  doc.rect(M, M, L - 2 * M, 58).fill(ROUGE);
  doc.font('logo').fontSize(48).fillColor('#fff').text('Télé', M + 12, M + 1, { lineBreak: false });
  const lTele = doc.widthOfString('Télé ');
  doc.fillColor(JAUNE).text(personne.nom, M + 12 + lTele, M + 1, { lineBreak: false });
  doc.font('titre').fontSize(19).fillColor('#fff').text('La sélection de la semaine', M, M + 9, { width: L - 2 * M - 12, align: 'right' });
  doc.font('gras').fontSize(11).text(`Du ${jourLong(jours[0])} au ${jourLong(jours.at(-1))}`, M, M + 33, { width: L - 2 * M - 12, align: 'right' });

  const hQr = 104, yQr = H - M - hQr;
  poser(recto, M + 66, yQr - 10);
  const lien = lienAcces(personne, '/gouts');
  doc.rect(M, yQr, L - 2 * M, hQr).fill(JAUNE);
  qrcode(doc, lien, M + 6, yQr + 6, hQr - 12);
  const xT = M + hQr + 10, lT = L - M - xT - 12;
  doc.font('titre').fontSize(25).fillColor(ENCRE).text('Dites ce que vous aimez', xT, yQr + 10, { width: lT });
  doc.font('texte').fontSize(12.5).text("Visez ce carré avec l'appareil photo de votre téléphone. Vous pourrez changer vos préférences et dire ce qui vous a plu : la prochaine feuille en tiendra compte.", xT, yQr + 41, { width: lT });

  if (verso.length || personne.jeux) doc.addPage();
  if (verso.length) poser(verso, M, H - M);
  // Seconde feuille, facultative : les jeux, avec des titres de la semaine
  if (personne.jeux) {
    const grille = db.prepare(`SELECT DISTINCT titre FROM programmes WHERE jour BETWEEN ? AND ? AND fin - debut >= 2700000
      AND type IN ('Film', 'Téléfilm', 'Série', 'Documentaire', 'Reportage') ORDER BY debut`).all(jours[0], jours.at(-1));
    pagesJeux(doc, personne, [...choix, ...grille].map((p) => p.titre));
  }
  doc.end();
  return fin;
}
