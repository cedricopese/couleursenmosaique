/**
 * Remet l'instance de DÉMONSTRATION à l'état « base vierge » :
 * - vide toutes les collections (rendez-vous, messages, comptes clients, boutique, e-mails…)
 * - réinstalle les pages, réglages et médias par défaut
 * - désactive l'indexation (robots), le suivi GTM et pointe le canonical vers le domaine de démo
 *
 * À exécuter UNIQUEMENT avec l'environnement de la démo, jamais en production :
 *   DEMO_RESET_CONFIRM=YES node scripts/pb-demo-reset.mjs
 *
 * Le script refuse de s'exécuter sur le domaine de production ou sans confirmation.
 */
import 'dotenv/config';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { PAGES, DEFAULT_SITE_DATA, MEDIA_FILES } from './content-data.mjs';
import { COLLECTIONS } from './pb-schema.mjs';
import { DEFAULT_AI_SETTINGS } from '../src/lib/ai-settings.js';
import { seedDemoFakeData } from './pb-demo-fake.mjs';

const DEMO_EMAIL = 'cem.demo@attractives.fr';
const DEMO_AI_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';
const DEMO_AI_MODEL = 'deepseek-v4.1-flash';
// Réglages de paiement du compte Stripe TEST du site d'origine.
const DEMO_PAYMENT = JSON.parse(readFileSync(new URL('./demo-payment.json', import.meta.url), 'utf8'));
// Thème actif importé du site de production (et thèmes enregistrés associés).
const DEMO_THEME = JSON.parse(readFileSync(new URL('./demo-theme.json', import.meta.url), 'utf8'));
let DEMO_SAVED_THEMES = [];
try {
	const parsed = JSON.parse(
		readFileSync(new URL('./demo-themes-saved.json', import.meta.url), 'utf8')
	);
	if (Array.isArray(parsed)) DEMO_SAVED_THEMES = parsed;
} catch {
	DEMO_SAVED_THEMES = [];
}

const BASE = (process.env.PB_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
const EMAIL = process.env.PB_ADMIN_EMAIL || 'admin@couleursenmosaique.local';
const PASSWORD = process.env.PB_ADMIN_PASSWORD_PB || process.env.PB_ADMIN_PASSWORD || 'change-me';
const PROXY_KEY = String(process.env.PB_PROXY_KEY || '').trim();
const proxyHeaders = PROXY_KEY ? { 'x-cem-pb-key': PROXY_KEY } : {};
const SITE_URL = String(process.env.PUBLIC_SITE_URL || process.env.ORIGIN || '').replace(/\/+$/, '');

function hostOf(value) {
	try {
		return new URL(value).hostname.toLowerCase();
	} catch {
		return '';
	}
}

const PROD_HOSTS = new Set(['couleursenmosaique.fr', 'www.couleursenmosaique.fr']);
const pbHost = hostOf(BASE);
const siteHost = hostOf(SITE_URL);

if (PROD_HOSTS.has(pbHost) || PROD_HOSTS.has(siteHost)) {
	throw new Error(
		'Refus : PB_URL ou PUBLIC_SITE_URL pointe vers le domaine de production. Utilisez le .env de la démo.'
	);
}
if (String(process.env.DEMO_RESET_CONFIRM || '').toUpperCase() !== 'YES') {
	throw new Error(
		'Refus : ajoutez DEMO_RESET_CONFIRM=YES pour confirmer la remise à zéro de la base de démonstration.'
	);
}
if (!SITE_URL) {
	console.warn('PUBLIC_SITE_URL non renseigné : le canonical de la démo ne sera pas modifié.');
}

let token = '';

async function auth() {
	const res = await fetch(`${BASE}/api/collections/_superusers/auth-with-password`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...proxyHeaders },
		body: JSON.stringify({ identity: EMAIL, password: PASSWORD })
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok || !data.token) {
		throw new Error(`Connexion PocketBase impossible : ${data.message || res.status}`);
	}
	token = data.token;
}

async function api(path, { method = 'GET', body, allow404 = false } = {}) {
	const res = await fetch(`${BASE}${path}`, {
		method,
		headers: {
			'content-type': 'application/json',
			...proxyHeaders,
			authorization: token
		},
		body: body ? JSON.stringify(body) : undefined
	});
	if (allow404 && res.status === 404) return null;
	if (res.status === 204) return null;
	const data = await res.json().catch(() => null);
	if (!res.ok) {
		throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data)}`);
	}
	return data;
}

async function clearCollection(name) {
	let deleted = 0;
	for (let pass = 0; pass < 50; pass++) {
		const page = await api(`/api/collections/${name}/records?perPage=500&fields=id`, {
			allow404: true
		});
		if (!page) return null; // collection absente (schéma non appliqué)
		const items = page.items || [];
		if (!items.length) break;
		for (const item of items) {
			await api(`/api/collections/${name}/records/${item.id}`, { method: 'DELETE' });
			deleted++;
		}
	}
	return deleted;
}

async function first(collection, filter) {
	const params = new URLSearchParams({ perPage: '1', filter });
	const data = await api(`/api/collections/${collection}/records?${params}`);
	return data.items[0] || null;
}

async function upsert(collection, filter, data) {
	const existing = await first(collection, filter);
	if (existing) {
		await api(`/api/collections/${collection}/records/${existing.id}`, {
			method: 'PATCH',
			body: data
		});
		return existing.id;
	}
	const created = await api(`/api/collections/${collection}/records`, {
		method: 'POST',
		body: data
	});
	return created.id;
}

const esc = (value) => String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/** Remplace l'adresse de contact de production par l'adresse de démo. */
function demoize(value) {
	if (typeof value === 'string') {
		return value
			.replaceAll('contact@couleursenmosaique.fr', DEMO_EMAIL)
			.replaceAll('mailto:contact@couleursenmosaique.fr', `mailto:${DEMO_EMAIL}`);
	}
	if (Array.isArray(value)) return value.map(demoize);
	if (value && typeof value === 'object') {
		const out = {};
		for (const [key, item] of Object.entries(value)) out[key] = demoize(item);
		return out;
	}
	return value;
}

console.log(`Base de démonstration : ${BASE}`);
if (SITE_URL) console.log(`Domaine : ${SITE_URL}`);
await auth();

console.log('Vidage des collections…');
// Les collections enfants (relations requises) doivent être vidées avant leurs parents.
const CLEAR_ORDER = [
	'mail_messages',
	'mail_threads',
	'appointments',
	'contact_messages',
	'contact_limits',
	'client_creations',
	'shop_orders',
	'shop_products',
	'site_themes',
	'media',
	'pages',
	'site_data',
	'mail_sync_state'
];
const collectionNames = COLLECTIONS.map((def) => def.name);
const orderedNames = [
	...CLEAR_ORDER.filter((name) => collectionNames.includes(name)),
	...collectionNames.filter((name) => !CLEAR_ORDER.includes(name))
];
let missing = 0;
for (const name of orderedNames) {
	const deleted = await clearCollection(name);
	if (deleted === null) {
		console.warn(`   ${name} : absente (lancez d'abord node scripts/pb-schema.mjs)`);
		missing++;
	} else {
		console.log(`   ${name} : ${deleted} enregistrement(s) supprimé(s)`);
	}
}
if (missing > 0) {
	throw new Error('Schéma incomplet : exécutez node scripts/pb-schema.mjs puis relancez ce script.');
}

console.log('Pages par défaut…');
for (const page of PAGES) {
	await upsert('pages', `slug = "${esc(page.slug)}"`, {
		title: page.title,
		slug: page.slug,
		published: demoize(page.doc)
	});
}

console.log('Réglages par défaut…');
for (const [key, value] of Object.entries(DEFAULT_SITE_DATA)) {
	await upsert('site_data', `key = "${esc(key)}"`, {
		key,
		published: demoize(key === 'payment' ? DEMO_PAYMENT : value)
	});
}

console.log('Thème importé du site de production…');
await upsert('site_data', 'key = "theme"', {
	key: 'theme',
	published: demoize(DEMO_THEME)
});
for (const saved of DEMO_SAVED_THEMES) {
	if (!saved?.name || !saved?.value) continue;
	await upsert('site_themes', `name = "${esc(saved.name)}"`, {
		name: String(saved.name),
		value: demoize(saved.value)
	});
}

console.log("Réglages de l'assistant IA (OpenCode Go)…");
await upsert('site_data', 'key = "ai"', {
	key: 'ai',
	published: {
		...DEFAULT_AI_SETTINGS,
		enabled: true,
		auto_confirm: true,
		auto_reschedule: true,
		base_url: DEMO_AI_BASE_URL,
		model: DEMO_AI_MODEL,
		instructions:
			"Ce site est une démonstration : applique les règles habituelles de l'atelier et reste courtois et concis.",
		reply_instructions:
			"Ce site est une démonstration : rédige une réponse claire et utile en tenant compte du catalogue et des informations du site."
	}
});

console.log('Médiathèque par défaut…');
for (const item of MEDIA_FILES) {
	const path = resolve(process.cwd(), 'static', 'images', item.file);
	let size = 0;
	try {
		size = statSync(path).size;
	} catch {
		size = 0;
	}
	const mime = item.file.endsWith('.png')
		? 'image/png'
		: item.file.endsWith('.webp')
			? 'image/webp'
			: 'image/jpeg';
	await upsert('media', `url = "/images/${esc(item.file)}"`, {
		url: `/images/${item.file}`,
		name: item.file,
		alt: item.alt,
		caption: item.alt,
		folder: item.folder,
		mime,
		size
	});
}

// Réglages propres à la démo : pas d'indexation, pas de statistiques de production.
const seo = await first('site_data', 'key = "seo"');
if (seo) {
	const published = {
		...(seo.published || {}),
		robots_index: false,
		gtm_id: '',
		google_verification: '',
		bing_verification: ''
	};
	if (SITE_URL) published.canonical_base = SITE_URL;
	await api(`/api/collections/site_data/records/${seo.id}`, {
		method: 'PATCH',
		body: { published }
	});
}

console.log('Données factices de démonstration…');
const summary = await seedDemoFakeData({
	base: BASE,
	token,
	proxyHeaders,
	api,
	log: console.log,
	today: new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Paris',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date())
});
console.log(
	`   ${summary.members} membres, ${summary.appointments} rendez-vous, ${summary.contactMessages} messages, ${summary.creations} réalisations, ${summary.products} produits, ${summary.orders} commandes.`
);

console.log('Base de démonstration remise à zéro.');
