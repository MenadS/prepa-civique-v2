# Prépa Civique 2 – Collaborative Edition

Application web (PWA, fonctionne hors connexion) et Android pour préparer l’**examen civique de la naturalisation** à partir du **Livret du citoyen — édition mai 2026** (ministère de l’Intérieur) et des ressources officielles : fiches, QCM, flashcards, examens blancs, frise, cartes et schémas.

La **version 2** conserve toute la première application et ajoute un **mode collaboratif** temps réel pour deux joueurs, **OA – Joueur 1** et **JSK – Joueur 2** : challenges immédiats ou différés, Quiz Battle, préparation collective avec discussion, Vrai ou Faux, Devine le terme, Associer, « Qui répond le plus vite ? », défi du jour, tableau des scores, séries et badges, et **8 thèmes graphiques** au choix de chaque joueur (dont OA blanc et bleu ciel, JSK jaune et vert).

| | Site | Android |
|---|---|---|
| V1 (inchangée) | https://menads.github.io/prepa-civique/ | `app.prepacivique.examen` |
| **V2 – Collaborative Edition** (version 3.3 depuis décembre 2026) | https://menads.github.io/prepa-civique-v2/ | `app.prepacivique.collab` |

La **version 3.0** ajoute, sans rien retirer, l’espace **« Réviser ensemble »** : cours classés par thème avec la progression de chacun et du duo, séances de révision à deux (sur deux téléphones ou sur un seul écran pendant un appel, lecture commune de la fiche, réponses séparées ou communes), examens blancs à deux (officiel, aléatoire, sur vos erreurs, de révision, points faibles) et trois jeux coopératifs (objectif commun, rattrapage, chaîne de révision). Même lien, mêmes comptes, même configuration Firebase.

La **version 3.1** ajoute la **liste officielle CSP** (questions de connaissance de la carte de séjour pluriannuelle) à part, avec réponses, explications et sources, **309 nouvelles questions** (138 de la liste CSP et 171 tirées des fiches officielles « Formation civique », chacune avec le lien de sa fiche), des **séries d’entraînement de 10, 20, 30, 40, 50 ou 60 questions**, et le choix « Liste CSP » dans les jeux et les séances à deux. Toujours sans modifier Firebase.

La **version 3.2** ajoute une rubrique **« Mises en situation »** directement sur l’accueil (et dans « Réviser » et le menu) : **121 nouvelles mises en situation** de la vie quotidienne, soit 205 au total, classées en **10 rubriques** (citoyenneté, institutions, laïcité et religion, école, vie quotidienne, travail, justice, valeurs de la République, écologie, vie démocratique). Chaque correction donne l’explication, la **règle à retenir** et la source : Livret du citoyen, fiche officielle « Formation civique » ou fiche pratique de **Service-Public.fr**. Même lien, mêmes comptes, Firebase inchangé.

La **version 3.3** amène ces mises en situation dans le **mode collaboratif** : une page **« Mises en situation à deux »** (onglet Duo, « Réviser ensemble », accueil et page « Mises en situation ») avec les 10 rubriques et la réussite de chacun et du duo, puis huit façons de les jouer à deux : séance de révision (deux téléphones ou un seul écran), examen de 12 situations en 15 minutes, Quiz Battle, Challenge, Vrai ou Faux, objectif commun et chaîne de révision. La difficulté **« Mises en situation »** et le choix des rubriques s’ajoutent aussi aux réglages des jeux et des séances à deux, la rubrique s’affiche avec chaque question, et la page de progression du duo gagne une partie « par rubrique ». Toujours sans modifier Firebase.

- **Nouveautés 3.0 à 3.3, mode d’emploi** : [docs/V3-GUIDE.md](docs/V3-GUIDE.md)
- **Guide d’installation et d’utilisation**, création des deux comptes, fonctionnement des challenges : [docs/V2-GUIDE.md](docs/V2-GUIDE.md)
- **Architecture, serveur Firebase, sécurité, tests, déploiement, mises à jour, ajout de joueurs** : [docs/V2-MAINTENANCE.md](docs/V2-MAINTENANCE.md)

> Application **indépendante et non officielle**. Elle n’est ni éditée ni validée par le ministère de l’Intérieur. Les emblèmes OA et JSK sont des dessins originaux inspirés des couleurs des clubs, pas leurs logos.

## Contenu

| Élément | Volume |
|---|---|
| Fiches de révision (5 thématiques officielles) | 24 chapitres, chacun avec ses références de pages du Livret |
| Notions « À retenir absolument » = flashcards | 305 |
| Questions à choix multiple (4 propositions, 1 bonne réponse) | 1 141 : les 258 questions de la liste officielle (naturalisation), 166 questions tirées du Livret, 76 mises en situation, (2.1) 211 questions tirées des fiches officielles de formation-civique.interieur.gouv.fr, (3.1) 138 questions de la liste officielle CSP et 171 nouvelles questions tirées des fiches, et (3.2) 121 nouvelles mises en situation |
| Mises en situation (page « Mises en situation ») | 205, en 10 rubriques ; les 121 de la 3.2 citent le Livret (40), une fiche « Formation civique » (63) ou une fiche de Service-Public.fr (18), avec une « règle à retenir » |
| Liste officielle CSP (191 numéros) | 138 questions rédigées en 3.1 + 53 numéros qui reprennent une question déjà présente (signalée « Aussi liste CSP n° ») ; les numéros 186 et 189 ont le même intitulé, d’où 190 questions distinctes |
| Examens blancs fixes, sans question commune | 6 (+ un examen aléatoire illimité) |
| Frise chronologique | 14 périodes, 52 événements |
| Cartes | 13 régions / 96 départements, relief, 5 fleuves, 24 villes et sites, 12 territoires d’outre-mer |
| Schémas interactifs | séparation des pouvoirs, « qui élit qui ? », Parlement, organisation territoriale, parcours scolaire |

Chaque question renvoie à sa page du Livret et à sa fiche. Les rares réponses que le Livret ne traite pas sont signalées par l’encadré « Précision hors Livret », avec le texte officiel utilisé. Le document [`docs/ANALYSE-LIVRET.md`](docs/ANALYSE-LIVRET.md) détaille la méthode, l’organisation du Livret par thème et les différences relevées entre les sources.

## Fonctionnalités (cahier des charges §16)

- **16.1 Frise chronologique** (`/frise`) : périodes cliquables, échelle resserrée pour les périodes anciennes, fiche de chaque date (contexte, importance, à retenir, personnages, liens), mini-QCM.
- **16.2 Cartes** (`/cartes`) : régions, relief / fleuves / mers, grandes villes, patrimoine, outre-mer ; panneau d’information au clic ; exercices « trouver la région », « placer la ville », « nommer le fleuve », « situer l’outre-mer ».
- **16.3 Schémas des institutions** (`/institutions`) : chaque case est cliquable (explication, pages, questions d’entraînement).
- **16.4 Flashcards** (`/flashcards`) : recto / verso, illustration, 4 niveaux (*Je ne connais pas*, *J’ai des difficultés*, *Je connais partiellement*, *Je maîtrise*) et répétition espacée (2 min, 1 jour, puis intervalles croissants).
- **16.5 Examens blancs** (`/examens`) : 40 questions (28 connaissances + 12 mises en situation), 45 minutes, 4 propositions, seuil 32/40 (80 %), répartition par thème de l’arrêté du 10 octobre 2025, reprise après fermeture, bilan détaillé et chapitres à renforcer.
- **16.6 Révision du jour** (`/revision-du-jour`) : séance de 15, 20 ou 30 minutes : nouvelles notions, flashcards dues, erreurs récentes, questions déjà étudiées, mini-test de validation.
- **16.7 À retenir absolument** (`/retenir` et dans chaque fiche) : dates, personnages, principes, institutions, chiffres, définitions ; filtres et mode « masquer les réponses ».
- **Suivi** (`/progression`) : courbe des examens blancs avec la ligne du seuil, réussite par thème, maîtrise des flashcards, calendrier d’activité, sauvegarde / restauration des données.

Sans compte, la progression reste dans le navigateur (`localStorage`). Avec un compte joueur (V2) ou un code de synchronisation (V1), elle est aussi enregistrée dans Firebase pour être retrouvée sur les autres appareils.

## Lancer le projet

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

Le dossier `dist/` produit par `npm run build` est un site statique (chemins relatifs) : il peut être servi depuis n’importe quel dossier, ou embarqué dans une WebView.

## Synchronisation entre appareils

Avec un simple code (sans compte ni e-mail), la progression peut être partagée entre iPhone, Android et ordinateur. Elle est stockée dans Cloud Firestore (Firebase). Voir [docs/SYNCHRONISATION.md](docs/SYNCHRONISATION.md) pour le fonctionnement, la sécurité et la mise en place du projet Firebase.

## Application Android (APK)

Le dossier `android/` est un projet [Capacitor](https://capacitorjs.com/) qui embarque l’application dans une application Android fonctionnant hors connexion (V2 : « Prépa Civique 2 », identifiant `app.prepacivique.collab`, Android 8.0 minimum ; elle s’installe à côté de la V1 `app.prepacivique.examen` sans la remplacer).

Prérequis :

- Node.js 24 ou plus récent (exigé par Capacitor 9) ;
- JDK 21 ;
- le SDK Android avec la plateforme 37 et les build-tools 37. Le plus simple est d’installer Android Studio. Sinon, indiquez l’emplacement du SDK dans la variable `ANDROID_HOME` ou dans `android/local.properties` (`sdk.dir=…`).

Construire l’APK de test (signé avec la clé de débogage) :

```bash
npm run apk
```

L’APK est produit dans `android/app/build/outputs/apk/debug/app-debug.apk`. `npm run android:zip` crée ensuite `release/PrepaCivique2-android.zip`, le projet Android autonome (bibliothèque Capacitor et version web incluses), compilable sans Node.js. Sous Windows, lancez `npm run build:android`, puis `gradlew.bat assembleDebug` dans le dossier `android`.

`npm run build:android` compile la version web en mode `android` dans `dist-android/` et la copie dans le projet Android. Ce mode diffère de la version web sur deux points :

- il retire `viewport-fit=cover`, car Android réserve lui-même la place des barres système ;
- il n’enregistre pas de service worker, car tous les fichiers sont déjà dans l’APK.

Ce qui est propre à Android :

- `MainActivity.java` : le bouton « Retour » ramène à la page précédente de l’application au lieu de la fermer ;
- `res/` : icônes, écran de démarrage et couleur des barres système (clair et sombre).

Installer l’APK sur un téléphone :

1. Copiez le fichier sur le téléphone et touchez-le.
2. Autorisez l’installation depuis cette source si le téléphone le demande.
3. Si Google Play Protect affiche un avertissement, choisissez « Installer quand même ».
4. Sur Samsung, si l’installation est bloquée, désactivez le temps de l’installation le « Bloqueur automatique » (Paramètres > Sécurité et confidentialité).

Limite actuelle : le bouton « Exporter ma progression » ne fonctionne pas dans l’APK, car la WebView Android ne gère pas les téléchargements. L’importation d’une sauvegarde fonctionne.

## Organisation du code

```
src/
  data/            base de connaissances (aucune logique d’affichage)
    themes.ts      5 thématiques, sous-thèmes et quotas de l’examen
    chapters/      24 fiches : sections, points, pages, « à retenir » (= flashcards)
    questions/     1 141 QCM ; la bonne réponse est toujours choices[0] (mélangée à l’affichage)
      fiches/      questions tirées des fiches officielles (2.1) et liste des fiches citées (sources.ts)
      csp/         liste officielle CSP (3.1) : questions rédigées et liens vers les questions déjà présentes
      fiches31/    nouvelles questions tirées des fiches (3.1)
      situations32/ nouvelles mises en situation (3.2) et fiches Service-Public.fr citées (sources.ts)
    situations.ts  10 rubriques des mises en situation (3.2) et rubrique de chaque situation
    timeline.ts    périodes et événements de la frise
    geography.ts   régions, villes, fleuves, massifs, outre-mer, chiffres clés
    institutions.ts schémas interactifs
    geo/           fonds de carte précalculés (npm run geo)
    data.test.ts   tests de cohérence (identifiants, pages, couverture de la liste officielle, examens…)
  lib/             logique : examens, répétition espacée, séance du jour, statistiques, stockage
  components/      QCM, flashcards, graphiques, cartes, schémas, illustrations
  pages/           une page par route
  collab/, pages/collab/   mode collaboratif V2, 2.1, 3.0 et 3.3 (voir docs/V2-MAINTENANCE.md, section 8 pour la 3.0, section 11 pour la 3.3)
```

Règle de maintenance : les flashcards sont identifiées par `chapitre#rang` ; ajoutez les nouvelles notions **à la fin** de la liste « à retenir » d’un chapitre pour ne pas décaler le suivi.

## Crédits

- Fond de carte des départements : [@svg-maps/france.departments](https://github.com/VictorCazanave/svg-maps), Victor Cazanave — CC BY 4.0.
- Fond de carte du monde : Natural Earth (domaine public), via world-atlas.
- Contenus : reformulés d’après le Livret du citoyen (édition mai 2026) et la liste officielle des questions de connaissance, ministère de l’Intérieur.
