/**
 * Crée (ou retrouve) les produits Stripe et le webhook du site.
 * Usage :
 *   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs
 *   STRIPE_SECRET_KEY=sk_test_... STRIPE_SETUP_OUT=/chemin/resultat.json node scripts/stripe-setup.mjs
 *
 * Aucune clé secrète n'est écrite dans le dépôt. Le résultat JSON contient
 * les identifiants de produits et le secret du webhook (whsec_...).
 */
import 'dotenv/config';
import { writeFileSync } from 'node:fs';

const SECRET = String(process.env.STRIPE_SECRET_KEY || '').trim();
const SITE_URL = String(process.env.PUBLIC_SITE_URL || 'https://couleursenmosaique.fr').replace(/\/+$/, '');
const INITIAL_PRICE_CENTS = Math.max(100, Math.round(Number(process.env.STRIPE_INITIAL_PRICE_CENTS || 2800) || 2800));
const OUT = String(process.env.STRIPE_SETUP_OUT || '').trim();

if (!SECRET) {
	console.error('STRIPE_SECRET_KEY manquante.');
	process.exit(1);
}

async function stripe(path, { method = 'GET', params = null } = {}) {
	const res = await fetch(`https://api.stripe.com/v1${path}`, {
		method,
		headers: {
			authorization: `Bearer ${SECRET}`,
			...(params ? { 'content-type': 'application/x-www-form-urlencoded' } : {})
		},
		body: params ? params.toString() : undefined
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) {
		throw new Error(`${method} ${path} : ${data?.error?.message || res.status}`);
	}
	return data;
}

async function ensureProduct({ key, name, description }) {
	const list = await stripe('/products?limit=100&active=true');
	const existing = (list.data || []).find((product) => product.metadata?.cem_key === key);
	let product = existing || null;
	if (!product) {
		const params = new URLSearchParams();
		params.set('name', name);
		params.set('description', description);
		params.set('metadata[cem_key]', key);
		params.set('metadata[site]', SITE_URL);
		product = await stripe('/products', { method: 'POST', params });
		console.log(`Produit créé : ${name} (${product.id})`);
	} else {
		console.log(`Produit existant : ${name} (${product.id})`);
	}
	if (!product.default_price) {
		const priceParams = new URLSearchParams();
		priceParams.set('product', product.id);
		priceParams.set('unit_amount', String(INITIAL_PRICE_CENTS));
		priceParams.set('currency', 'eur');
		const price = await stripe('/prices', { method: 'POST', params: priceParams });
		const updateParams = new URLSearchParams();
		updateParams.set('default_price', price.id);
		product = await stripe(`/products/${encodeURIComponent(product.id)}`, {
			method: 'POST',
			params: updateParams
		});
		console.log(`Prix initial ajouté : ${(INITIAL_PRICE_CENTS / 100).toFixed(2)} € (${price.id})`);
	}
	return product;
}

async function ensureWebhook() {
	const url = `${SITE_URL}/api/payment/webhook`;
	const list = await stripe('/webhook_endpoints?limit=100');
	const existing = (list.data || []).find((endpoint) => endpoint.url === url && endpoint.status !== 'disabled');
	if (existing) {
		console.log(`Webhook existant : ${url} (${existing.id})`);
		return { endpoint: existing, secret: '' };
	}
	const params = new URLSearchParams();
	params.set('url', url);
	params.set('description', 'Couleurs En Mosaïque — paiements des réservations');
	params.set('enabled_events[0]', 'checkout.session.completed');
	params.set('enabled_events[1]', 'checkout.session.async_payment_succeeded');
	params.set('metadata[app]', 'couleursenmosaique');
	const endpoint = await stripe('/webhook_endpoints', { method: 'POST', params });
	console.log(`Webhook créé : ${url} (${endpoint.id})`);
	return { endpoint, secret: endpoint.secret || '' };
}

const courseProduct = await ensureProduct({
	key: 'course',
	name: 'Cours de mosaïque — 2h30',
	description: 'Cours de mosaïque à l’atelier Couleurs En Mosaïque (2h30, matériel compris), par personne.'
});
const giftProduct = await ensureProduct({
	key: 'gift',
	name: 'Bon cadeau — Cours de mosaïque 2h30',
	description: 'Bon cadeau pour un cours de mosaïque à l’atelier Couleurs En Mosaïque (2h30, matériel compris).'
});
const webhook = await ensureWebhook();

const result = {
	siteUrl: SITE_URL,
	priceCents: INITIAL_PRICE_CENTS,
	courseProductId: courseProduct.id,
	giftProductId: giftProduct.id,
	webhookEndpointId: webhook.endpoint.id,
	webhookSecret: webhook.secret
};
if (OUT) {
	writeFileSync(OUT, JSON.stringify(result, null, 2), 'utf8');
	console.log(`Résultat écrit dans ${OUT}`);
}
console.log(
	JSON.stringify(
		{
			...result,
			webhookSecret: result.webhookSecret ? `${result.webhookSecret.slice(0, 8)}…` : '(inchangé)'
		},
		null,
		2
	)
);
