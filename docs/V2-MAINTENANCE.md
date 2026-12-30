# Prépa Civique 2 – Collaborative Edition : architecture, déploiement et maintenance

## 1. Vue d’ensemble

La V2 est une **évolution du code de la V1**, et non une nouvelle application : toutes les pages, données et fonctions de la V1 sont conservées à l’identique. Elle y ajoute un mode collaboratif temps réel pour deux joueurs.

| | V1 | V2 |
|---|---|---|
| Dépôt | `MenadS/prepa-civique` (branche `source` = code, `main` = site) | `MenadS/prepa-civique-v2` (mêmes conventions) |
| Site | https://menads.github.io/prepa-civique/ | https://menads.github.io/prepa-civique-v2/ |
| APK | `app.prepacivique.examen` 1.1 | `app.prepacivique.collab` 2.0 |
| Stockage local | `examen-civique:v1`, `examen-civique:sync` | clés préfixées `prepa-civique-v2:` |
| Cache hors connexion | `examen-civique-*` | `prepa-civique-collab-*` |

Les deux sites partagent le domaine `menads.github.io`. Ils restent indépendants grâce aux préfixes ci-dessus : la V2 ne lit la progression de la V1 que si le joueur le demande (« Reprendre ma progression » dans Profil), et chaque service worker ne gère que son propre dossier et ses propres caches.

**Technologies** : React 18, TypeScript, Vite 5, React Router (HashRouter) ; Firebase (Authentication + Cloud Firestore, SDK JavaScript 13) ; Capacitor 9 pour Android ; Vitest pour les tests.

**Coût** : offre gratuite Firebase **Spark**, sans carte bancaire. Deux joueurs restent très loin des quotas gratuits (50 000 lectures et 20 000 écritures par jour pour Firestore).

## 2. Organisation du code

```
src/
  data/            contenus pédagogiques (V1, inchangés) : chapitres, questions, frise, cartes…
  lib/             logique V1 : store.ts (progression), srs.ts (répétition espacée), sync.ts (synchro par code)
                   + theme.ts (V2 : 8 thèmes, un par joueur)
  pages/           pages V1 (inchangées dans leur fonctionnement)
  pages/collab/    pages V2 : Ensemble (accueil Duo), NewSession, SessionPage (salle d’attente, jeu,
                   résultats, discussion), Games (jeux solo), Scoreboard, Profile, Login
  collab/          cœur V2 :
    players.ts       la liste des joueurs (OA, JSK)
    firebase.ts      initialisation Firebase (cache local persistant, émulateurs en test)
    auth.ts          connexion / déconnexion / mot de passe
    presence.ts      « en ligne / hors ligne », activité, horloge du serveur
    sessions.ts      invitations, salles d’attente, questions, réponses, fin de partie
    content.ts       génération des questions des jeux à partir des données V1
    kinds.ts         les 8 types de parties et leurs réglages par défaut
    scoring.ts       calcul des résultats, classement, séries, badges, messages
    results.ts       historique (avec cache local)
    progressSync.ts  progression personnelle (fiches, flashcards…) liée au compte
    notify.ts        son, vibration, notification système
    InviteCenter.tsx bandeau d’invitation visible sur toutes les pages
    ui.tsx           emblèmes OA/JSK (dessins originaux), chrono, lecteur de question…
    v3content.ts     (3.0) composition des séances, examens à deux et jeux coopératifs (pur, testé)
    v3.ts            (3.0) création des séances, données déposées en salle d’attente, résumé partagé
    duoStats.ts      (3.0) progression du duo (parties à deux lues une fois, gardées sur l’appareil)
  pages/collab/    (3.0) Reviser (espace « Réviser ensemble »), NewV3 (création), V3Session (écrans
                   des séances), V3Fields (réglages), DuoProgress + progressView (progression par thème)
firestore.rules    règles de sécurité (V1 + V2) : c’est le « serveur » de l’application
tests/rules.test.ts  tests des règles (émulateur Firestore)
tests/e2e/         tests de bout en bout à deux joueurs (Playwright + émulateurs)
android/           projet Android (Capacitor)
scripts/           création du ZIP Android autonome
```

## 3. Le serveur : Firebase

### 3.1 Pourquoi Firebase
- Synchronisation **temps réel** (écouteurs Firestore) : invitations, présence, réponses et scores apparaissent en une fraction de seconde chez l’autre joueur.
- **Fonctionne hors connexion** : les écritures sont mises en file et envoyées au retour du réseau ; les données déjà lues restent disponibles.
- Authentification intégrée, règles de sécurité exécutées **sur le serveur**, et gratuit à cette échelle.
- Déjà utilisé par la synchronisation de la V1 : un seul projet à gérer.

### 3.2 Configuration
- Projet : `prepa-civique-2942a`. Configuration web (publique par nature) : `src/lib/syncConfig.ts`.
- Authentication : fournisseur **Adresse e-mail/Mot de passe** activé ; comptes `oa@joueurs.invalid` et `jsk@joueurs.invalid` (voir `docs/V2-GUIDE.md` §2).
- Firestore : règles = fichier `firestore.rules` (console → Firestore Database → Règles → coller → Publier). Aucun index composite n’est nécessaire.

### 3.3 Modèle de données

| Chemin | Contenu | Qui peut écrire |
|---|---|---|
| `players/{id}` | nom, thème, présence (`lastSeen` = heure du serveur), activité en cours | le joueur lui-même |
| `players/{id}/private/progress` | progression personnelle (fiches, flashcards, QCM) | le joueur lui-même, seul à la lire |
| `sessions/{sid}` | une partie : type, mode, hôte, joueurs, réglages, questions, état (`invited`, `lobby`, `running`, `finished`, `declined`, `cancelled`), question en cours | les deux joueurs de la partie, selon des transitions précises |
| `sessions/{sid}/answers/{joueur}_{n}` | une réponse : choix, juste ou non, heure du serveur | le joueur, une seule fois par question |
| `sessions/{sid}/runs/{joueur}` | début et fin de partie d’un joueur (challenges) | le joueur |
| `sessions/{sid}/messages/{m}` | discussion | les deux joueurs |
| `progressions/{empreinte}` | synchronisation par code de la V1 | inchangé |

Les identifiants de partie commencent par un horodatage inversé : l’ordre naturel des documents est donc « du plus récent au plus ancien », sans index.

### 3.4 Ce que les règles garantissent
- Seuls les comptes de la liste peuvent lire ou écrire quoi que ce soit de la V2 ; chacun n’écrit que **son** profil, **ses** réponses, **sa** progression.
- Une partie n’est visible que par ses deux joueurs.
- Une réponse ne peut être écrite **qu’une fois**, avec l’heure du serveur, seulement pendant la partie et dans le temps imparti (plus une petite marge réseau) ; elle n’est plus modifiable ensuite.
- Le champ « juste / faux » d’une réponse est **vérifié par le serveur** contre la bonne réponse enregistrée dans la partie : un joueur ne peut pas se déclarer juste.
- Les scores ne sont **jamais stockés** : ils sont recalculés à partir des réponses par chaque appareil (`scoring.ts`), qui obtient donc le même résultat. Il n’y a pas de score à falsifier.
- Les changements d’état d’une partie (accepter, démarrer, passer à la question suivante, terminer) ne sont permis qu’au bon moment (par exemple : démarrer seulement si les deux joueurs sont prêts ; passer à la question suivante seulement si les deux ont répondu ou si le temps est écoulé).

### 3.5 Limites connues (offre gratuite)
- **Les questions et leurs réponses sont dans l’application** (elles servent aussi aux révisions hors connexion). Une personne capable de lire le code JavaScript pourrait donc retrouver une bonne réponse pendant un match. Le supprimer demanderait des Cloud Functions, donc l’offre payante Blaze. Pour un usage entre amis, ce risque est acceptable.
- **Pas de notification quand l’application est complètement fermée** : il faudrait Firebase Cloud Messaging déclenché par une Cloud Function (offre Blaze). Les invitations s’affichent dès l’ouverture, et en notification si l’application est en arrière-plan avec les notifications autorisées.
- En challenge différé, il n’y a pas de limite de temps stricte par question, seulement la durée totale et l’expiration de la partie (7 jours).
- L’historique affiché porte sur les 150 dernières parties.

## 4. Développer

```bash
npm install
```

```bash
npm run dev
```

L’application est alors servie sur http://localhost:5173 et utilise le vrai projet Firebase.

Pour travailler **sans toucher aux vraies données**, utiliser les émulateurs Firebase (Java 21 minimum, 25 pour firebase-tools 16) :

```bash
npm run emulators
```

```bash
VITE_FIREBASE_EMULATOR=127.0.0.1 npm run dev
```

## 5. Tester

| Commande | Ce qui est vérifié |
|---|---|
| `npm test` | données pédagogiques, sources des questions 2.1 (lien officiel valide, aucun doublon, au moins 200 questions sourcées), synchronisation V1, génération des questions des jeux, calcul des scores et badges ; (3.0) composition des examens (28 + 12, sans doublon, examens officiels, erreurs des deux joueurs, points faibles), séances par thème, progression par thème (71 tests) |
| `npm run test:rules` | règles de sécurité Firestore sur l’émulateur (19 scénarios : accès, invitations, réponses, délais, triche) ; (3.0) `tests/rules-v3.test.ts` : les séances 3.0 passent avec les règles publiées, **sans les modifier** (12 scénarios) |
| `tests/e2e/v3.cjs` | (3.0) à deux : révision avec lecture de la fiche (coupure réseau, réseau lent), réponse commune, un seul écran (jamais une invitation), progression identique sur les deux appareils, examen sur les erreurs des deux joueurs, examen en réponse commune, objectif commun, chaîne, rattrapage, aucun débordement de la page sur iPhone |
| `tests/e2e/v3-webkit.cjs` | (3.0) les mêmes séances avec OA dans **WebKit** (moteur de Safari) contre Chrome Android ralenti ou un second WebKit |
| `npm run test:e2e` | avec `npm run emulators` lancé à côté : deux navigateurs (iPhone et Android simulés) jouent réellement ensemble — Quiz Battle, challenge immédiat avec coupure réseau, challenge différé, préparation collective, « Qui répond le plus vite ? », défi du jour, puis non-régression de toutes les pages V1 (clair, sombre, 8 thèmes, ordinateur, petit écran). Nécessite Playwright et Chromium. |
| `tests/e2e/duo.cjs` | (2.1) une partie à deux en conditions difficiles : `node duo.cjs <dist> <captures> "iPhone 13" "Pixel 7" <latence ms> <décalage d’horloge ms> <coupure 0/1> <envoi lent ms>` |
| `tests/e2e/games21.cjs` | (2.1) les cinq nouveaux jeux joués à deux (inclus dans `npm run test:e2e`) |
| `tests/e2e/duo-webkit.cjs` | (2.1) OA joue dans **WebKit**, le moteur de Safari, avec l’identité d’un iPhone, contre Chrome Android ou un second WebKit. Inclus dans `npm run test:e2e` si `WebKitWebDriver` et `xvfb-run` sont installés (`apt install webkit2gtk-driver xvfb`). |
| `npx tsc --noEmit -p .` | typage TypeScript |

Les tests à deux comptent comme normales les demandes « question suivante » refusées parce que l’autre appareil a déjà avancé la partie (course attendue). Tout autre refus du serveur fait échouer le test.

Mode de connexion temps réel (`src/collab/firebase.ts`, fonction `transport`) : long polling forcé sur iPhone, iPad et Safari, détection automatique ailleurs. Avec l’émulateur, `?lp=auto`, `?lp=non` ou `?lp=force` dans l’adresse permettent de comparer les modes (voir `docs/V2.1-DIAGNOSTIC.md`, cause 12).

## 6. Publier une mise à jour

### 6.1 Site web (GitHub Pages)
1. `npm run build` : produit `dist/`.
2. Publier le contenu de `dist/` sur la branche `main` du dépôt `MenadS/prepa-civique-v2` (GitHub Pages : Settings → Pages → « Deploy from a branch » → `main` / racine).
3. Augmenter le numéro `CACHE` de `public/sw.js` (par exemple `prepa-civique-collab-2`) quand l’enveloppe du site change : les applications installées se mettent à jour à l’ouverture suivante.

Le code source va sur la branche `source` du même dépôt.

### 6.2 Application Android
1. Dans `android/app/build.gradle`, augmenter `versionCode` (entier) et `versionName`.
2. `npm run apk` (JDK 21 et SDK Android 37 ; `ANDROID_HOME` ou `android/local.properties`) : APK dans `android/app/build/outputs/apk/debug/app-debug.apk`.
3. `npm run android:zip` : `release/PrepaCivique2-android.zip`, projet Android autonome compilable sans Node.js.

L’APK est signé avec la clé de débogage de la machine qui le construit. Pour qu’une nouvelle version s’installe **par-dessus** l’ancienne (sans perdre les données locales), il faut la même clé : conserver le fichier `~/.android/debug.keystore` utilisé, ou passer à une clé de publication (`signingConfigs` dans `build.gradle`). Sinon, désinstaller puis réinstaller : la progression liée au compte est conservée sur le serveur.

### 6.3 Règles Firestore
Après toute modification de `firestore.rules` : `npm run test:rules`, puis coller le fichier dans la console (Firestore → Règles → Publier). Ne jamais retirer le bloc `progressions` : la V1 en dépend.

## 7. Faire évoluer

### Ajouter un joueur
1. `src/collab/players.ts` : ajouter une entrée (`id` en minuscules, nom court, équipe, thème, couleurs de l’emblème).
2. `firestore.rules` : ajouter `'<id>@joueurs.invalid'` dans `playerEmails()`, tester, publier.
3. Console Firebase : créer le compte `<id>@joueurs.invalid`.
4. Si besoin, un thème dans `src/lib/theme.ts` et `src/styles.css` (bloc `[data-theme='…']`).

Les parties restent des duels : à la création d’un challenge, on choisit l’adversaire parmi les autres joueurs. Le tableau des scores calcule les statistiques de chacun ; son en-tête « OA contre JSK » est à adapter en classement au-delà de deux joueurs.

### Ajouter un type de jeu
1. `src/collab/content.ts` : un générateur de questions (`itemsFor`).
2. `src/collab/kinds.ts` : une entrée dans `KINDS` (nom, icône, réglages par défaut, mode `step`, `race` ou `async`).
3. Si le jeu a une règle de points particulière : `src/collab/scoring.ts` (+ test dans `scoring.test.ts`).

### Ajouter un thème graphique
`src/lib/theme.ts` (liste `UI_THEMES`) et un bloc `:root[data-theme='…']` dans `src/styles.css` (couleurs principales, surfaces, encres). Vérifier le contraste du texte (4,5:1 minimum).

### Contenus pédagogiques
Ils sont partagés avec la V1 (`src/data/`). Toute question ajoutée doit garder sa référence de page du Livret ; les tests `src/data/data.test.ts` vérifient la cohérence.

Questions de la version 2.1 (`src/data/questions/fiches/`) : une ligne par question, `[id, sous-thème, chapitre, question, [bonne réponse, 3 autres], explication, page]`. `page` est le dernier segment de l’adresse de la fiche sur formation-civique.interieur.gouv.fr. `sources.ts` associe chaque page à son titre et à son adresse complète ; la date de consultation est dans `build.ts` (`FICHE_CONSULTED`). Les identifiants `g…` sont des mises en situation (thèmes « principes et valeurs » et « droits et devoirs » seulement, comme à l’examen). Ces questions ne sont pas utilisées dans les examens blancs fixes, qui restent identiques d’une version à l’autre ; elles entrent dans les examens aléatoires, l’entraînement, la révision du jour, les fiches de cours et les jeux.

## 8. Version 3.0 « Réviser ensemble »

### 8.1 Principe : aucune modification de Firebase
La 3.0 fonctionne avec **les règles publiées de la 2.1, sans les changer** (empreinte SHA-256 de `firestore.rules` : `cd465c58…ebc4`), les mêmes comptes et la même structure de données. Chaque séance 3.0 est enregistrée comme un type de partie que les règles acceptent déjà, avec le vrai type dans `config.game` (même méthode que les jeux 2.1) :

| Séance 3.0 | Enregistrée comme | Mode | Réponses |
|---|---|---|---|
| Révision, rattrapage (deux téléphones) | `collective` | `step` | chacun (`solo`) ou commune (`together`) |
| Objectif commun | `collective` | `step` | chacun |
| Chaîne de révision | `collective` | `step` | commune, donnée par le joueur dont c’est le tour (`by`) |
| Examen en direct | `challenge` | `race` (45 min contrôlées par le serveur) | chacun |
| Examen en différé | `challenge` | `async` | chacun |
| Examen en réponse commune | `collective` | `step` | commune |
| Tout « sur un seul écran » | `collective` | `async`, statut laissé à `invited`, `config.screen = true` | commune, partie (`runs/`) du seul compte connecté |

Nouveaux champs de `config` (libres pour les règles) : `game`, `deliver`, `screen`, `chapters`, `qtypes`, `order`, `fiche`, `exam`, `examId`, `who`, `refs`, `target`, `round`, `pref`.

- **Lecture de la fiche** : élément `{ t: 'fiche', ref: <chapitre>, ans: 0 }` ; « J’ai lu » = réponse 0. Exclu du score (`scoring.ts`). Impose un temps par question nul (sinon la règle de délai refuserait la lecture).
- **Données de chacun pour composer la séance** : `config.pref.<joueur> = { n, seen, err }` (questions vues et erreurs en bits, base 64 : un bit par question, 172 caractères pour 1 020 questions ; les règles acceptent jusqu’à 500 000). L’hôte dépose les siennes à la création, l’invité dans la salle d’attente (modification de `config` autorisée en salle d’attente). Les questions sont composées **au départ**, de façon déterministe (graine = identifiant de la séance). Différé et un seul écran : composées à la création, avec l’historique à deux pour l’autre joueur.
- **Jamais 0 question** : sans erreur connue ou avec un périmètre vide, `v3Items` complète au hasard (la règle de départ exige au moins une question).
- **Un seul écran** : jamais une invitation (filtré dans `InviteCenter.tsx` et `Ensemble.tsx`). Expire après max(3 h, durée + 30 min) ; l’un ou l’autre la clôt ensuite. Le bilan est visible dès que la partie du compte connecté est finie.
- **Progression du duo** (`duoStats.ts`) : réponses des parties terminées lues **une seule fois**, puis gardées sur l’appareil (`prepa-civique-v3:duo:<joueur>`). Offre gratuite : quelques dizaines de lectures par partie, une fois.
- **Progression solo de l’autre joueur** : privée selon les règles (`players/<id>/private`). Au début d’une séance à deux téléphones, chaque appareil envoie un message de séance `§P3{…}` (pourcentages par thème et chapitre, < 500 caractères), masqué dans la discussion. Désactivable : Profil → « Progression partagée ».
- **Progression personnelle** : les réponses des séances 3.0 sont ajoutées une seule fois à la progression du joueur (`prepa-civique-v3:recorded:<joueur>`).

### 8.2 Correctifs d’affichage inclus
- Grille des séances en direct (`.lobby-grid`) : `minmax(0, 1fr)` ; avant, une ligne longue pouvait élargir la page au-delà de l’écran de l’iPhone (la page glissait de côté). Profite aussi à la Préparation collective.
- Formulaires (`fieldset.config-form`) : `min-width: 0` ; un long nom de chapitre faisait déborder la page de 11 px sur un iPhone de 390 px.

### 8.3 Ajouter un mode 3.0
1. `src/collab/content.ts` : ajouter l’identifiant à `V3Kind`.
2. `src/collab/kinds.ts` : entrée dans `KINDS` (réglages par défaut).
3. `src/collab/v3content.ts` : composition dans `itemsOf`, enregistrement dans `storedOf` (seulement des types et modes déjà acceptés par les règles).
4. `src/pages/collab/V3Session.tsx` : écran de jeu dans `V3Body`, titre du bilan dans `V3Results`.
5. Tests : `src/collab/v3.test.ts`, `tests/rules-v3.test.ts`, `tests/e2e/v3.cjs`.

## 9. Version 3.1 : liste CSP, nouvelles fiches, séries de 10 à 60

### 9.1 Toujours sans modification de Firebase
Empreinte de `firestore.rules` inchangée (`cd465c58…ebc4`). Les nouveautés sont des contenus et des écrans ; le choix « Liste CSP » des jeux est une valeur de plus du champ libre `config.difficulty`.

### 9.2 Règle d’or : ajouter les questions à la fin
Les progressions partagées du Duo (`config.pref`) désignent les questions par leur **position** dans `QUESTIONS`. Toute nouvelle question s’ajoute donc **à la fin** de la liste dans `src/data/questions/index.ts`, jamais au milieu, et aucune question n’est retirée ni déplacée. Le test « ordre conservé » de `src/data/data.test.ts` vérifie que les 711 questions de la 3.0 gardent leur place. Grâce à cette règle, `prefsOf` lit aussi la donnée d’un appareil resté sur une version plus ancienne (banque plus courte).

Un appareil resté en 3.0 ne connaît pas les questions de la 3.1 et peut bloquer s’il en reçoit dans une partie : prévenir les joueurs de mettre à jour les deux téléphones (fermer puis rouvrir). Depuis la 3.1, une question inconnue affiche « Question d’une version plus récente » au lieu de bloquer (`viewOf`, `content.ts`).

### 9.3 Liste officielle CSP (`src/data/questions/csp/`)
- `links.ts` : `CSP_LIST`, les 191 intitulés officiels (numéro, thème, texte), et `CSP_LINKS`, les numéros qui reprennent une question déjà présente (numéro → identifiant). Ces questions reçoivent le champ `cspNo` (le plus petit numéro) et affichent « Aussi liste CSP n° … ».
- `pvr.ts` … `vsf.ts` : les autres numéros, une ligne par question : `[numéro, sous-thème, chapitre, question, [bonne réponse, 3 autres], explication, source]`. `source` est soit une liste de pages du Livret (`[49, 51]`), soit le dernier segment de l’adresse d’une fiche « Formation civique » présente dans `fiches/sources.ts`. Identifiant produit : `<thème>-c<numéro>`, `source: 'csp'`.
- `build.ts` : adresse de la page officielle (`CSP_URL`) et date de consultation (`CSP_CONSULTED`).
- Le ministère ne publie pas les réponses : l’application le dit sous chaque question CSP (`CspNote`, `Quiz.tsx`).
- Les tests vérifient que chaque numéro de 1 à 191 est couvert une fois et une seule, avec le bon thème et le bon intitulé.

### 9.4 Nouvelles questions tirées des fiches (`src/data/questions/fiches31/`)
Même format que les fiches 2.1 (§7, « Contenus pédagogiques ») ; identifiants `f101` et suivants (`g1xx` pour les mises en situation, thèmes pvr et dd seulement). `fiches/sources.ts` donne pour chaque fiche son titre, son adresse et, pour les fiches ajoutées en 3.1, sa date de consultation (`consulted`). Pour citer une nouvelle fiche, ajouter son entrée à `sources.ts` ; une fiche absente fait échouer `buildFiches` et les tests.

Ni les questions CSP ni les questions tirées des fiches n’entrent dans les 6 examens blancs fixes (empreinte vérifiée par les tests) : ils restent identiques d’une version à l’autre.

### 9.5 Écarts entre sources relevés (non utilisés dans les nouvelles questions)
- Numéro contre le harcèlement : 3018 dans le Livret, « 30 20 » dans une fiche.
- Superficie de la France : 675 000 km² (Livret), 667 000 km² (fiche « La France dans le monde »).
- Renouvellement d’un titre de séjour : délai indiqué de façon différente selon les fiches.
- Nombre de communes : la question existante (34 875) est gardée.

## 10. Version 3.2 : mises en situation

### 10.1 Toujours sans modification de Firebase
Empreinte de `firestore.rules` inchangée (`cd465c58…ebc4`), règles publiées non modifiées. La 3.2 n’ajoute que des contenus et des écrans locaux.

### 10.2 Les données
- `src/data/questions/situations32/pvr.ts` (laïcité, valeurs) et `dd.ts` (les 8 autres rubriques) : une ligne par situation, `[id, rubrique, chapitre, question, [bonne réponse, 3 autres], explication, règle à retenir, source]`. Identifiant produit : `<thème>-ms<n>`, sous-thème et type `situation`.
- `source` est l’un des trois cas suivants :
  - des pages du Livret (`[73]`) → `source: 'situation'` ;
  - un numéro de fiche Service-Public.fr (`'F18509'`), qui doit figurer dans `situations32/sources.ts` (titre, adresse, date de consultation `SP_CONSULTED`) → `source: 'situation'` avec `ref` ;
  - le dernier segment d’une fiche « Formation civique » présente dans `fiches/sources.ts` → `source: 'fiche'`.

  Une source inconnue fait échouer `buildSituations` et les tests.
- Champs ajoutés à `Question` (facultatifs) : `rubrique` et `rule` (règle à retenir, affichée par `RuleNote`, `components/ui.tsx`).
- `src/data/situations.ts` : les 10 rubriques (`RUBRICS`), la rubrique des 84 situations des versions précédentes (`EARLIER`) et `rubricOf(q)`. Une nouvelle situation sans rubrique fait échouer le test « chaque mise en situation a une rubrique ».
- Les nouvelles questions sont ajoutées **à la fin** de `QUESTIONS` (§9.2). Un test fige l’ordre des 1 020 questions de la 3.1.
- Les 6 examens blancs fixes excluent les situations classées par rubrique (`!q.rubrique`, `lib/exam.ts`) : leur empreinte (`f13dcbd3c487f1bf`) ne change pas.

### 10.3 Les écrans
- `/situations` (`pages/Situations.tsx`) : choix des rubriques (`?r=ecole,justice`), du filtre (`?mode=nouvelles|erreurs`), du nombre (`?n=10`, 12 par défaut) et démarrage (`?go=1`). Le quiz réutilise `QuizRunner`.
- Accueil : encadré `.situations-home` et tuile ; page Réviser : tuile ; menu « Réviser » : entrée.
- `SourceLink` affiche le nom du site d’après l’adresse (`siteOf`) : « Service-Public.fr » ou « formation-civique.interieur.gouv.fr ».

### 10.4 Tests
- `src/data/data.test.ts` : rubriques, au moins 100 nouvelles situations avec règle et source, les trois exemples demandés, adresses Service-Public.fr, aucun doublon, examens fixes inchangés.
- `tests/e2e/situations.cjs` (lancé par `run.sh`) : accueil, choix de rubriques, série de 10 avec compteur, règle et bilan, « Mes erreurs », source Service-Public.fr, dans Chromium (Pixel 7, iPhone 13) et dans WebKit (moteur de Safari, identité iPhone).

### 10.5 Vérifié avant d’écrire
Points de droit vérifiés sur la source citée avant d’écrire la question, par exemple :
- payer une amende vaut reconnaissance de l’infraction ;
- l’inscription automatique sur les listes électorales à 18 ans suppose le recensement ;
- un mandataire ne détient qu’une procuration établie en France ;
- les justificatifs qu’un propriétaire peut demander sont limités à une liste ;
- il est interdit de brûler ses déchets verts ;
- la tentative de contravention n’est jamais punissable.

Les règles qui dépendent de conditions (préavis de 3 mois ou 1 mois, logement vide hors zone tendue, salarié majeur non apprenti…) sont précisées dans le scénario.

## 11. Version 3.3 : mises en situation dans le mode collaboratif

### 11.1 Toujours sans modification de Firebase
Empreinte de `firestore.rules` inchangée (`cd465c58…ebc4`). Les règles publiées acceptent déjà tout ce qu’utilise la 3.3 :
- `config` d’une partie est une table libre : seuls `sec`, `total` et `answerMode` y sont vérifiés. Le nouveau champ facultatif `config.rubriques` (liste de rubriques) y est enregistré, à la création comme dans la salle d’attente.
- Le résumé partagé reste un message de séance de 500 caractères au plus. Un test vérifie le pire cas (465 caractères environ avec les rubriques).
- La banque de questions ne change pas (1 141 questions, mêmes empreintes) : un téléphone resté en 3.2 affiche bien toutes les questions.

### 11.2 Le modèle
- `Config.rubriques?: RubricId[]` (`collab/kinds.ts`). Vide ou absent = toutes les rubriques.
- Jeux à deux (`collab/content.ts`) : nouvelle difficulté `'situations'`. `questionPool(themes, 'situations', { rubriques })` ne garde que les situations des rubriques choisies, sans tenir compte des thèmes, y compris pour Vrai ou Faux et Qui répond le plus vite (qui excluent sinon les situations). `itemsFor` transmet `cfg.rubriques`. Le tournoi l’utilise pour sa première manche.
- Réviser ensemble (`collab/v3content.ts`) : `isSituationScope(cfg)` (type `situation` ou difficulté `situations`). Avec des rubriques, `scopeQuestions` ne garde que leurs situations (thèmes et chapitres ignorés). Sans rubrique, le comportement de la 3.0 est inchangé. `scopeLabel` affiche « Mises en situation · Travail, Justice ».
- Affichage : `situationLabel(q)` donne « Mise en situation · <rubrique> » (`viewOf`).
- Résumé partagé (`collab/v3.ts`, `mySummary`) : champ facultatif `r` (vues, total, réussite par rubrique, dans l’ordre de `RUBRICS`). `decodeSummary` l’ignore s’il est absent ou mal formé (résumé d’une 3.2).
- Progression : `idsAcc` (`lib/stats.ts`), `idsCell` (`collab/duoStats.ts`) et `rubricLines` (`pages/collab/progressView.ts`).

### 11.3 Les écrans
- `/ensemble/situations` (`pages/collab/DuoSituations.tsx`) : rubriques (`?r=travail,justice`) et huit liens qui préréglent la partie avec `sit=<rubriques>` (ou `sit=all`).
- `NewV3` lit `sit` : type `situation` (révision : 12 questions ; examen : examen de révision, 12 questions, 15 minutes) ou difficulté `situations` (objectif commun, chaîne). `NewSession` lit `sit` : difficulté `situations` (sauf jeux à contenu fixe).
- `RubricPicker` (`pages/collab/RubricPicker.tsx`) : le choix des rubriques, dans `ConfigForm` et `V3Fields`. Choisir les situations vide les thèmes et chapitres, et décoche la lecture de la fiche.
- Liens ajoutés : accueil (encadré « Mises en situation »), page `/situations` (`#sit-duo`), mode collaboratif, Réviser ensemble, Progression (section `#h-prog-sit`).

### 11.4 Compatibilité entre versions
Les questions d’une séance « Réviser ensemble » en direct et d’une Préparation collective sont composées au départ, par le téléphone qui lance la partie. Un téléphone resté en 3.2 ignore `rubriques` et pourrait tirer des situations de toutes les rubriques. Les autres jeux sont tirés à l’envoi de l’invitation, donc par le téléphone qui invite. D’où la consigne : mettre les deux téléphones en 3.3.

### 11.5 Tests
- `src/collab/situations33.test.ts` (17 tests) : tirages par rubrique dans tous les jeux, mêmes questions sur les deux appareils, séances, examen, objectif et chaîne par rubrique, « nos erreurs d’abord » limité aux rubriques, libellés, résumé partagé (taille, lecture d’un résumé ancien), lignes de progression.
- `tests/e2e/duosit.cjs` (Chromium, OA sur iPhone 13 et JSK sur Pixel 7) : de la page Mises en situation au mode Duo ; séance de 12 situations « Travail » à deux ; progression par rubrique ; Quiz Battle « Justice » ; préréglages de l’examen et de l’objectif commun.
- `tests/e2e/duosit-webkit.cjs` : la même séance et le Quiz Battle avec OA dans WebKit (moteur de Safari), contre Chromium ou contre un second WebKit.

Tous ces tests sont lancés par `run.sh`.
