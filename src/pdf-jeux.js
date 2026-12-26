import { creerJeux } from './jeux.js';
import { dateSeule, jourSemaine, jourTele, plusJours } from './dates.js';

const [L, H, M] = [595.28, 841.89, 26], LARG = L - 2 * M;
const ROUGE = '#d9001b', JAUNE = '#ffd800', ENCRE = '#17161a', BLEU = '#1f5fbf', VERT = '#0b7552', VIOLET = '#7a2e9e';

function titre(doc, t, aide, x, y, l, couleur) {
  doc.rect(x, y, l, 22).fill(couleur);
  doc.font('titre').fontSize(19).fillColor('#fff').text(t, x + 7, y - 0.5, { lineBreak: false });
  if (aide) { const w = doc.widthOfString(t); doc.font('gras').fontSize(10.5).text(aide, x + 7 + w + 9, y + 5, { lineBreak: false }); }
}

function centrer(doc, t, x, y, l, h, corps) {
  doc.fontSize(corps).text(t, x + (l - doc.widthOfString(t)) / 2, y + (h - doc.currentLineHeight()) / 2, { lineBreak: false });
}

function dessinerSudoku(doc, grille, x, y, t, corps, depart) {
  const u = t / 9;
  for (let i = 0; i < 81; i++) {
    if (!grille[i]) continue;
    doc.font(depart && !depart[i] ? 'texte' : 'gras').fillColor(ENCRE);
    centrer(doc, String(grille[i]), x + (i % 9) * u, y + ((i / 9) | 0) * u, u, u, corps);
  }
  for (const gros of [false, true]) for (let k = 0; k <= 9; k++) {
    if ((k % 3 === 0) !== gros) continue;
    doc.lineWidth(gros ? t / 130 : t / 500).moveTo(x + k * u, y).lineTo(x + k * u, y + t).moveTo(x, y + k * u).lineTo(x + t, y + k * u).stroke(ENCRE);
  }
}

function dessinerMeles(doc, m, x, y, u, corps, solution) {
  const l = m.grille[0].length * u, h = m.grille.length * u;
  if (solution) {
    doc.save().lineCap('round').lineWidth(u * 0.8).strokeColor(JAUNE);
    for (const p of m.places) {
      const n = p.mot.length - 1, a = x + (p.c + 0.5) * u, b = y + (p.l + 0.5) * u;
      doc.moveTo(a, b).lineTo(a + p.dc * n * u, b + p.dl * n * u).stroke();
    }
    doc.restore();
  }
  doc.font('gras').fillColor(ENCRE);
  m.grille.forEach((ligne, i) => ligne.forEach((c, j) => centrer(doc, c, x + j * u, y + i * u, u, u, corps)));
  doc.lineWidth(solution ? 0.5 : 1.5).rect(x, y, l, h).stroke(ENCRE);
}

export function pagesJeux(doc, personne, titres) {
  // Même feuille toute la semaine : la graine est le dimanche précédent.
  const auj = jourTele(Date.now()), dimanche = plusJours(auj, -jourSemaine(auj));
  const j = creerJeux(`${dimanche}-${personne.id}`, titres, Math.floor(Date.parse(dimanche) / 6048e5));

  /* Recto : deux sudokus et les mots mêlés */
  doc.addPage();
  doc.rect(M, M, LARG, 46).fill(ROUGE);
  doc.font('logo').fontSize(37).fillColor('#fff').text('Jeux', M + 12, M + 1, { lineBreak: false });
  const w = doc.widthOfString('Jeux ');
  doc.fillColor(JAUNE).text('de la semaine', M + 12 + w, M + 1, { lineBreak: false });
  doc.font('gras').fontSize(11.5).fillColor('#fff').text(`Semaine du ${dateSeule(dimanche)}. Les solutions sont au dos.`, M, M + 16, { width: LARG - 12, align: 'right' });

  const t = 262, x2 = L - M - t, y1 = M + 56;
  titre(doc, 'Sudoku facile', '', M, y1, t, VERT);
  dessinerSudoku(doc, j.facile.grille, M, y1 + 28, t, 19);
  titre(doc, 'Sudoku moyen', '', x2, y1, t, BLEU);
  dessinerSudoku(doc, j.moyen.grille, x2, y1 + 28, t, 19);
  doc.font('texte').fontSize(11).fillColor(ENCRE).text('Chaque ligne, chaque colonne et chaque carré contient les chiffres de 1 à 9, une seule fois.', M, y1 + 28 + t + 7, { width: LARG });

  const y2 = y1 + 28 + t + 30, u = 27;
  titre(doc, 'Mots mêlés', j.meles.theme, M, y2, LARG, VIOLET);
  dessinerMeles(doc, j.meles, M, y2 + 30, u, 16);
  const xl = M + 14 * u + 18;
  doc.font('texte').fontSize(11).fillColor(ENCRE).text('Entourez ces mots, à lire vers la droite, vers le bas ou en diagonale.', xl, y2 + 29, { width: L - M - xl });
  doc.font('gras').fontSize(12.5);
  j.meles.places.forEach((p, i) => {
    const y = y2 + 78 + i * 20.5;
    doc.lineWidth(1).rect(xl, y + 1.5, 10, 10).stroke(ENCRE);
    doc.fillColor(ENCRE).text(p.mot, xl + 17, y - 1, { lineBreak: false });
  });

  /* Verso : chiffres, lettres, titres, puis les solutions à l'envers */
  doc.addPage();
  let y = M;
  titre(doc, 'Le bon compte', "Avec +, - et ×, chaque nombre servant une seule fois au plus", M, y, LARG, VERT);
  const lc = (LARG - 2 * 14) / 3;
  j.comptes.forEach((c, i) => {
    const x = M + i * (lc + 14), n = c.nombres.length, b = Math.min(31, (lc - (n - 1) * 4) / n);
    doc.rect(x, y + 30, lc, 34).fill(JAUNE);
    doc.font('titre').fillColor(ENCRE);
    centrer(doc, `Trouvez ${c.cible}`, x, y + 30, lc, 34, 24);
    c.nombres.forEach((v, k) => {
      const xb = x + (lc - n * b - (n - 1) * 4) / 2 + k * (b + 4);
      doc.lineWidth(1.5).rect(xb, y + 71, b, 26).stroke(ENCRE);
      doc.font('gras').fillColor(ENCRE); centrer(doc, String(v), xb, y + 71, b, 26, 14);
    });
    for (let k = 0; k < n - 1; k++) doc.lineWidth(0.6).moveTo(x, y + 121 + k * 20).lineTo(x + lc, y + 121 + k * 20).stroke('#888');
  });

  y += 200;
  titre(doc, 'Lettres mélangées', `Retrouvez le mot. Thème : ${j.lettres.theme.toLowerCase()}`, M, y, LARG, BLEU);
  j.lettres.mots.forEach((m, i) => {
    const x = M + (i % 2) * (LARG / 2 + 7), yl = y + 32 + ((i / 2) | 0) * 27;
    doc.font('titre').fontSize(19).fillColor(ENCRE).text(m.melange, x, yl, { characterSpacing: 2.5, lineBreak: false });
    [...m.mot].forEach((_, k) => doc.lineWidth(1).moveTo(x + 118 + k * 17, yl + 19).lineTo(x + 131 + k * 17, yl + 19).stroke(ENCRE));
  });

  y += 150;
  if (j.titres) {
    titre(doc, 'Titres coupés en deux', 'Reliez le début et la fin de ces programmes de la semaine', M, y, LARG, VIOLET);
    j.titres.paires.forEach((p, i) => {
      const yl = y + 30 + i * 22, fin = j.titres.paires[j.titres.ordre[i]].fin;
      doc.font('gras').fontSize(13).fillColor(ENCRE);
      doc.text(p.debut, M, yl, { width: 205, align: 'right', lineBreak: false });
      doc.circle(M + 218, yl + 8, 3).fill(ENCRE); doc.circle(M + 325, yl + 8, 3).fill(ENCRE);
      doc.fillColor(ENCRE).text(fin, M + 338, yl, { lineBreak: false });
    });
  }

  // Les solutions, tête en bas pour ne pas les lire sans le vouloir
  const hs = 226, ys = H - M - hs;
  doc.save().rotate(180, { origin: [L / 2, ys + hs / 2] });
  doc.lineWidth(1).rect(M, ys, LARG, hs).stroke(ENCRE);
  doc.font('titre').fontSize(17).fillColor(ENCRE).text('Solutions', M + 8, ys + 4, { lineBreak: false });
  const ts = 122, yt = ys + 40;
  const legende = (s, x) => doc.font('gras').fontSize(9.5).fillColor(ENCRE).text(s, x, yt - 13, { lineBreak: false });
  legende('Sudoku facile', M + 8); dessinerSudoku(doc, j.facile.solution, M + 8, yt, ts, 9, j.facile.grille);
  legende('Sudoku moyen', M + 142); dessinerSudoku(doc, j.moyen.solution, M + 142, yt, ts, 9, j.moyen.grille);
  legende('Mots mêlés', M + 276); dessinerMeles(doc, j.meles, M + 276, yt, ts / 14, 6.5, true);
  const xc = M + 410;
  legende('Le bon compte', xc);
  doc.font('texte').fontSize(9.5).text(j.comptes.map((c) => `${c.cible} : ${c.etapes.join(', ')}`).join('\n'), xc, yt, { width: L - M - xc - 6 });
  const yb = yt + ts + 6;
  doc.font('gras').fontSize(9.5).text('Lettres mélangées : ', M + 8, yb, { continued: true, width: LARG - 16 }).font('texte').text(`${j.lettres.mots.map((m) => m.mot.toLowerCase()).join(', ')}.`);
  if (j.titres) doc.font('gras').text('Titres : ', M + 8, doc.y + 2, { continued: true, width: LARG - 16 }).font('texte').text(`${j.titres.paires.map((p) => `${p.debut} ${p.fin}`).join(', ')}.`);
  doc.restore();
}
