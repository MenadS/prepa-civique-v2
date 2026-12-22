# Prépa Civique 2 – Collaborative Edition : guide d’installation et d’utilisation

La version 2 reprend **toute** la première application (fiches, QCM, flashcards, examens blancs, frise, cartes, schémas, révision du jour, progression) et ajoute un **mode collaboratif** pour réviser et jouer à deux : OA – Joueur 1 et JSK – Joueur 2.

| | Adresse | Application Android |
|---|---|---|
| Version 1 (inchangée) | https://menads.github.io/prepa-civique/ | « Prépa Civique » (`app.prepacivique.examen`) |
| Version 2 – Collaborative Edition | https://menads.github.io/prepa-civique-v2/ | « Prépa Civique 2 » (`app.prepacivique.collab`) |

Les deux versions sont indépendantes : chacune garde sa propre progression et peut être installée à côté de l’autre.

> **Version 3.0** (même adresse) : l’espace « Réviser ensemble » (cours par thème, séances à deux ou sur un seul écran, examens blancs à deux, jeux coopératifs, progression par thème) est décrit dans [V3-GUIDE.md](V3-GUIDE.md). Tout ce qui suit reste valable.

---

## 1. Installer la V2

Le même lien fonctionne partout. Il suffit d’un navigateur à jour et d’une connexion Internet pour le mode collaboratif (le reste de l’application fonctionne aussi hors connexion).

**iPhone / iPad (Safari)**
1. Ouvrir le lien dans **Safari**.
2. Toucher le bouton **Partager** (carré avec une flèche), puis **Sur l’écran d’accueil**, puis **Ajouter**.
3. Ouvrir ensuite l’application depuis l’icône « Prépa Civique 2 » : elle s’affiche en plein écran, comme une application.

> Sur iPhone, Chrome et Firefox utilisent le même moteur que Safari : l’application y fonctionne aussi, mais l’ajout à l’écran d’accueil se fait plus simplement depuis Safari.

**Android – depuis le navigateur**
1. Ouvrir le lien dans **Chrome** (ou Samsung Internet).
2. Menu **⋮** → **Ajouter à l’écran d’accueil** (ou **Installer l’application**).

**Android – avec l’APK**
1. Copier `PrepaCivique2-v2.0.apk` sur le téléphone et l’ouvrir.
2. Autoriser « Installer des applications inconnues » pour l’application qui l’ouvre (Mes fichiers, Chrome…), puis **Installer**.

**Ordinateur Windows / Mac**
Ouvrir le lien dans Chrome ou Edge. Pour l’installer : icône **Installer** à droite de la barre d’adresse (facultatif).

---

## 2. Créer les deux comptes (une seule fois)

Les comptes se créent dans la console du projet Firebase « prepa-civique-2942a », celui déjà utilisé par la synchronisation de la V1. L’offre gratuite (Spark) suffit : aucune carte bancaire n’est demandée.

### 2.1 Activer la connexion par mot de passe
1. Ouvrir https://console.firebase.google.com et choisir le projet **prepa-civique-2942a**.
2. Menu de gauche : **Créer** (Build) → **Authentication** → **Commencer** (Get started).
3. Onglet **Mode de connexion** (Sign-in method) → **Adresse e-mail/Mot de passe** → activer le premier interrupteur → **Enregistrer**.

### 2.2 Créer les comptes OA et JSK
Onglet **Utilisateurs** (Users) → **Ajouter un utilisateur** (Add user), deux fois :

| Joueur | Adresse à saisir (exactement) | Mot de passe |
|---|---|---|
| OA – Joueur 1 | `oa@joueurs.invalid` | au choix, 6 caractères minimum |
| JSK – Joueur 2 | `jsk@joueurs.invalid` | au choix, 6 caractères minimum |

Ces adresses ne sont pas de vraies boîtes e-mail (le domaine `.invalid` est réservé et n’envoie rien) : elles servent seulement d’identifiants. Aucun e-mail personnel n’est demandé.

### 2.3 Publier les règles de sécurité
1. Menu de gauche : **Firestore Database** → onglet **Règles** (Rules).
2. Remplacer tout le texte par le contenu du fichier `firestore.rules` du dépôt V2, puis **Publier**.

Ce fichier contient aussi, inchangée, la règle de la synchronisation par code de la V1 : la V1 continue donc de fonctionner.

### 2.4 Se connecter
Sur chaque appareil : onglet **Duo** (ou menu **Mode collaboratif**) → choisir **OA – Joueur 1** ou **JSK – Joueur 2** → mot de passe → **Se connecter**.
La connexion est mémorisée sur l’appareil. Un même joueur peut se connecter sur plusieurs appareils (Android, iPhone, ordinateur).

Pour changer son mot de passe : **Profil et thème** → **Mon compte**.

---

## 3. Profil et thème

**Profil et thème** (icône du joueur en haut à droite) permet de choisir son thème graphique :

- Classiques : Bleu clair, Bleu foncé, Bleu royal, Rose, Rouge, Blanc et bleu ciel.
- Sportifs : **OA – Olympique Akbou** (blanc et bleu ciel) et **JSK – Jeunesse Sportive de Kabylie** (jaune et vert).
- Automatique : clair ou sombre selon le réglage du téléphone.

Le thème est propre à chaque joueur : OA peut être en « OA » pendant que JSK est en « JSK » ou en « Rose ». Il suit le joueur sur ses autres appareils. Par défaut, OA reçoit le thème OA et JSK le thème JSK.

Les emblèmes OA et JSK de l’application sont des dessins originaux inspirés des couleurs des clubs, et non leurs logos officiels.

La même page permet aussi :
- d’activer les **notifications** d’invitation ;
- de **reprendre la progression** de la V1 ou du mode invité de cet appareil dans son compte (fusion, sans rien perdre).

---

## 4. L’écran « Mode collaboratif » (onglet Duo)

On y trouve :
- le **duel OA contre JSK** avec le score des victoires et le statut de l’autre joueur : **en ligne** (point vert, avec ce qu’il fait : « Révise les flashcards »…) ou **hors ligne** (« vu il y a 5 min ») ;
- les **invitations reçues**, à accepter ou refuser ;
- les **parties en cours** (pour les reprendre) ;
- les tuiles pour lancer un **Challenge**, un **Quiz Battle**, une **Préparation collective** ou un **jeu** ;
- le **Défi du jour**.

Quand l’autre joueur envoie une invitation, un bandeau apparaît **sur toutes les pages**, avec un son et une vibration (Android). Si l’application est en arrière-plan et que les notifications sont activées, une notification système s’affiche (ordinateur, Android ; sur iPhone uniquement si l’application a été ajoutée à l’écran d’accueil).

---

## 5. Les challenges

### 5.1 Préparer et envoyer un challenge
**Challenge** → choisir :
1. le **type** : **immédiat** (les deux joueurs en même temps) ou **différé** (chacun quand il veut, par exemple le soir) ;
2. les **thèmes** (une ou plusieurs des cinq thématiques de l’examen, ou toutes) ;
3. le **nombre de questions** ;
4. la **durée** totale disponible ;
5. la **difficulté** : Facile (liste officielle), Moyen (officielles et Livret), Difficile (avec mises en situation, temps réduit), Mixte ;
6. le **bonus de rapidité** et l’affichage du **score en direct** (challenge immédiat).

**Envoyer** : l’autre joueur reçoit l’invitation.

### 5.2 Challenge immédiat
1. L’autre joueur **accepte** : les deux arrivent dans la **salle d’attente**, où les réglages restent modifiables.
2. Chacun touche **Je suis prêt** ; la partie démarre en même temps chez les deux, avec un compte à rebours commun.
3. Les deux joueurs ont **exactement les mêmes questions**, dans le même ordre. Chacun avance à son rythme.
4. Pendant la partie, on voit en direct : la **progression** de l’autre (« 4/10 »), son **statut** (en train de répondre, terminé, hors connexion), le **temps restant** et, si l’option est active, le **score provisoire**. Les bonnes réponses ne sont **jamais** montrées à l’autre avant la fin.

### 5.3 Challenge différé
1. Celui qui envoie le challenge peut **jouer tout de suite**, sans attendre la réponse.
2. L’autre joueur le fait **plus tard**, quand il veut (dans les 7 jours).
3. Chacun voit seulement « en attente de l’autre joueur » : scores et corrections restent cachés jusqu’à ce que les deux aient fini.

### 5.4 Résultats
À la fin, les deux appareils affichent le même tableau :
bonnes réponses, mauvaises réponses, sans réponse, pourcentage de réussite, temps utilisé, bonus, **score total**, le vainqueur et un message (« OA prend l’avantage ! », « JSK revient dans le match ! », « Belle remontée ! », « Match nul ! »…).
La **correction** détaillée (bonne réponse, réponse de chacun, explication et page du Livret) s’affiche ensuite, avec **Rejouer** pour une revanche.

### 5.5 Calcul des points
- **100 points** par bonne réponse.
- Quiz Battle, Vrai ou Faux, Devine le terme, Associer : **+50** au premier qui donne la bonne réponse (si le bonus est actif).
- Qui répond le plus vite ? : **+100** au premier qui donne la bonne réponse.
- Challenge avec bonus de rapidité : jusqu’à **+20 par bonne réponse**, d’autant plus que le temps utilisé est court.
- Associer : 25 points par paire correcte.
- Le plus grand total gagne ; à égalité, match nul. Une question sans réponse compte 0.

---

## 6. Jouer en direct

Ces jeux se jouent **question par question, en même temps** : chaque question s’affiche chez les deux joueurs, avec le même temps. Quand les deux ont répondu (ou que le temps est écoulé), la correction s’affiche quelques secondes, avec qui a répondu et qui a été le plus rapide, puis la question suivante arrive.

| Jeu | Principe |
|---|---|
| ⚔️ **Quiz Battle** | Questions à 4 propositions, temps limité, bonus au plus rapide. **Rejouer** relance une partie. |
| ✔️ **Vrai ou Faux** | Une question et une réponse proposée : vrai ou faux ? |
| 🔎 **Devine le terme** | Une définition tirée du Livret : retrouver le terme parmi quatre. |
| 🔗 **Associer** | Relier 4 dates à leurs événements, ou 4 termes à leurs définitions. |
| ⚡ **Qui répond le plus vite ?** | Le premier qui répond juste gagne +100. |
| 🏆 **Tournoi** *(2.1)* | 12 questions en 3 manches de styles différents : QCM, « avant ou après », frise, carte, devine le terme. |
| 💀 **Mort subite** *(2.1)* | 3 vies chacun (1, 3 ou 5 au choix) : une erreur ou une absence de réponse coûte une vie. Le dernier en vie gagne. |
| 📜 **Frise express** *(2.1)* | Remettre 4 événements historiques dans l’ordre. Points partiels si l’ordre est presque juste. |
| ⏳ **Avant ou après** *(2.1)* | Deux événements : lequel s’est produit en premier ? Rapide, 10 s par question. |
| 🗺️ **Carte de France** *(2.1)* | Une région, un chef-lieu, une ville ou un territoire d’outre-mer surligné sur la carte : le reconnaître. |

Les jeux Vrai ou Faux, Devine le terme, Associer et Chrono existent aussi **en solo** (menu **Jeux**), avec un record personnel.

> Tous les contenus viennent du Livret du citoyen, de la liste officielle des questions et, depuis la version 2.1, des fiches officielles du site formation-civique.interieur.gouv.fr (211 questions supplémentaires). Chaque correction renvoie à la page du Livret ou, pour les nouvelles questions, au lien de la fiche officielle avec sa date de consultation.

**Pendant une partie (2.1)** : votre propre résultat (bonne ou mauvaise réponse) s’affiche dès que vous répondez, et votre score se met à jour aussitôt. La réponse de l’autre joueur reste cachée jusqu’à la correction. Le chrono démarre 1,5 s après l’arrivée de la question, au même instant sur les deux téléphones. Le résultat final est vérifié auprès du serveur avant d’être affiché.

---

## 7. Préparation collective

Pour réviser ensemble, sans esprit de compétition :
1. **Préparation collective** → inviter l’autre joueur.
2. Dans la salle d’attente, les deux choisissent ensemble les **thèmes**, le **nombre de questions**, une **durée** éventuelle et le mode de réponse :
   - **Chacun répond** de son côté, puis on compare ;
   - **Réponse commune** : un joueur **propose** une réponse (l’autre la voit en direct), puis l’un des deux **valide** pour l’équipe.
3. Après validation : **correction**, **explication** et page du Livret.
4. La zone **Discussion** permet d’échanger des messages pour comparer les raisonnements.
5. **Question suivante** quand vous êtes prêts ; **Terminer la séance maintenant** à tout moment.

---

## 8. Défi du jour

Chaque jour, le **même défi** pour les deux joueurs : 5 termes à deviner, 5 questions, 1 association, 1 mise en situation. Chacun le fait quand il veut ; les résultats sont comparés quand les deux ont fini. Un nouveau défi arrive chaque jour.

---

## 9. Tableau des scores et badges

**Tableau des scores** : victoires de chacun, matchs nuls, nombre de challenges, taux de réussite, meilleure performance, série de victoires en cours et record, historique des parties (avec accès à chaque correction).

| Badge | Condition |
|---|---|
| 🎬 Premier match | terminer un premier challenge |
| 🥇 Première victoire | gagner un match |
| 🔥 Série de 3 | trois victoires d’affilée |
| 💯 Sans faute | 100 % de bonnes réponses sur au moins 5 questions |
| ⚡ Éclair | 10 bonnes réponses données en premier |
| 📅 Assidu | 5 défis du jour terminés |
| 🤝 Duo soudé | 3 préparations collectives |
| 🏛️ Centurion | 100 bonnes réponses en duo |
| 🏆 Champion | 10 victoires |

---

## 10. Coupures de réseau

- Une **réponse donnée hors connexion est gardée** sur l’appareil et envoyée dès le retour du réseau. Un bandeau « Hors connexion » le signale.
- L’autre joueur voit son partenaire « hors connexion » ; la partie continue pour lui.
- En direct, si un joueur ne revient pas, la question passe à la suivante à la fin du temps : sa réponse compte « sans réponse ».
- En fermant puis rouvrant l’application, on retrouve la partie dans **Parties en cours**.
- Les résultats et l’historique sont enregistrés sur le serveur : ils ne dépendent pas d’un téléphone.

---

## 11. Questions fréquentes

**Mise à jour (version 2.1)** : le lien ne change pas. Sur iPhone, **fermez complètement l’application** (balayer vers le haut dans le sélecteur d’applications) puis rouvrez-la, une ou deux fois. Sur Android, fermez l’onglet ou l’application puis rouvrez. La version installée s’affiche en haut de l’écran d’accueil et de l’onglet Duo : « Version 2.1 – Collaborative Edition ».
**Sur iPhone, les scores ou la correction arrivaient en retard (version 2.0)** : corrigé en 2.1. Le moteur de Safari, utilisé par tous les navigateurs de l’iPhone, recevait les mises à jour en temps réel avec plusieurs secondes de retard ; l’application utilise désormais un autre mode de connexion sur iPhone et Safari (détails dans `docs/V2.1-DIAGNOSTIC.md`).

**« Firebase Authentication n’est pas encore activé »** : faire l’étape 2.1.
**« Ce compte n’existe pas encore »** : faire l’étape 2.2 avec l’adresse exacte.
**« Mot de passe incorrect »** : si le joueur connaît encore son mot de passe sur un autre appareil, il peut le changer dans **Profil et thème**. S’il l’a oublié : console Firebase → Authentication → Utilisateurs → supprimer l’utilisateur, puis le recréer avec **la même adresse** et un nouveau mot de passe. L’historique, les scores et la progression sont conservés, car ils sont rattachés à l’identifiant OA ou JSK et non au compte. (Le bouton « Réinitialiser le mot de passe » de la console envoie un e-mail, ce qui est impossible avec ces adresses.)
**L’autre joueur ne reçoit pas l’invitation** : il doit être connecté et avoir l’application ouverte (ou en arrière-plan avec les notifications activées). L’invitation reste de toute façon affichée dans **Mode collaboratif** quand il ouvre l’application.
**Pas de notification quand l’application est fermée** : c’est une limite de l’offre gratuite (voir `docs/V2-MAINTENANCE.md`).
