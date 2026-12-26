# Petite Lucarne

« Il n'y a jamais rien de bien à la télé. » Petite Lucarne cherche à votre place dans les programmes de la TNT française et envoie chaque semaine une courte sélection, avec une raison de regarder chaque programme.

- **Un mail par semaine**, avec la sélection jour par jour.
- **Un petit site**, pensé d'abord pour le téléphone : la soirée, la semaine, « J'aime », « Pas pour moi » et les goûts de chacun.
- **Une feuille A4 recto verso** à imprimer, avec un QR code vers ses goûts. Elle peut partir seule vers une imprimante Epson, grâce à [Epson Connect](https://www.epsonconnect.com/).
- **Une feuille de jeux** en option : sudokus, mots mêlés, calcul et lettres, fabriqués sur place, avec les solutions.

| Le programme à imprimer | Les jeux, en option |
| --- | --- |
| ![Feuille du programme de la semaine](docs/programme.jpg) | ![Feuille de jeux](docs/jeux.jpg) |

Sur le téléphone, la soirée et la semaine :

<img src="docs/site.jpg" alt="Le site sur téléphone : la page Ce soir et la page Ma semaine" width="600">

Dans ces exemples, des paysages dessinés remplacent les photos des programmes, et le QR code mène à une adresse fictive.

## Mettre en route

Il faut Node 22.13 ou plus.

```bash
npm install
cp .env.example .env                           # puis remplir
npm run cli ajouter Maman adresse@exemple.fr   # affiche son lien personnel
npm start
```

La grille est relue chaque matin après 6 h, et le mail part le dimanche à 9 h (réglable). Le serveur doit donc rester allumé.

### Avec Docker ou Coolify

Le `Dockerfile` écoute sur le port 5340. Montez un stockage persistant sur `/app/data` : il contient la base et les liens secrets. Renseignez les variables de `.env.example` dans l'hébergeur, sauf `HOTE` et `PORT`, déjà réglés dans l'image. Avec `docker run`, le `.env` impose les siens : d'où `HOTE=0.0.0.0` ci-dessous, et des valeurs sans guillemets.

```bash
docker build -t petite-lucarne .
docker run -d -p 127.0.0.1:5340:5340 -v lucarne:/app/data --env-file .env --env HOTE=0.0.0.0 --name lucarne petite-lucarne
docker exec lucarne node src/cli.js liens
```

### Accès

Il n'y a pas de mot de passe : chaque personne a un lien secret (`npm run cli liens`), rappelé dans ses mails et dans le QR code de sa feuille. Qui a le lien a l'accès. Pour une mise en ligne, placez le site derrière HTTPS et renseignez `URL_SITE`.

### Icône sur le téléphone

Ouvrez d'abord le lien personnel. Sur iPhone, dans Safari : Partager, puis « Sur l'écran d'accueil ». Sur Android, dans Chrome : menu, puis « Ajouter à l'écran d'accueil ». L'icône ouvre le guide sans mot de passe : elle contient le lien personnel.

### Sélection

Avec une clé `ANTHROPIC_API_KEY`, Claude Haiku choisit les programmes et écrit les accroches. Les programmes absents de la grille sont écartés. Sans clé, ou en cas de panne, des règles simples prennent le relais. Avec une clé, les programmes, les goûts et les avis sont envoyés à l'API d'Anthropic.

### Envoyer avec Gmail

1. Activez la validation en deux étapes du compte Google.
2. Créez un mot de passe d'application sur <https://myaccount.google.com/apppasswords>.
3. Dans `.env` :

```bash
SMTP_URL=smtps://prenom.nom%40gmail.com:motdepasseapplication@smtp.gmail.com:465
# Si le port 465 est bloqué : smtp:// au début et 587 à la fin
MAIL_DE="Votre semaine télé <prenom.nom@gmail.com>"
```

`%40` remplace le `@`, et le mot de passe s'écrit sans espaces. Changer le mot de passe du compte Google annule les mots de passe d'application. L'option peut manquer sur un compte professionnel. Tout autre serveur SMTP convient aussi.

Essai : `npm run cli mail Maman`. Sans `SMTP_URL`, le mail est écrit dans `data/mails/`.

### Imprimer tout seul (Epson Email Print)

```bash
NOM=Maman
IMPRIMANTE=xxx@print.epsonconnect.com
MAIL_A=adresse@exemple.fr
```

Ces réglages sont lus au démarrage et la personne est créée si elle n'existe pas. L'envoi passe par `SMTP_URL`. Essai : `npm run cli imprimer Maman`. Le PDF part seul vers l'imprimante, en recto verso (`=+dl` ajouté à l'adresse). Ensuite, un mail à `MAIL_A` annonce que la feuille est partie à l'imprimante, avec le lien vers le site. Sans `MAIL_A`, aucun mail n'est envoyé.

Sur [epsonconnect.com](https://www.epsonconnect.com/), Email Print > Print Settings : décochez « Print Email Body » et « Print Sender's Information », et autorisez l'adresse d'envoi si la liste d'expéditeurs est active.

## Commandes

Pour plusieurs personnes, laissez `NOM`, `IMPRIMANTE` et `MAIL_A` vides et réglez les adresses avec `email` et `imprimante`.

`npm run cli importer | selection [refaire] | pdf | mail [nom] | imprimer [nom] | liens | email <nom> <adresse> | imprimante <nom> <adresse>`, et `npm test`.

Toutes les données sont dans `data/guide.db` (SQLite), le seul fichier à sauvegarder. Ne publiez ni `data/` ni `.env`.

## Crédits et licences

- Code sous licence [MIT](LICENSE).
- Programmes : [XML TV Fr](https://xmltvfr.fr/), service gratuit. Le fichier compressé est téléchargé une fois par jour. Les textes et photos des programmes appartiennent à leurs ayants droit et ne sont pas dans ce dépôt.
- Polices Sofia Sans et Atkinson Hyperlegible, sous [SIL Open Font License](licences/).

Projet personnel, sans lien avec les chaînes, les magazines de programmes, Epson ou Google.
