# Démonstration privée — https://cem.attractives.fr

Instance de démonstration isolée de Couleurs En Mosaïque :

- site : `https://cem.attractives.fr` (application SvelteKit)
- PocketBase dédié : `https://cem.attractives.fr/pb` (base séparée `pb_data/`)
- accès privé : toute page redirige vers `/demo-access` sans session ; en-tête
  `X-Robots-Tag: noindex, nofollow, noarchive` + `robots.txt` en `Disallow: /`
- login de démo : `demo@attractives.fr` / `demoPro` (fonctionne sur `/demo-access`, `/auth/login` et l'administration)
- adresse e-mail de remplacement affichée/configurée : `cem.demo@attractives.fr`
  (aucun envoi réel : `SMTP_HOST` vide)
- assistant IA : OpenCode Go, `https://opencode.ai/inference/go/openai/v1`, modèle `deepseek-v4.1-flash`,
  clé dans `OPENAI_API_KEY`

> PocketBase impose au moins 8 caractères pour son compte superuser. Le mot de passe
> superuser interne est donc `demoPro2026` (`PB_ADMIN_PASSWORD_PB`), tandis que le mot
> de passe de connexion au site reste exactement `demoPro` (`PB_ADMIN_PASSWORD`).
> Les scripts serveur et `scripts/pb-*.mjs` utilisent `PB_ADMIN_PASSWORD_PB` en priorité.

## Contenu initial (après reset)

`scripts/pb-demo-reset.mjs` vide toutes les collections, réinstalle les pages/réglages/médias
par défaut (avec l'e-mail `cem.demo@attractives.fr`), configure l'IA, puis ajoute un jeu de
données factices (`scripts/pb-demo-fake.mjs`) :

- 8 membres fictifs (`@exemple.test`), 15 rendez-vous (historique terminé/annulé, confirmés,
  en attente de paiement, en attente, à replanifier, bon cadeau, refus IA en attente) ;
- 7 demandes de contact/réservation ;
- 4 réalisations d'élèves avec images ;
- 6 produits de boutique et 2 commandes payées ;
- le thème actif du site de production (`scripts/demo-theme.json`, 191 réglages) et le thème
  enregistré « Thème 1 » (`scripts/demo-themes-saved.json`), réappliqués à chaque reset.

Les dates sont recalculées à chaque reset par rapport à la date du jour (Europe/Paris).

## Paiement Stripe (compte TEST du site d'origine)

- `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET` de démo sont dans le `.env` de `cem-attractives-app`
  (clé `sk_test_…` du compte test d'origine).
- Un webhook dédié pointe sur `https://cem.attractives.fr/api/payment/webhook`
  (événements `checkout.session.completed` et `checkout.session.async_payment_succeeded`),
  et cette route reste accessible sans session malgré la porte privée.
- `scripts/demo-payment.json` reprend les réglages `site_data.payment` de production
  (prix 34,00 €, identifiants produits Stripe test) et est réappliqué à chaque reset.

## Boutique — réglages d'apparence

Un onglet **Thème & mise en page › Boutique & panier** permet de régler :
- page Boutique : titre, prix et image des produits (sans vue carte) ;
- fiche produit : titre, prix et image simple (sans carte) ;
- panier : titre, prix, image, séparateurs par bordure (style page paiement, sans cartes) ;
- menu **« Mon panier »** (icône + compteur, toujours visible) : texte, couleurs, fond, arrondi,
  marges (séparation avec le menu principal), padding, icône et badge.
Toutes les tailles/graisses/etc. disposent d'une surcharge mobile.

## Réinitialisation journalière

Ligne cron installée sur le serveur o2switch (tous les jours à 04h15) :

```cron
15 4 * * * cd /home/hrgp5158/cem-attractives-app && DEMO_RESET_CONFIRM=YES /opt/alt/alt-nodejs22/root/usr/bin/node scripts/pb-demo-reset.mjs >> /home/hrgp5158/cem-attractives-app/demo-reset.log 2>&1 # CEM demo daily reset
```

Commande manuelle :

```bash
cd /home/hrgp5158/cem-attractives-app
DEMO_RESET_CONFIRM=YES /opt/alt/alt-nodejs22/root/usr/bin/node scripts/pb-demo-reset.mjs
```

Le script refuse de s'exécuter si `PB_URL` ou `PUBLIC_SITE_URL` pointe vers
`couleursenmosaique.fr` / `www.couleursenmosaique.fr`, ou sans `DEMO_RESET_CONFIRM=YES`.

## Dossiers et fichiers

| Élément | Chemin |
| --- | --- |
| Application site | `/home/hrgp5158/cem-attractives-app` |
| Proxy PocketBase | `/home/hrgp5158/cem-attractives-pb` |
| Base PocketBase | `/home/hrgp5158/cem-attractives-pb/pb_data` |
| Docroot | `/home/hrgp5158/cem.attractives.fr` |
| `.htaccess` site | `deploy/demo/htaccess-site` |
| `.htaccess` `/pb` | `deploy/demo/htaccess-pb` |
| Variables | `deploy/demo/env.example` |

Redémarrer Passenger après mise à jour du site : `touch /home/hrgp5158/cem-attractives-app/tmp/restart.txt`.

## Assistant IA OpenCode Go

Le code envoie l'en-tête `x-opencode-session` (obligatoire pour OpenCode Go) en plus de
`Authorization: Bearer $OPENAI_API_KEY`. La configuration (URL de base, modèle) est enregistrée
dans `site_data.ai` par le reset ; la clé reste dans `.env`.

La clé actuellement installée provient de la session OpenCode du compte (jeton OAuth). Elle
fonctionne immédiatement mais expire vers le 20 janvier 2027. Pour une clé durable, créer une
clé personnelle dans **Console OpenCode › API keys** puis la placer dans `OPENAI_API_KEY` du
`.env` de la démo (même URL de base et même modèle).
