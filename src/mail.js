import { mkdirSync, writeFileSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { html } from 'hono/html';
import { parId } from './chaines.js';
import { lienAcces } from './liens.js';
import { choixImprimables, creerPdf } from './pdf.js';
import { grande } from './vues.js';
import { heure, duree, jourLong, couleurJour } from './dates.js';

const maj = (s) => s[0].toUpperCase() + s.slice(1);
const P = 'font-family:Verdana,Arial,sans-serif;color:#17161a;';
const T = "font-family:'Arial Narrow',Arial,sans-serif;font-weight:bold;";

// Tableaux et styles en ligne : c'est ce que les messageries affichent de façon fiable.
export function composer(db, personne, { imprimee = false } = {}) {
  const choix = choixImprimables(db, personne);
  if (!choix.length) return null;
  const lien = lienAcces(personne);
  const jours = [...new Set(choix.map((p) => p.jour))];
  const phares = [...choix].sort((a, b) => b.interet - a.interet).slice(0, 2).map((p) => p.titre.replace(/[.…\s]+$/, ''));
  const une = [...choix].sort((a, b) => b.interet - a.interet).find((p) => p.image);
  const sujet = `${imprimee ? "Votre programme télé est à l'imprimante" : 'Votre semaine télé'} : ${phares.join(', ')}…`;
  const bouton = (texte) => html`<a href="${lien}" style="display:block;background:#17161a;color:#ffffff;text-align:center;padding:18px;font:bold 19px Verdana,Arial,sans-serif;text-decoration:none">${texte}</a>`;
  const corps = html`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${sujet}</title></head>
<body style="margin:0;background:#f0eff2"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:16px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff">
<tr><td style="background:#d9001b;padding:20px 20px 22px"><h1 style="${T}margin:0;font-size:42px;line-height:1;font-style:italic;color:#ffffff">Télé <span style="color:#ffd800">${personne.nom}</span></h1>
<p style="margin:10px 0 0;font:17px/1.5 Verdana,Arial,sans-serif;color:#ffffff">${choix.length} programmes choisis pour vous, du ${jourLong(jours[0])} au ${jourLong(jours.at(-1))}.</p></td></tr>
${imprimee ? html`<tr><td style="padding:24px 20px"><p style="${P}margin:0 0 18px;font-size:19px;line-height:1.5">Votre feuille de la semaine a été envoyée à l'imprimante. Vous pouvez aussi tout retrouver sur votre téléphone.</p>${bouton('Ouvrir mon guide télé')}</td></tr>` : ''}
${une ? html`<tr><td><img src="${grande(une.image)}" alt="" width="620" style="display:block;width:100%;height:auto"></td></tr>
<tr><td style="background:#ffd800;padding:14px 20px"><p style="${T}margin:0;font-size:26px;line-height:1.1;color:#17161a">${une.titre}</p><p style="${P}margin:4px 0 0;font-size:16px">${maj(jourLong(une.jour))}, ${heure(une.debut)}, ${parId.get(une.chaine).nom}</p></td></tr>` : ''}
${jours.map((j) => html`<tr><td style="padding:28px 0 0"><h2 style="${T}margin:0;font-size:28px;line-height:1;background:${couleurJour(j)};color:#ffffff;padding:10px 20px 12px">${maj(jourLong(j))}</h2></td></tr>
${choix.filter((p) => p.jour === j).sort((a, b) => a.debut - b.debut).map((p) => html`<tr><td style="padding:18px 20px 4px">
<p style="${P}margin:0 0 6px;font-size:18px"><b>${heure(p.debut)}</b> sur <b>${parId.get(p.chaine).nom}</b> (chaîne ${parId.get(p.chaine).numero}), ${duree(p.debut, p.fin)}</p>
<h3 style="${T}margin:0 0 8px;font-size:27px;line-height:1.1;color:${couleurJour(j)}">${p.titre}</h3>
${p.sous_titre ? html`<p style="${P}margin:0 0 8px;font-size:17px;font-weight:bold">${p.sous_titre}</p>` : ''}
<p style="${P}margin:0;font-size:17px;line-height:1.55">${p.accroche}</p></td></tr>`)}`)}
<tr><td style="padding:32px 20px">${bouton('Voir le programme et donner mon avis')}
<p style="${P}margin:16px 0 0;font-size:15px;line-height:1.5">Ce lien vous est personnel : il ouvre directement votre guide, sans mot de passe.${imprimee ? '' : ' La version à imprimer est en pièce jointe.'}</p></td></tr>
</table></td></tr></table></body></html>`;
  const texte = [`VOTRE SEMAINE TÉLÉ`, ...(imprimee ? [`Votre feuille a été envoyée à l'imprimante. Sur votre téléphone : ${lien}`] : []), ...jours.map((j) => [`\n${maj(jourLong(j))}`, ...choix.filter((p) => p.jour === j).sort((a, b) => a.debut - b.debut).map((p) =>
    `- ${heure(p.debut)}, ${parId.get(p.chaine).nom} : ${p.titre}${p.sous_titre ? ` (${p.sous_titre})` : ''}\n  ${p.accroche}`)].join('\n')), `\nVoir le programme : ${lien}`].join('\n');
  return { sujet, html: String(corps), texte };
}

// `imprimee` : la feuille vient de partir vers l'imprimante, inutile de la joindre.
export async function envoyer(db, personne, { imprimee = false, transport = process.env.SMTP_URL && nodemailer.createTransport(process.env.SMTP_URL) } = {}) {
  const m = composer(db, personne, { imprimee });
  if (!m) throw new Error('aucun programme à envoyer');
  if (!transport || !personne.email) {
    mkdirSync('data/mails', { recursive: true });
    const f = `data/mails/${new Date().toISOString().slice(0, 10)}-${personne.id}.html`;
    writeFileSync(f, m.html);
    return `non envoyé (SMTP_URL ou adresse absente), écrit dans ${f}`;
  }
  await transport.sendMail({ from: process.env.MAIL_DE, to: personne.email, subject: m.sujet, html: m.html, text: m.texte,
    attachments: imprimee ? [] : [{ filename: 'ma-semaine-tele.pdf', content: await creerPdf(db, personne), contentType: 'application/pdf' }] });
  return `envoyé à ${personne.email}`;
}

// Epson Email Print : « =+dl » avant le @ demande le recto verso, retourné sur le bord long.
// https://www.epsonconnect.com/faq/en/index.htm
export function adresseRectoVerso(adresse) {
  const [local, domaine] = adresse.split('@');
  if (!/(^|\.)epsonconnect\.com$/i.test(domaine ?? '') || local.includes('=+')) return adresse;
  return `${local}=+dl@${domaine}`;
}

// Un envoi à part, sans texte : l'imprimante ne doit recevoir que la feuille.
export async function imprimer(db, personne, transport = process.env.SMTP_URL && nodemailer.createTransport(process.env.SMTP_URL)) {
  if (!personne.imprimante) return 'pas d’imprimante';
  const pdf = await creerPdf(db, personne);
  if (!pdf) throw new Error('aucun programme à imprimer');
  if (!transport) return 'non envoyé (SMTP_URL absente)';
  const to = adresseRectoVerso(personne.imprimante);
  await transport.sendMail({ from: process.env.MAIL_DE, to, subject: 'Programme télé', text: '',
    attachments: [{ filename: 'ma-semaine-tele.pdf', content: pdf, contentType: 'application/pdf' }] });
  return `envoyé à ${to}`;
}
