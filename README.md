# Couleurs En Mosaïque - site & administration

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
# éventuellement : copier .env.example vers .env et adapter les valeurs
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
| `PB_SOCKET_PATH` | facultatif en production : socket Unix de PocketBase (`/home/.../couleursenmosaique-pb/pb.sock`) pour la souscription Realtime serveur sans repasser par Apache |
| `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` | superutilisateur PocketBase ; sert aussi de connexion à `/admin` et à l'édition du site |
| `SESSION_SECRET` | signature HMAC des sessions d'administration |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | envoi des notifications de contact/réservation (optionnel en local) |
| `MAIL_FROM`, `MAIL_TO` | expéditeur et destinataire des notifications |

## Modèle de données PocketBase

Le schéma et les contenus sont versionnés dans `scripts/` :

- `scripts/pb-schema.mjs` - collections, règles et index
- `scripts/pb-seed.mjs` - pages, réglages, médiathèque
- `scripts/content-data.mjs` - contenus et thème par défaut du site

Collections :

- `pages` : `published` (contenu live : JSON structuré en blocs + `seo` optionnel par page), `slug`, `title` — plus de champ brouillon
- `site_data` : réglages `identity`, `theme`, `navigation`, `reservation`, `seo` dans `published` (valeur live) — plus de champ brouillon
- `site_themes` : thèmes visuels enregistrés depuis l'onglet **Thèmes**
- `media` : médiathèque (images existantes + téléversements)
- `contact_messages` : messages du formulaire de contact
- `appointments` : rendez-vous de cours (demandes du site + créés/modifiés dans l'admin)

Toutes les collections sont verrouillées (règles superuser) ; le site passe par le serveur SvelteKit et jamais directement par le navigateur pour les données privées.

### Temps réel et enregistrement en direct (sans brouillon)

- **Aucun brouillon ni publication manuelle** : chaque modification (texte, image, bloc, identité, navigation, thème, réglages, SEO, page) est écrite immédiatement dans la valeur live `published` de PocketBase via `POST /api/edit/live` (envoi limité aux sections réellement modifiées). Les routes `/api/edit/draft` et `/api/edit/publish` ainsi que les champs `draft` de `pages` et `site_data` ont été supprimés (`node scripts/pb-schema.mjs` retire le champ hérité).
- **Enregistrement optimiste et ultra-réactif** : l'éditeur applique les changements localement sans délai, puis les envoie après un throttling de 100 ms (les modifications survenues pendant un envoi déclenchent un second envoi immédiat). La barre d'outils affiche l'état en direct (`Enregistrement en direct…`, `En direct — enregistré`, point vert de connexion temps réel) sans boutons Enregistrer/Publier ; quitter l'édition ou changer de page force l'envoi des modifications en attente.
- **Diffusion à tous les visiteurs en même temps (PocketBase Realtime)** : le serveur SvelteKit maintient une souscription PocketBase Realtime unique (`/api/realtime`, collections `pages`, `site_data`, `site_themes`, `media`, `appointments`), invalide son cache et rediffuse chaque événement aux navigateurs connectés via le flux SSE public `/api/live`. Chaque visiteur met à jour sa page **sans rechargement** : contenus et images, titres/SEO, thème et variables CSS (polices comprises), en-tête/menu/pied de page, réglages Rolly, médiathèque, thèmes enregistrés et rendez-vous dans l'administration. Les visiteurs reçoivent les événements via `EventSource` et rechargent les données manquées après une coupure (`resync`).

## Édition du site (même principe que Mosamaritano)

1. Se connecter sur `/auth/login` avec `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD`.
2. Sur le site public, cliquer sur **« Éditer le site »** (bouton dans le coin inférieur droit, à côté de « Admin - rendez-vous » ; la barre d'outils d'édition suit la position du panneau de réglages).
3. En mode édition :
   - les textes (titre, titres de section, paragraphes, FAQ, listes, navigation, pied de page…) deviennent éditables en cliquant dessus ;
   - les images ont un bouton **« Remplacer l'image »** ouvrant la médiathèque (téléversement possible) ;
   - les boutons permettent d'ajouter/supprimer des paragraphes, questions, éléments, images, sous-sections et blocs entiers, ou de réordonner les blocs ;
   - **« Réglages »** ouvre un popover latéral rétractable (poignée verticale « Paramètres du site », glisser pour ouvrir/fermer, sans flou d'arrière-plan) :
     - **Thèmes** : enregistrer tous les réglages visuels actuels sous un nom, appliquer un thème enregistré ou revenir au thème par défaut, supprimer un thème ;
     - **Identité** : logo, accroche, auteure, adresse, téléphone, e-mail, pied de page ;
     - **Navigation** : libellés, liens, ordre, ajout/suppression de liens et création de la page correspondante ;
     - **Pages** : création d'une nouvelle page, ouverture de n'importe quelle page, et champs SEO propres à la page en cours d'édition (titre SEO, description meta, image de partage, indexation) ;
     - **Thème & mise en page** : largeurs et marges (box sliders enchaînables), en-tête, menu, couleurs, typographie, espacements, boutons (états normal/survol + transition), images, objets et Rolly. Le sous-onglet **En-tête & menu** permet de choisir la disposition (grille, liste verticale, liste horizontale), la répartition/justification, l'alignement, l'alignement du texte et l'espacement de l'en-tête, ainsi que la disposition du menu (liste verticale, liste horizontale, grille avec nombre de colonnes) et sa répartition. Le sous-onglet **Listes & grilles** règle la disposition (liste/grille/bande), le nombre de colonnes, la justification, la répartition et l'alignement des listes à puces, des boutons et des galeries d'images. Le sous-onglet **Espacements** règle l'espace entre les éléments d'un bloc, les marges intérieures/extérieures des paragraphes, des titres et des questions FAQ (box sliders 4 côtés). Le sous-onglet **Objets** permet de régler la position X/Y de chacune des 4 images de fond en plus de l'opacité, l'échelle et les vitesses de parallaxe ;
     - **Animations** : états normal/survol des éléments (menu, titres, paragraphes, liens), dynamiques d'animation (durée, délai, stagger, easing fluide ou stop motion), sous-onglet **Titres** (paramètres complets de l'animation des H1 au chargement/survol), entrée de page complète, introduction du site (bureau et mobile, aperçu live en boucle avec curseur de temps), animation du logo et état du menu de la page active (couleurs propres par lettre conservées), et effet Halo Mosaic sur les images. Toutes les modifications s'affichent en direct lorsque le panneau est ouvert : le logo s'anime au survol et rejoue un aperçu à chaque changement de paramètre, l'effet Halo Mosaic est prévisualisable au survol des images, et l'animation d'entrée de page se rejoue automatiquement (ou via le bouton « Rejouer l'aperçu ») ;
     - **SEO** : balises meta, Open Graph / Twitter, JSON-LD LocalBusiness, vérifications Google/Bing, Google Tag Manager, robots et sitemap ;
     - **Réservation** : textes et capacité maximale par atelier.
   - **Toutes les modifications sont en direct** : elles sont enregistrées automatiquement dans PocketBase et diffusées instantanément à tous les visiteurs connectés (aucun bouton Enregistrer/Publier, aucun brouillon) ; la barre d'outils affiche l'état de l'enregistrement et de la connexion temps réel ;
   - **Quitter** enregistre les dernières modifications en attente puis revient au site public.

Le panneau de réglages (430 px) s'ouvre sur un menu en une colonne : au clic d'une section, le menu glisse vers la gauche et le contenu arrive en glissant depuis la droite. Les sous-menus (Thème & mise en page, Animations) fonctionnent exactement de la même manière (clic → glissement → paramètres, avec bouton retour hiérarchique). La poignée n'a que ses deux coins gauches arrondis. Le scroll au-dessus du panneau ne défile jamais la page (propagation bloquée vers Rolly, `overscroll-behavior: contain`) tout en laissant Rolly actif hors du panneau. Il n'y a pas de bordure entre chaque paramètre mais uniquement entre les groupes ; les noms de groupes (rendus en capitales) sont en bleu tandis que les noms directs des paramètres gardent leur couleur d'origine, les paramètres à deux options sont des switches affichant leur valeur à côté, les sliders n'affichent que leur valeur en petit à droite, et tous les paddings/marges/épaisseurs de bordure utilisent un slider multidimensionnel avec bouton chaîne (1 slider lié ou 4 sliders Haut/Droite/Bas/Gauche). Les boutons de suppression/ajout et les switches sont compacts ; les Dynamiques sont présentées en accordéons (nom puis durée, délai, stagger, easing). Chaque paramètre dispose d'un petit bouton icône **Réinitialiser** (placé entre le slider et sa valeur pour les sliders) qui restaure la valeur du thème enregistré au chargement de l'édition (ou du thème appliqué) et, à défaut, la valeur par défaut ; la valeur numérique d'un slider peut être saisie directement en double-cliquant dessus (Entrée valide, Échap annule).

**Mode édition** : le sous-onglet **Thème & mise en page > Édition** règle l'affichage des contours pointillés des textes/blocs modifiables (`editor_outlines`) : **au survol / à la demande** par défaut, **toujours visibles** ou **jamais**. Les animations du site restent fonctionnelles en mode édition sans modifier le contenu : survol des boutons (couleur aléatoire harmonique), effet Halo Mosaic au survol des images, parallaxe du contenu et animations du logo de la barre mobile ; les textes en cours d'édition restent protégés (pas de découpage en lettres ni de mutation du DOM éditable).

### Palette de couleurs du thème

Toutes les couleurs du site (fond, textes, en-tête, menu, boutons, champs, scrollbar, couleurs des états de survol, couleurs du logo, de l'effet Halo Mosaic et `theme-color`) peuvent pointer vers une couleur de la **palette du thème** (`palette:id`) ou utiliser une couleur HSLA personnalisée. La palette par défaut contient 14 couleurs ; dans **Thème & mise en page › Couleurs**, on peut ajouter, renommer, modifier ou supprimer les couleurs personnalisées. Modifier une couleur de la palette met à jour en direct tous les réglages liés.

### Dynamiques et états de survol

- Les **dynamiques** définissent durée, délai, stagger et courbe (Fluide, Doux, Naturel, Linéaire, Stop motion 6 / 12). Elles sont créées/supprimées dans **Animations › Dynamiques**.
- Chaque type d'élément (**Menu**, **Titres**, **Paragraphes**, **Liens**) possède un état **Normal** et un état **Survol** : couleurs, fond, déplacement X/Y, échelle, rotation, opacité, interlettrage. La dynamique choisie sur l'état Normal pilote la transition vers le survol et le retour ; désactiver l'animation rend la transition instantanée. Le stagger s'applique aux liens du menu.
- Les **boutons** conservent leurs réglages dédiés dans **Thème & mise en page › Boutons** (couleurs normal/survol, bordure, padding, transition) ; leur texte prend la taille des paragraphes. Les arrondis des boutons et des images se règlent dans le sous-onglet dédié **Thème & mise en page › Arrondis** (bureau et mobile).

### Introduction de première arrivée / accueil direct

- **Déclenchement** : l'intro est jouée à la **première visite** du site (aucune entrée `cem_site_intro_seen_v1` dans le `localStorage`), **quelle que soit la page publique visitée**, ainsi qu'à **toute arrivée directe sur la page d'accueil `/`** (chargement complet de l'URL), même pour un visiteur déjà venu. Une navigation interne depuis une autre page vers l'accueil (retour via le logo ou le menu) ne rejoue jamais l'intro, et les pages `/admin` ou `/auth/login` ne l'affichent pas.
- **Cœur identique au rendu du logo (bureau et mobile)** : chaque lettre apparaît avec un cycle de couleurs harmoniques et **les deux amplitudes du logo** — rotation aléatoire (`rotation_amplitude`) et déplacement vertical aléatoire (`vertical_amplitude`) — appliquées au glyphe interne pendant que la lettre englobante gère l'apparition (opacité, échelle, décalage), puis retour au repos des amplitudes avant la sortie. Sans réglage `intro_animation` enregistré (thèmes existants), l'intro reprend automatiquement la dynamique, l'harmonie, la couleur de base, le nombre de couleurs et les deux amplitudes de `logo_animation`.
- **Desktop** : overlay plein écran sur **fond blanc** (couleur réglable), logo du site en très grand, parfaitement centré horizontalement et verticalement, apparition **lettre par lettre** avec le cœur ci-dessus. Ensuite les lettres effectuent un léger **agrandissement d'anticipation** puis se **réduisent et disparaissent** avec un élan élastique cartoon (`back.in`), l'overlay s'efface et **l'animation d'entrée de la page** (header, contenu, objets de fond) démarre seulement à ce moment-là.
- **Mobile** : mêmes lettres colorées apparaissant une à une au centre de l'écran avec le même cœur (couleurs et deux amplitudes, valeurs mobiles paramétrables), puis **la même sortie que sur bureau** : agrandissement cartoonesque, réduction et disparition des lettres, fondu de l'overlay, puis animation d'entrée de la page et du header (plus d'envol spécifique des lettres vers le header).
- **Réglages complets (Animations › Intro)** : le sous-onglet **Intro** expose les paramètres bureau (avec surcharges **Mobile** pour la taille du logo et l'apparition), regroupés en Général, Logo & apparition, Couleurs & mouvements et Sortie (cartoon) : activation, couleur de fond, taille du logo (surcharge mobile 54 px par défaut), délai avant début, durée/décalage/échelle/décalage vertical/courbe d'apparition, durée du cycle couleurs & amplitudes, durée du retour au repos, nombre de couleurs, dynamique, mode harmonique, couleur de base, les deux amplitudes (chacune avec bouton **Mobile**), pause, échelle, durée, décalage entre lettres (agrandissement, du centre vers les extrémités) et courbe de l'agrandissement, délai entre agrandissement et réduction par lettre (0 ms par défaut : chaque lettre est réduite dès la fin de son propre agrandissement, sans attendre les autres), durée/décalage/courbe de réduction et fondu de sortie (commun à bureau et mobile). Le bouton **Rejouer l'intro (une fois)** relance immédiatement l'animation avec les réglages en cours, sous le panneau resté accessible.
- **Aperçu live de l'intro (boucle + curseur de temps)** : le bouton **Afficher l'intro en direct (boucle)** affiche l'animation d'intro par-dessus la page en cours, en boucle, avec un bouton Lecture/Pause, un interrupteur **Lecture en boucle** et un **curseur de temps** gradué en millisecondes (durée totale incluse, délai de départ compris). Déplacer le curseur met l'aperçu en pause sur l'instant choisi ; Lecture reprend depuis cet instant. Toute modification d'un réglage de l'intro reconstruit l'aperçu en direct en conservant le temps courant et l'état lecture/pause. L'aperçu s'arrête au clic sur **Arrêter l'aperçu en direct**, à la fermeture du panneau ou en quittant l'édition. Les surcharges mobiles (`*_mobile`) ne sont enregistrées que lorsqu'elles sont définies ; sinon la valeur bureau est utilisée. Toutes les valeurs sont assainies côté serveur dans `src/lib/server/edit.js` et résolues avec leurs replis dans `src/lib/intro/intro-config.js`.
- **Robustesse** : Rolly est mis en pause et le scroll verrouillé pendant l'intro, le header n'anime pas son logo tant que l'intro n'est pas terminée, et `prefers-reduced-motion: reduce` désactive complètement l'intro. L'intro est implémentée dans `src/lib/components/site/SiteIntro.svelte`, `src/lib/intro/intro-config.js` et `src/lib/intro/site-intro.svelte.js`.

### Animation d'entrée de page

Séquence complète à chaque chargement de page : l'en-tête apparaît lentement élément par élément, puis tous les éléments du contenu se dévoilent séquentiellement (les champs de formulaire apparaissent rapidement un par un, dans l'ordre du DOM), pendant que les objets mosaïques du fond arrivent presque simultanément avec le contenu (léger délai configurable). Le contenu possède ses propres réglages de durée et de décalage entre éléments, comme l'en-tête (onglet **Animations > Entrée de page**, groupes Contenu, Sortie de page, Objets de fond). Un masque anti-flash et la désactivation des transitions CSS pendant l'entrée évitent tout clignotement.

**Préchargement des images** : toutes les images du contenu sont chargées en `eager` (plus de `loading="lazy"`) et annoncées dans le `<head>` par des `<link rel="preload" as="image">` (première image en `fetchpriority="high"`). Au survol ou au focus d'un lien interne, les données puis les images de la page cible sont préchargées ; lors d'un clic, elles sont téléchargées et décodées pendant l'animation de sortie. L'animation d'entrée du contenu (et celle de l'en-tête au premier chargement) attend que les images soient prêtes (avec un délai maximum de sécurité) et le contenu reste masqué pendant cette attente : aucune image n'apparaît en retard ni de flash entre les pages.

**Sortie de page** : lors d'un clic sur un lien interne, les éléments du contenu disparaissent de haut en bas (durée et décalage réglables), la page cible (données et images) est préchargée pendant cette sortie, puis seulement la nouvelle page est affichée et son contenu est animé à l'entrée. L'en-tête et les objets de fond ne sont jamais rejoués lors des navigations internes (SvelteKit conserve le layout ; PageView est remonté à chaque changement de route). L'ensemble est désactivé avec `prefers-reduced-motion: reduce` ou via les options correspondantes.

### Animation du logo et des menus

Le logo et chaque lien du menu sont découpés en lettres (en mode public et panneau de réglages ouvert). Au survol, chaque lettre reçoit immédiatement une couleur aléatoire calculée à partir de la couleur de base et du mode harmonique choisi (la couleur n'est donc plus un simple vert fixe avant l'animation), puis clignote avec plusieurs couleurs harmoniques (2 à 12 par lettre) et tourne aléatoirement autour de son centre avec un déplacement vertical aléatoire. Modes harmoniques disponibles : Analogues, Complémentaires, Complémentaires divisées, Triadiques, Tétradiques, Carrées. La dynamique choisie (durée, délai, stagger entre lettres, easing fluide ou stop motion) s'applique à chaque lettre, pour le logo comme pour les menus. Les menus réutilisent exactement les mêmes réglages que le logo ; seul le lancement automatique ne s'applique qu'au logo (les menus s'animent uniquement au survol).

**Tous les liens du site** (menu, liens du contenu, boutons-liens, pied de page) peuvent être animés comme le logo grâce à l'option **« Animer tous les liens comme le logo »** (Animations > Logo > Liens du site) : au survol, leurs lettres reçoivent les mêmes couleurs harmoniques, rotations et déplacements que le logo. Lorsque cette option est désactivée, chaque lien (y compris les liens du menu) prend au survol une couleur aléatoire calculée selon la même couleur de base et le même mode harmonique que le logo, puis retrouve sa couleur d'origine à la sortie du survol. Le lancement automatique ne s'applique jamais aux liens. Pour les liens (menu et liens du site), les amplitudes de rotation et de déplacement vertical sont divisées par le **diviseur d'amplitude** configurable (2 par défaut, soit la moitié du logo). Les **boutons** (liens-boutons « Réserver », boutons de formulaire) n'ont jamais d'animation de texte : seule leur couleur de fond prend au survol une couleur aléatoire issue de l'harmonie du logo, différente à chaque survol. Les boutons du site portent une icône au trait cohérente (style Iconoir) : calendrier pour les actions de réservation, envoi pour l'envoi de message, flèche/lien externe selon le bouton. Le soulignement des liens (auteure, crédit agence, mentions légales, liens dans les paragraphes) disparaît au survol, et le logo est un lien vers l'accueil. Les liens cliqués n'affichent aucun encadré pointillé (focus souris neutralisé).

**Titres H1** : sur chaque page (chargement initial et chaque changement de page), le H1 est découpé en lettres et animé **exactement comme le logo** (couleurs harmoniques, couleur de base, mode harmonique, nombre de couleurs, dynamique et **les deux amplitudes** rotation + déplacement vertical). Tous les paramètres sont réglables indépendamment dans le sous-onglet dédié **Animations > Titres** (`title_animation` : animation au chargement de chaque page une seule fois, animation au survol, dynamique, nombre de couleurs par lettre, mode harmonique, couleur de base, amplitudes de rotation et de déplacement vertical). Sans réglage enregistré dans `title_animation`, ces valeurs reprennent celles de `logo_animation` (compatibilité avec les thèmes existants). Le curseur de la souris reste la flèche (`default`) sur les titres H1.

**Menu de la page active** : le lien du menu correspondant à la page courante conserve, après son animation de survol, **la couleur propre de chaque lettre** obtenue pendant l'animation (et non une couleur unique), ainsi qu'une position X/Y et une rotation configurables dans **Animations > Logo > Menu de la page active** (`active_color` couleur de base initiale des lettres, `active_x`, `active_y`, `active_rotation`). Lorsqu'un autre menu est survolé, le menu actif est temporairement réinitialisé au rendu par défaut des menus (noir, sans transformation) ; dès qu'aucun menu n'est survolé, il retrouve ses couleurs personnelles par lettre et sa position/rotation actives. Survoler le menu actif rejoue son animation en terminant à nouveau sur ses couleurs propres. Un changement de page réinitialise l'ancien lien actif et le nouveau démarre avec sa couleur active.

### Effet Halo Mosaic sur les images

Au survol d'une image (hors mode édition), un canvas WebGL **HoloMosaic** (inspiré du composant Sveltbits `HoloMosaic`) apparaît en fondu avec le mode de fusion choisi (`overlay`, `screen`, `multiply`, etc. — 16 modes). Tous les paramètres sont réglables dans **Animations › Images** : préréglages (Chrome, Prism, Gold, Opal, Glacier, Shatter), couleurs (liées à la palette), spectre, filtre, taille des tuiles, joints, arrondi, biseau, rotation, dispersion, inclinaison, tourbillon, ondulations, bandes, douceur, intensité, saturation, scintillement, reflet, grain, vitesse, variation, fondu, opacité, durée du fondu, DPR, intro, interactions souris et vague au clic. Le canvas n'est monté qu'au premier survol puis libéré après le fondu.

### SEO et référencement

- Balises `<title>`, description, mots-clés, robots, canonical, Open Graph et Twitter générées côté serveur par page.
- Données structurées **JSON-LD** (`LocalBusiness` / `Organization` + `WebSite`) : nom, adresse, téléphone, e-mail, horaires, fourchette de prix, fondatrice, profils `sameAs`.
- Options d'administration : modèle de titre, titre/description par défaut, URL canonique, image de partage, indexation, vérification Google Search Console et Bing, Google Tag Manager, `theme-color`.
- SEO par page : titre, description, image de partage et indexation (les pages `noindex` sont exclues du sitemap).
- Routes générées automatiquement : `/sitemap.xml` et `/robots.txt` (admin, auth et API exclus de l'indexation).
- La politique CSP autorise Google Tag Manager lorsque celui-ci est configuré.

### Créer une page

- Onglet **Pages** : saisir un titre (le slug est proposé automatiquement), cocher « Ajouter automatiquement un lien dans le menu » puis cliquer sur **« Créer la page et l'ouvrir »**. La page est créée dans PocketBase avec son titre (affiché en H1), ajoutée au menu et ouverte directement en mode édition pour ajouter des blocs.
- Ou flux **Navigation** : ajouter un lien interne (ex. `/nouvelle-page`), puis cliquer sur **« Créer la page »** à côté de ce lien.
- La page créée, son contenu et le lien de menu sont immédiatement visibles et diffusés en direct aux visiteurs connectés (aucune publication manuelle).

### Polices locales

Les polices choisies (Google Fonts, Fontshare, polices système) sont téléchargées dans `data/fonts/` puis servies par `/fonts/[dossier]/[fichier]` et préchargées dans le `<head>` (aucun appel direct du navigateur à Google Fonts/Fontshare en production). Penser à conserver le dossier `data/fonts/` lors du déploiement.

## Rendez-vous de cours et formulaire de contact

- Le formulaire de la page **Contact** propose les objets « Réserver un cours », « Demande d'informations », « Autre ».
- Quand l'objet est « Réserver un cours », des champs date, créneau, cours et nombre de personnes apparaissent ; l'envoi crée un message et un **rendez-vous en attente** dans PocketBase. Le nombre de personnes se choisit dans une **liste déroulante** (1 à 5, « 1 personne », « 2 personnes »…), sur ce formulaire comme sur la page réservation.
- La page **/reservation** (bouton « Réserver » de Cours & Stages) propose un formulaire de réservation dédié.
- **Apparence du formulaire** : le sous-onglet **Thème & mise en page > Formulaire de contact** règle le conteneur (fond, bordure, épaisseur, arrondi, marges extérieures/intérieures), les espacements entre champs (gap), les champs (fond, bordure, épaisseur, arrondi, padding, **margin extérieure** `form_field_margin`, texte saisi), les couleurs des labels, placeholders et textes d'aide, les **marges extérieures/intérieures des labels** (`form_label_margin`, `form_label_padding`), la **typographie** (taille, graisse, interligne, interlettrage des textes saisis ; taille et graisse des placeholders ; taille, graisse et interlettrage des labels), l'affichage ou le masquage des **labels** (`form_show_labels`) et le **focus** (bordure existante conservée sans outline supplémentaire ; couleur unique `form_focus_color` ou couleur aléatoire selon l'harmonie du logo à chaque focus via `form_focus_random`). Par défaut, les textes saisis et les placeholders ont la taille, la graisse et l'interligne des paragraphes. Tous les paramètres d'espacement/bordure, de typographie et de couleur disposent d'une surcharge **Mobile** (`*_mobile`) ; sans surcharge, la valeur bureau est utilisée. Les réglages s'appliquent aux formulaires de contact et de réservation.
- **Listes et dates** : les listes déroulantes et le sélecteur de date affichent la couleur des placeholders tant qu'aucune valeur n'a été choisie/saisie, puis la couleur du texte saisi une fois la sélection effectuée. Le **sélecteur de date est personnalisé** (`DatePicker.svelte`) : champ au format `jj/mm/aaaa`, calendrier mensuel avec navigation, jours hors mois grisés, dates antérieures au minimum désactivées, jour sélectionné et bouton Effacer. Sur bureau, la grille du formulaire de contact s'organise en 2 colonnes (Nom | Prénom, puis E-mail | Téléphone), une rangée Objet pleine largeur (ou, dans l'état « Réserver un cours », 3 colonnes Objet | Type de cours | Nombre de personnes puis 2 colonnes Date | Créneau) et le Message pleine largeur. Le bouton d'envoi adapte son libellé au motif choisi : « Réserver mon cours », « Demander des informations » ou « Envoyer mon message ».
- Capacité contrôlée côté serveur : maximum `reservation.max_participants` (5 par défaut) par date et créneau.
- L'administration `/admin` comporte deux onglets : **Rendez-vous** (tableau de bord, filtres/recherche, création, modification, changement de statut, suppression, notes internes) et **Images** (gestionnaire de médias : recherche par nom/alt/dossier, filtre par dossier, téléversement multiple ou glisser-déposer, aperçu plein écran Spotlight, copie d'URL, modification du nom, du texte alternatif, de la légende et du dossier, suppression). Les images téléversées ici sont immédiatement disponibles dans la médiathèque de l'éditeur du site.
- **Visionneuse d'images (Spotlight.js)** : un clic (ou Entrée/Espace au clavier) sur une image du contenu l'ouvre en grand ; dans une galerie ou un duo, les flèches permettent de parcourir les autres images du même bloc.
- Page **Mentions légales** (`/mentions-legales`, liée depuis le pied de page) : éditeur, responsable de la publication (Cédric Opese — lien vers cedricopese.com), hébergeur, propriété intellectuelle, données personnelles, cookies et crédits (agence Attractives). Les paragraphes de contenu acceptent des liens au format `[libellé](url)`.
- Le pied de page par défaut affiche `© 2026`, le crédit « Réalisation agence [Attractives](https://attractives.fr) » (souligné comme le lien Florence Sagnard) et le lien vers les mentions légales ; ces textes et liens sont modifiables dans l'onglet **Identité**.

## Scroll Rolly, GSAP et parallaxe

- Le scroll du site est géré par **Rolly.js** en mode virtuel (`src/lib/actions/rolly.js`, `src/lib/scroll/rolly-store.js`).
- **Aucun décalage de contenu** : la largeur de la barre de défilement native est mesurée avant l'activation de Rolly puis réservée à droite de la scène virtuelle et des objets de fond. La barre Rolly (carrée, paramétrable, qui s'élargit au survol) reste cliquable au bord de la fenêtre, dans cette même largeur. Seule la poignée est visible : le rail reste transparent en permanence (y compris au survol et pendant le glissement). Au survol, la poignée prend une nouvelle couleur aléatoire issue de l'harmonie du logo, et sa hauteur change avec une transition douce lors des changements de page (elle reflète la longueur de la page).
- **Mobile & tablette** (largeur < 1024 px ou hauteur < 768 px) : l'en-tête, le logo, le bloc identité et le menu sont totalement centrés ; le site passe sur une colonne unique qui ne dépasse jamais la largeur de l'écran (titres, menu et logo plafonnés en `vw`, images/formulaires/blocs à 100 % au maximum, aucun débordement horizontal) ; le texte du pied de page est centré avec des marges latérales.
  - **Page d'accueil = header** : sur mobile, `/` n'affiche **que le contenu du header** (logo, identité, menu) sur toute la hauteur de l'écran : le contenu de la page et le pied de page ne sont pas affichés (ni les objets de fond sur cette page), la page ne défile pas. En mode édition à panneau fermé, le contenu reste visible pour être modifiable ; panneau ouvert = rendu normal. La page « Atelier » et les autres pages de contenu restent accessibles via le menu. Au clic sur un menu, le header et ses éléments se cachent (animation de sortie) puis la page demandée est chargée et ses éléments apparaissent. Sur les autres pages, une barre compacte fixe affiche le petit logo du site à gauche (lien vers l'accueil) et un menu hamburger à droite qui ouvre le header en superposition plein écran (le scroll de la page est mis en pause ; le hamburger ou un clic sur un lien referme le header, et le retour sur `/` rejoue l'entrée du header).
  - **Barre compacte rétractable** : sur les pages de contenu mobiles, la barre (petit logo + hamburger) reste collée au haut du viewport même pendant le défilement (compensation de la translation de la scène Rolly via `--cem-rolly-current`), se masque quand on descend dans la page et réapparaît dès qu'on remonte ou en haut de page ; elle reste toujours visible quand le header en superposition est ouvert et redevient visible à chaque changement de page. Sa **hauteur** est réglable (`mobile_bar_height`, 56 px par défaut) et le padding haut du contenu s'ajuste automatiquement. Son animation **hide/reveal** est paramétrable dans *Thème > En-tête & menu > Animation hide / reveal de la barre mobile* : activation indépendante du **fondu (fade)** et du **glissement (slide)** au masquage et à la réapparition, durées de masquage (700 ms par défaut) et de réapparition (600 ms), délais et courbe d'animation. Quand le menu mobile est ouvert, le petit logo s'efface en fondu ainsi que le fond et la bordure de la barre pour ne laisser que la croix (X) en haut à droite.
  - **Logo animé en continu sur mobile** : option `logo_animation.mobile_continuous` (activée par défaut, *Animations > Logo > Mobile*) : le logo (et celui de la barre compacte) s'anime en boucle sur mobile ; le lancement automatique et le survol restent inchangés sur desktop. Lorsque l'animation continue est désactivée, le mobile dispose de son propre lancement automatique et de ses propres intervalles (`mobile_auto_enabled`, `mobile_auto_mode` régulier/irrégulier, `mobile_auto_interval`, `mobile_auto_interval_min`, `mobile_auto_interval_max`), indépendants des réglages `auto_*` du desktop.
  - **Poignée de scroll mobile** : largeur réglable `scrollbar_width_mobile` (2 px par défaut, 0 = poignée cachée) dans *Thème > Rolly* ; seule la poignée reste visible (rail transparent), avec couleur aléatoire au survol et hauteur animée lors des changements de page.
  - **Mode mobile par paramètre** : un petit bouton **Mobile** à côté des paramètres concernés permet de régler une valeur spécifique au mobile (`<paramètre>_mobile`, 0 ou 0 partout = valeur desktop / automatique) sans toucher au desktop : `--cem-…-mobile` n'est appliqué que dans la media query mobile. Sont couverts : toutes les tailles de police (logo, menu, H1 à H6, paragraphes, texte général, pied de page), les **interlignes** (général et paragraphes), les **graisses** (logo, menu, texte, titres, paragraphes), les **interlettrages** (menu, titres), largeurs et gaps (menu, blocs, contenu, en-tête, identité, galeries), arrondis (liens du menu, images et boutons via le sous-onglet **Arrondis**), colonnes (menu, listes, galeries), durée de transition des boutons, tous les paddings/marges/bordures, opacité/échelle et **vitesse de parallaxe** des objets de fond, ainsi que les réglages Rolly (douceur du scroll, sensibilités souris et tactile).
  - **Objets de fond sur mobile** : les quatre objets décoratifs sont visibles aussi sur mobile (opacité mobile par défaut 0,3) et positionnables spécifiquement pour mobile (bouton Mobile sur Position X/Y, Opacité, Échelle globale et Échelle de chaque objet dans *Thème > Objets*). La **surface de visibilité des objets de fond reste plein écran** sur mobile (`100vw × 100dvh`, sans `transform: scale` sur le conteneur qui réduisait et centrait la zone visible) ; l'échelle globale mobile (`objects_scale_mobile`) et l'échelle individuelle de chaque objet (`object_1_scale_mobile` à `object_4_scale_mobile`) se multiplient pour chaque objet afin qu'ils puissent apparaître sur toutes les parties de l'écran.
  - **Échelle individuelle des objets de fond** : dans *Thème & mise en page > Objets*, chaque objet (rond, croix, lézard, Vierge) dispose de sa propre échelle (`object_1_scale` à `object_4_scale`, 1 = échelle normale, bouton **Mobile** pour `*_mobile`) appliquée à l'objet lui-même en plus de l'échelle globale `objects_scale` (bureau) ou `objects_scale_mobile` (mobile).
  - **Ombre des paragraphes (bureau + mobile)** : dans *Thème & mise en page > Typographie*, le groupe **Paragraphes** propose **Couleur de l’ombre des paragraphes** (`paragraph_shadow_color`, `Auto` = pas d’ombre), **Décalage horizontal** (`paragraph_shadow_x`, 2 px par défaut), **Décalage vertical** (`paragraph_shadow_y`, 2 px par défaut) et **Flou** (`paragraph_shadow_blur`, 4 px par défaut), avec boutons **Mobile** (`paragraph_shadow_color_mobile`, `paragraph_shadow_x_mobile`, `paragraph_shadow_y_mobile`, `paragraph_shadow_blur_mobile`) ; la couleur mobile avec alpha 0 masque l’ombre sur mobile.
  - **Boutons de formulaire** : « Envoyer » et « Réserver mon cours » utilisent la même charte que les liens-boutons (texte à la taille des paragraphes, mêmes couleurs/arrondis/transitions). Tous les textes de boutons du site (liens-boutons « Réserver », boutons de formulaire) ont la même taille que les paragraphes du contenu, sur bureau et sur mobile.
  - **Fermeture du menu mobile en fondu** : à la fermeture du header en superposition, les éléments sortent puis le fond blanc du header s'efface en fondu (opacité GSAP) pour révéler le contenu sans rupture.
  - **Animation du logo à chaque réapparition de la barre mobile** : chaque fois que la barre passe de masquée à visible (remontée, haut de page, changement de page), l'animation du logo est relancée (cycle complet, ou relance du cycle continu si l'animation continue mobile est active).
- **FAQ en accordéon fluide** : les blocs FAQ s'affichent en accordéon (premier élément ouvert par défaut, chevron animé, ouverture/fermeture par transition de hauteur `grid-template-rows` + fondu, `aria-expanded`/`aria-controls`). Chaque question s'ouvre et se referme indépendamment (plusieurs réponses peuvent être ouvertes en même temps) : ouvrir une question ne referme pas celles du dessus et ne déplace jamais la question cliquée. La taille et la graisse des titres de questions restent strictement fixes au survol, au focus et au clic (aucun changement de taille ni clignotement) ; la première question n'a pas de bordure supérieure et l'accordéon dispose d'une marge haute (12 px bureau, 10 px mobile). En mode édition à panneau fermé, les questions/réponses restent éditables en place ; panneau ouvert = rendu accordéon. Les marges/paddings FAQ (bureau et mobile) s'appliquent aux éléments de l'accordéon. Côté Rolly, les variations de hauteur du contenu (FAQ, ajout de contenu en direct, images) mettent à jour la borne de scroll **sans animation ni recalcul de cache de scène** : le scroll ne glisse plus vers un autre endroit et la scène ne clignote pas.
- **Sélecteur de niveau H1 à H6 (Typographie et Espacements)** : dans *Thème > Typographie* comme dans *Thème > Espacements*, un slider **Niveau de titre** (H1, H2, H3, H4, H5, H6) sélectionne le titre à régler et n'affiche que la liste de ses paramètres :
  - **Typographie** : Taille (`h#_font_size`), Graisse (`h#_weight`), Interligne (`h#_line_height`), Interlettrage (`h#_letter_spacing`) et Casse (`h#_transform`), les quatre premiers disposant du bouton **Mobile** (`*_mobile`).
  - **Espacements** : Marges extérieures (`h#_margin`, négatives autorisées) et Marges intérieures (`h#_padding`), chacune réglable pour le bureau et pour mobile.
  - Les réglages communs (police des titres, graisse/interlettrage/casse communs, `heading_margin`/`heading_padding`) restent disponibles dans les groupes **Titres — réglages communs** et servent de repli si un niveau n'est pas défini.
- **Marges négatives** : tous les paramètres de marges (paragraphes, H1 à H6, FAQ, identité de l'atelier, bureau et mobile) acceptent des valeurs négatives (jusqu'à -300 px dans le panneau, -400 px côté serveur).
- **Espacement titres/paragraphes et cohérence typographique** : l'espace entre les éléments d'un bloc passe à 16 px par défaut et les contenus suivant un titre (paragraphes, listes dont le bloc **Horaires et tarifs**) reçoivent un espace supplémentaire (+10 px). Les listes et leurs textes (y compris Horaires et tarifs), les questions/réponses FAQ, les labels et aides des formulaires ainsi que les textes des boutons utilisent la même taille, interligne, graisse et couleur que les paragraphes du contenu (bureau et mobile). Le titre « Horaires et tarifs » est un H2 standard avec exactement les mêmes propriétés que les autres titres de section.
- **Arrondis (bureau + mobile)** : le sous-onglet **Thème & mise en page › Arrondis** regroupe **Arrondi des boutons** (`button_radius`, 0 = coins carrés, 8 px par défaut, repli sur l'ancien réglage `radius`) et **Arrondi des images** (`image_radius`, 0 = arrondi automatique responsive), chacun avec son bouton **Mobile** (`button_radius_mobile`, `image_radius_mobile`) appliqué aux liens-boutons, boutons de formulaire, images du contenu et effet Halo Mosaic.
- **Rolly et panneau de réglages** : le scroll Rolly reste actif lorsque le panneau est ouvert (la page défile normalement quand la souris est hors du panneau) ; au-dessus du panneau, la molette et le tactile ne font défiler que le panneau (propagation bloquée vers Rolly), sans déplacer la page.
- **Panneau ouvert = rendu normal** : les guides pointillés, boutons de remplacement d'image, ajouts/suppressions de blocs et textes contenteditables sont masqués ; les survols, le logo et l'effet Halo Mosaic se comportent comme sur le site public.
- **Boutons d'administration** : les boutons « Éditer le site » et « Admin - rendez-vous » sont placés dans le coin inférieur droit. La barre d'outils d'édition et ces boutons suivent la position réelle du panneau de réglages (fermé, ouvert ou en cours de glissement) grâce à la variable `--cem-panel-offset`.
- Les quatre objets de mosaïque en fond (`BackgroundObjects.svelte`) sont animés avec **GSAP** en fonction de la position de scroll Rolly ; chacun a une vitesse de parallaxe propre, strictement sur l'axe vertical (translation Y uniquement). Leur orientation décorative est portée par un élément enfant distinct afin que la rotation CSS ne transforme jamais la translation verticale en déplacement diagonal.
- **Décalage des éléments du contenu (parallaxe Rolly)** : dans **Thème & mise en page > Rolly**, un réglage par famille d'éléments (Titres, Paragraphes, Images, Galeries, Listes, Boutons) module la vitesse verticale de chaque élément en fonction de la position de scroll Rolly (0 = normal, positif = plus lent, négatif = plus rapide). La translation utilise la propriété CSS `translate`, distincte de `transform`, pour ne pas perturber les états de survol ni l'animation d'entrée.
- L'en-tête propose aussi des réglages dédiés au bloc **Identité de l'atelier (sous le logo)** : alignement, espace entre les lignes, marges extérieures et intérieures.
- GSAP gère l'animation d'entrée complète (en-tête, contenu, objets de fond), l'animation de sortie de page, les révélations et l'animation des lettres du logo et des liens.
- `prefers-reduced-motion` est respecté (scroll natif, animations désactivées).
- Le rendu reprend les CSS historiques du site (`src/lib/styles/legacy.css`) pour conserver l'apparence d'origine, complétées par les composants Tailwind pour l'admin et l'éditeur.

## Scripts utiles

```bash
npm run dev          # serveur de développement (port 5200)
npm run build        # build production (adapter-node -> build/)
npm run preview      # prévisualisation du build
npm run check        # vérification Svelte
npm run pb:schema    # schéma PocketBase
npm run pb:seed      # contenus initiaux
```

## Déploiement (notes pour o2switch)

Le dossier `deploy/` contient des exemples de fichiers `.htaccess` pour une application Node Passenger + PocketBase monté sur `/pb`, sur le modèle de Mosamaritano :

- application site : `build/`, `server.cjs`, `.env`, `node_modules`, `package.json`, `data/fonts/` ;
- PocketBase isolé sur `/pb` avec accès superuser restreint au serveur ;
- redémarrage Passenger via `touch tmp/restart.txt`.

Le proxy PocketBase pour Passenger est fourni dans `pb-proxy/` (`app.js` + `package.json`) : PocketBase est chargé via Bun FFI dans le processus Passenger, l'admin `/_/` n'est pas exposée et l'authentification superuser exige l'en-tête `x-cem-pb-key` correspondant à `PB_PROXY_KEY` (fichier `proxy.key` côté proxy). En production, renseigner `PB_URL=https://couleursenmosaique.fr/pb` et `PB_PROXY_KEY` dans l'application site, puis `node scripts/pb-schema.mjs` et `node scripts/pb-seed.mjs` avec ces mêmes variables. Le thème enregistré « Thème 1 » est conservé dans la collection `site_themes` et appliqué dans `site_data.theme`.

Le déploiement est effectué sur o2switch (`/home/hrgp5158/couleursenmosaique-app`, `/home/hrgp5158/couleursenmosaique-pb`, docroot `/home/hrgp5158/couleursenmosaique.fr`).
