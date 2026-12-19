/**
 * Création / mise à jour du schéma PocketBase de Couleurs En Mosaïque.
 * Usage: node scripts/pb-schema.mjs
 * Variables: PB_URL, PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD
 */
import 'dotenv/config';

const BASE = (process.env.PB_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
const EMAIL = process.env.PB_ADMIN_EMAIL || 'admin@couleursenmosaique.local';
const PASSWORD = process.env.PB_ADMIN_PASSWORD || 'change-me';
const PROXY_KEY = String(process.env.PB_PROXY_KEY || '').trim();
const proxyHeaders = PROXY_KEY ? { 'x-cem-pb-key': PROXY_KEY } : {};

const text = (name, opts = {}) => ({ name, type: 'text', ...opts });
const num = (name, opts = {}) => ({ name, type: 'number', ...opts });
const bool = (name, opts = {}) => ({ name, type: 'bool', ...opts });
const date = (name, opts = {}) => ({ name, type: 'date', ...opts });
const email = (name, opts = {}) => ({ name, type: 'email', ...opts });
const json = (name, opts = {}) => ({ name, type: 'json', ...opts });
const select = (name, values, opts = {}) => ({
	name,
	type: 'select',
	values,
	maxSelect: 1,
	...opts
});
const rel = (name, collection, opts = {}) => ({
	name,
	type: 'relation',
	collection,
	maxSelect: 1,
	cascadeDelete: false,
	...opts
});
const file = (name, opts = {}) => ({
	name,
	type: 'file',
	maxSelect: 1,
	maxSize: 20 * 1024 * 1024,
	...opts
});

const P = '';
const S = null;

export const COLLECTIONS = [
	{
		name: 'pages',
		type: 'base',
		fields: [
			text('title', { required: true }),
			text('slug', { required: true }),
			json('published')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE UNIQUE INDEX `idx_pages_slug` ON `pages` (`slug`)']
	},
	{
		name: 'site_data',
		type: 'base',
		fields: [
			text('key', { required: true }),
			json('published')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE UNIQUE INDEX `idx_site_data_key` ON `site_data` (`key`)']
	},
	{
		name: 'media',
		type: 'base',
		fields: [
			file('file', {
				mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml'],
				thumbs: ['400x0', '1200x0']
			}),
			text('url'),
			text('name'),
			text('alt'),
			text('caption'),
			text('folder'),
			text('mime'),
			num('size')
		],
		rules: { list: P, view: P, create: S, update: S, delete: S }
	},
	{
		name: 'contact_messages',
		type: 'base',
		fields: [
			text('name', { required: true }),
			text('firstname'),
			email('email', { required: true }),
			text('phone'),
			text('subject'),
			text('message', { required: true }),
			select('status', ['new', 'read', 'replied', 'archived']),
			select('source', ['contact', 'reservation'])
		],
		rules: { list: S, view: S, create: S, update: S, delete: S }
	},
	{
		name: 'site_themes',
		type: 'base',
		fields: [text('name', { required: true }), json('value', { required: true })],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE UNIQUE INDEX `idx_site_themes_name` ON `site_themes` (`name`)']
	},
	{
		name: 'appointments',
		type: 'base',
		fields: [
			text('reference'),
			text('name', { required: true }),
			text('firstname'),
			email('email', { required: true }),
			text('phone'),
			text('course'),
			date('date', { required: true }),
			select('slot', ['matin', 'samedi_matin', 'samedi_apresmidi']),
			num('participants'),
			text('message'),
			select('status', ['pending', 'confirmed', 'cancelled', 'completed']),
			text('admin_notes'),
			select('source', ['contact', 'reservation', 'admin']),
			rel('contact_message', 'contact_messages')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE INDEX `idx_appointments_date` ON `appointments` (`date`)']
	}
];

for (const collection of COLLECTIONS) {
	if (!collection.fields.some((field) => field.name === 'created')) {
		collection.fields.unshift({ name: 'created', type: 'autodate', onCreate: true, onUpdate: false });
	}
	if (!collection.fields.some((field) => field.name === 'updated')) {
		collection.fields.unshift({ name: 'updated', type: 'autodate', onCreate: true, onUpdate: true });
	}
}

async function token() {
	const res = await fetch(`${BASE}/api/collections/_superusers/auth-with-password`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...proxyHeaders },
		body: JSON.stringify({ identity: EMAIL, password: PASSWORD })
	});
	const data = await res.json();
	if (!res.ok) throw new Error(`Auth superuser impossible: ${data.message || res.status}`);
	return data.token;
}

async function api(path, { method = 'GET', body, auth } = {}) {
	const res = await fetch(`${BASE}${path}`, {
		method,
		headers: {
			'content-type': 'application/json',
			...proxyHeaders,
			...(auth ? { authorization: auth } : {})
		},
		body: body ? JSON.stringify(body) : undefined
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) {
		throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(data)}`);
	}
	return data;
}

function relationFields(fields, ids) {
	return fields.map((field) => {
		if (field.type !== 'relation') return field;
		const target = ids[field.collection];
		if (!target) throw new Error(`Collection cible introuvable: ${field.collection}`);
		const { collection, ...rest } = field;
		return { ...rest, collectionId: target.id };
	});
}

function rulesPayload(rules) {
	return {
		listRule: rules.list,
		viewRule: rules.view,
		createRule: rules.create,
		updateRule: rules.update,
		deleteRule: rules.delete
	};
}

async function main() {
	console.log(`PocketBase ${BASE}`);
	const auth = await token();

	const existing = await api('/api/collections?perPage=200', { auth });
	const byName = new Map(existing.items.map((item) => [item.name, item]));

	for (const def of COLLECTIONS) {
		if (byName.has(def.name)) continue;
		const fields = def.fields.filter((field) => field.type !== 'relation');
		const body = {
			name: def.name,
			type: def.type,
			fields,
			...rulesPayload(def.rules),
			indexes: []
		};
		const created = await api('/api/collections', { method: 'POST', body, auth });
		byName.set(def.name, created);
		console.log(`   ${def.name}: créée`);
	}

	const refreshed = await api('/api/collections?perPage=200', { auth });
	const ids = Object.fromEntries(refreshed.items.map((item) => [item.name, item]));

	for (const def of COLLECTIONS) {
		const current = ids[def.name];
		if (!current) throw new Error(`Collection manquante: ${def.name}`);
		const existingFields = (current.fields || []).filter((field) => !field.system);
		const managed = new Set(def.fields.map((field) => field.name));
		// Champs hérités de l'ancien système de brouillon, supprimés du schéma.
		const legacy = new Set(['draft']);
		const preserved = existingFields.filter(
			(field) => !managed.has(field.name) && !legacy.has(field.name)
		);
		const fields = [...relationFields(def.fields, ids), ...preserved];
		const body = {
			name: def.name,
			type: def.type,
			fields,
			...rulesPayload(def.rules),
			indexes: def.indexes || []
		};
		await api(`/api/collections/${current.id}`, { method: 'PATCH', body, auth });
		console.log(`   ${def.name}: schéma appliqué (${fields.length} champs)`);
	}

	console.log('Schéma PocketBase prêt.');
}

if (process.argv[1] && /pb-schema\.mjs$/.test(process.argv[1])) {
	main().catch((error) => {
		console.error(error.message);
		process.exit(1);
	});
}
