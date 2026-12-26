/**
 * Alimentation initiale de PocketBase : pages, réglages, médias.
 * Usage: node scripts/pb-seed.mjs
 */
import 'dotenv/config';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { PAGES, DEFAULT_SITE_DATA, MEDIA_FILES } from './content-data.mjs';
import { COLLECTIONS } from './pb-schema.mjs';

const BASE = (process.env.PB_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
const EMAIL = process.env.PB_ADMIN_EMAIL || 'admin@couleursenmosaique.local';
const PASSWORD = process.env.PB_ADMIN_PASSWORD_PB || process.env.PB_ADMIN_PASSWORD || 'change-me';
const PROXY_KEY = String(process.env.PB_PROXY_KEY || '').trim();
const proxyHeaders = PROXY_KEY ? { 'x-cem-pb-key': PROXY_KEY } : {};

let token = '';

async function auth() {
	const res = await fetch(`${BASE}/api/collections/_superusers/auth-with-password`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...proxyHeaders },
		body: JSON.stringify({ identity: EMAIL, password: PASSWORD })
	});
	const data = await res.json();
	if (!res.ok) throw new Error(`Auth impossible: ${data.message || res.status}`);
	token = data.token;
}

async function api(path, { method = 'GET', body } = {}) {
	const res = await fetch(`${BASE}${path}`, {
		method,
		headers: {
			'content-type': 'application/json',
			...proxyHeaders,
			authorization: token
		},
		body: body ? JSON.stringify(body) : undefined
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data)}`);
	return data;
}

const esc = (value) => String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');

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

console.log('Connexion PocketBase');
await auth();

console.log('Pages');
for (const page of PAGES) {
	await upsert('pages', `slug = "${esc(page.slug)}"`, {
		title: page.title,
		slug: page.slug,
		published: page.doc
	});
}

console.log('Réglages du site');
for (const [key, value] of Object.entries(DEFAULT_SITE_DATA)) {
	await upsert('site_data', `key = "${esc(key)}"`, {
		key,
		published: value
	});
}

console.log('Médiathèque');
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

console.log('Seed terminé.');
