# Couleurs En Mosaïque — site & administration

Nouvelle version du site **Couleurs En Mosaïque** (atelier de mosaïque sur Lille par Florence Sagnard), développée avec la même philosophie que le site Mosamaritano : SvelteKit + Tailwind + PocketBase, contenus éditables en place et administration légère.

- Stack : **SvelteKit 2 / Svelte 5**, **Tailwind CSS 4**, **PocketBase 0.35**, **GSAP**, **Rolly.js**
- Site public : `/`, `/atelier`, `/cours-stages`, `/contact`, `/reservation`, `/florence-sagnard`
- Administration : `/admin` (gestion des rendez-vous de cours uniquement)
- Édition du site : bouton **« Éditer le site »** lorsque vous êtes connecté à l'administration

## Sauvegarde de l'ancien site

La sauvegarde complète de la version précédente (site PHP headless + thème WordPress + `.git` + configuration) se trouve dans ce dossier :

`sauvegarde_couleursenmosaique.fr_2026-12-18.zip`

Elle contient l'état exact du site avant la refonte (commit `f5a61de` / release `v1.0.1`).

## Démarrage local

Prérequis : Node.js 22+ et le binaire PocketBase 0.35 (présent dans `.pb/pocketbase.exe` sous Windows).

```powershell
npm install
# Éventuellement : copier .env.example vers .env et adapter les valeurs
.pb\pocketbase.exe serve --http=127.0.0.1:8090 --dir=./.pb/pb_data_local
npm run dev
```

Le site est disponible sur **http://localhost:5200**. Le proxy Vite redirige `/pb` vers PocketBase (`127.0.0.1:8090`).

Créer le superutilisateur PocketBase et initialiser les données :

```powershell
.pb\pocketbase.exe superuser upsert admin@couleursenmosaique.local "LocalDev!2026" --dir=./.pb/pb_data_local
node scripts/pb-schema.mjs
node scripts/pb-seed.mjs
```

Variables `.env` (voir `.env.example`) :

| Variable | Rôle |
| --- | --- |
| `PB_URL` | URL interne PocketBase (`http://127.0.0.1:8090` en local) |
| `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` | superutilisateur PocketBase ; sert aussi de connexion à `/admin` et à l'édition du site |
| `SESSION_SECRET` | signature HMAC des sessions d'administration |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | envoi des notifications de contact/réservation (optionnel en local) |
| `MAIL_FROM`, `MAIL_TO` | expéditeur et destinataire des notifications |

## Modèle de données PocketBase

Le schéma et les contenus sont versionnés dans `scripts/` :

- `scripts/pb-schema.mjs` — collections, règles et index
- `scripts/pb-seed.mjs` — pages, réglages, médiathèque
- `scripts/content-data.mjs` — contenus par défaut du site (atelier, cours & stages, contact, réservation, Florence Sagnard)

Collections :

- `pages` : `published` / `draft` (JSON structuré en blocs), `slug`, `title`
- `site_data` : réglages `identity`, `theme`, `navigation`, `reservation` avec `published` / `draft`
- `media` : médiathèque (images existantes + téléversements)
- `contact_messages` : messages du formulaire de contact
- `appointments` : rendez-vous de cours (demandes du site + créés/modifiés dans l'admin)

Toutes les collections sont verrouillées (règles superuser) ; le site passe par le serveur SvelteKit et jamais directement par le navigateur pour les données privées.

## Édition du site (même principe que Mosamaritano)

1. Se connecter sur `/auth/login` avec `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD`.
2. Sur le site public, cliquer sur **« Éditer le site »** (bouton en bas à gauche).
3. En mode édition :
   - les textes (titre, titres de section, paragraphes, FAQ, listes, navigation, pied de page…) deviennent éditables en cliquant dessus ;
   - les images ont un bouton **« Remplacer l'image »** ouvrant la médiathèque (téléversement possible) ;
   - les boutons permettent d'ajouter/supprimer des paragraphes, questions, éléments, images, sous-sections et blocs entiers, ou de réordonner les blocs ;
   - **« Réglages »** ouvre un popover latéral rétractable (poignée verticale « Paramètres du site » en haut à gauche, glisser vers la droite pour refermer, sans flou d’arrière-plan) :
     - **Thèmes** (premier onglet) : enregistrer tous les réglages visuels actuels sous un nom, appliquer un thème enregistré ou revenir au thème par défaut, supprimer un thème ;
     - **Identité** : logo, accroche, auteure, adresse, téléphone, e-mail, pied de page ;
     - **Navigation** : libellés, liens, ordre, ajout/suppression de liens et création de la page correspondante ;
     - **Pages** : création d’une nouvelle page (titre + slug, ajout automatique au menu) et ouverture de n’importe quelle page pour l’éditer ;
     - **Thème & mise en page** : tous les paramètres numériques et les listes de moins de 7 choix sont des sliders fins sans bordure (largeurs du site et de l’en-tête, marges, menu, typographie, boutons, images, objets, Rolly…), séparés par des lignes claires ; les couleurs s’éditent via un popover HSLA (H, S, L, A) au clic sur la pastille, avec un petit champ hexadécimal ; les boutons ont leurs états normal et survol + transition ; les polices se choisissent parmi Google Fonts, Fontshare et les polices système (téléchargement et application en local au clic, préchargement dans le head) ; la poignée de scroll a des coins droits, s’élargit au survol avec une transition douce, largeur/couleur paramétrables ;
     - **Réservation** : textes et capacité maximale par atelier.
   - **Polices locales** : les polices choisies sont téléchargées dans `data/fonts/` puis servies par `/fonts/[dossier]/[fichier]` (aucun appel direct du navigateur à Google Fonts/Fontshare en production). Penser à conserver le dossier `data/fonts/` lors du déploiement ou à laisser le serveur les télécharger au premier chargement.
   - **« Enregistrer »** sauvegarde un brouillon dans PocketBase (les visiteurs ne le voient pas) ;
   - **« Publier »** copie le brouillon dans la version publiée ;
   - **« Quitter »** revient à la version publiée.

Les brouillons sont conservés par page et par clé de réglage ; le site public lit toujours la version publiée.

### Créer une page

- Onglet **Pages** : saisir un titre (le slug est proposé automatiquement), cocher « Ajouter automatiquement un lien dans le menu » puis cliquer sur **« Créer la page et l’ouvrir »**. La page est créée dans PocketBase avec son titre (affiché en H1), ajoutée au menu et ouverte directement en mode édition pour ajouter des blocs.
- Ou flux **Navigation** : ajouter un lien interne (ex. `/nouvelle-page`), puis cliquer sur **« Créer la page »** à côté de ce lien. La page est créée avec le libellé du lien comme titre et s’ouvre en édition.
- N’oubliez pas de cliquer sur **« Publier »** pour rendre la page et le lien de menu visibles publiquement.

## Rendez-vous de cours et formulaire de contact

- Le formulaire de la page **Contact** propose les objets « Réserver un cours », « Demande d'informations », « Autre ».
- Quand l'objet est **« Réserver un cours »**, des champs date, créneau, cours et nombre de personnes apparaissent ; l'envoi crée un message et un **rendez-vous en attente** dans PocketBase.
- La page **/reservation** (bouton « Réserver » de Cours & Stages) propose un formulaire de réservation dédié.
- Capacité contrôlée côté serveur : maximum `reservation.max_participants` (5 par défaut) par date et créneau.
- L'administration `/admin` est volontairement limitée au **gestionnaire de rendez-vous** : tableau de bord, filtres/recherche, création, modification, changement de statut (en attente, confirmé, terminé, annulé), suppression, notes internes. Les rendez-vous sont aussi consultables dans PocketBase.

## Scroll Rolly, GSAP et parallaxe

- Le scroll du site est géré par **Rolly.js** en mode virtuel (`src/lib/actions/rolly.js`, `src/lib/scroll/rolly-store.js`).
- Les quatre objets de mosaïque en fond (`BackgroundObjects.svelte`) sont animés avec **GSAP** en fonction de la position de scroll Rolly : chaque objet a une vitesse de parallaxe propre (éditable dans Réglages → Thème & parallaxe), ce qui crée le décalage entre le contenu et les objets.
- GSAP sert également aux animations d'entrée de l'en-tête et aux révélations au scroll (`src/lib/scroll/motion.js`).
- `prefers-reduced-motion` est respecté (retour au scroll natif).
- Le rendu reprend les CSS historiques du site (portés dans `src/legacy.css`) pour conserver trait pour trait l'apparence d'origine, tout en ajoutant les composants Tailwind pour l'admin et l'éditeur.

## Scripts utiles

```bash
npm run dev          # serveur de développement (port 5200)
npm run build        # build production (adapter-node → build/)
npm run preview      # prévisualisation du build
npm run check        # vérification Svelte
npm run pb:schema    # schéma PocketBase
npm run pb:seed      # contenus initiaux
```

## Déploiement (notes pour o2switch)

Le dossier `deploy/` contient des exemples de fichiers `.htaccess` pour une application Node Passenger + PocketBase monté sur `/pb`, sur le modèle de Mosamaritano :

- application site : `build/`, `server.cjs`, `.env`, `node_modules`, `package.json` ;
- PocketBase isolé sur `/pb` avec accès superuser restreint au serveur ;
- redémarrage Passenger via `touch tmp/restart.txt`.

Le déploiement en production n'est pas encore effectué : l'ancien site reste en ligne tant que la nouvelle version n'est pas validée.
