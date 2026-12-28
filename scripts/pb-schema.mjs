/**
 * Création / mise à jour du schéma PocketBase de Couleurs En Mosaïque.
 * Usage: node scripts/pb-schema.mjs
 * Variables: PB_URL, PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD
 */
import 'dotenv/config';

const BASE = (process.env.PB_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
const EMAIL = process.env.PB_ADMIN_EMAIL || 'admin@couleursenmosaique.local';
const PASSWORD = process.env.PB_ADMIN_PASSWORD_PB || process.env.PB_ADMIN_PASSWORD || 'change-me';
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
				mimeTypes: [
					'image/jpeg',
					'image/png',
					'image/webp',
					'image/gif',
					'image/avif',
					'image/svg+xml',
					'video/mp4',
					'video/webm',
					'video/ogg'
				],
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
			select('source', ['contact', 'reservation']),
			json('replies')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S }
	},
	{
		name: 'contact_limits',
		type: 'base',
		fields: [text('key', { required: true }), num('count'), num('expires_at')],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE UNIQUE INDEX `idx_contact_limits_key` ON `contact_limits` (`key`)']
	},
	{
		name: 'client_creations',
		type: 'base',
		fields: [
			email('email', { required: true }),
			text('title', { required: true }),
			text('description'),
			file('image', {
				mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
				maxSize: 20 * 1024 * 1024,
				thumbs: ['400x0', '1200x0']
			})
		],
		rules: { list: S, view: S, create: S, update: S, delete: S }
	},
	{
		name: 'members',
		type: 'base',
		fields: [
			email('email', { required: true }),
			text('username'),
			text('avatar'),
			text('first_name'),
			text('last_name'),
			text('phone'),
			text('address_line1'),
			text('address_line2'),
			text('postal_code'),
			text('city'),
			text('country'),
			text('delivery_notes'),
			json('roles'),
			text('magic_token'),
			text('magic_expires'),
			text('last_login_at')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: [
			'CREATE UNIQUE INDEX `idx_members_email` ON `members` (`email`)',
			'CREATE INDEX `idx_members_magic_token` ON `members` (`magic_token`)'
		]
	},
	{
		name: 'scheduled_welcome_emails',
		type: 'base',
		fields: [
			text('member'),
			email('email', { required: true }),
			text('subject', { required: true }),
			text('body', { required: true, max: 20000 }),
			text('send_at', { required: true }),
			select('status', ['pending', 'sending', 'sent', 'error', 'cancelled']),
			text('sent_at'),
			text('error'),
			text('created_by')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: [
			'CREATE INDEX `idx_scheduled_welcome_status` ON `scheduled_welcome_emails` (`status`)',
			'CREATE INDEX `idx_scheduled_welcome_send_at` ON `scheduled_welcome_emails` (`send_at`)'
		]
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
			date('date'),
			select('slot', ['matin', 'samedi_matin', 'samedi_apresmidi']),
			text('slot_key'),
			num('participants'),
			text('message'),
			select('status', ['pending', 'awaiting_payment', 'confirmed', 'cancelled', 'completed', 'reschedule']),
			text('admin_notes'),
			text('reminder_sent_at'),
			select('source', ['contact', 'reservation', 'admin']),
			rel('contact_message', 'contact_messages'),
			bool('gift'),
			text('recipient_name'),
			text('recipient_firstname'),
			text('recipient_email'),
			text('recipient_phone'),
			bool('notify_recipient'),
			text('recipient_notify_date'),
			text('recipient_notified_at'),
			select('payment_status', ['unpaid', 'paid', 'refunded', 'not_required']),
			num('base_price_cents'),
			num('slot_surcharge_cents'),
			num('unit_price_cents'),
			num('amount_cents'),
			text('currency'),
			text('refund_deadline'),
			text('payment_token'),
			text('stripe_session_id'),
			text('stripe_payment_intent_id'),
			text('paid_at'),
			text('payment_request_sent_at'),
			select('ai_decision', ['confirm', 'reschedule', 'refuse']),
			select('ai_outcome', ['auto_confirmed', 'reschedule_sent', 'refusal_pending', 'refused', 'proposed', 'error']),
			text('ai_reason'),
			text('ai_message'),
			text('ai_model'),
			text('ai_analyzed_at'),
			json('replies')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE INDEX `idx_appointments_date` ON `appointments` (`date`)']
	},
	{
		name: 'shop_products',
		type: 'base',
		fields: [
			text('title', { required: true }),
			text('slug', { required: true }),
			text('description', { max: 20000 }),
			num('price_cents'),
			text('currency'),
			text('image_url'),
			json('images'),
			bool('hover_slideshow'),
			bool('active'),
			num('sort_order'),
			text('stripe_product_id'),
			text('stripe_price_id'),
			text('stripe_synced_at')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE UNIQUE INDEX `idx_shop_products_slug` ON `shop_products` (`slug`)']
	},
	{
		name: 'shop_orders',
		type: 'base',
		fields: [
			text('reference'),
			text('member_id'),
			text('email'),
			text('customer_name'),
			text('delivery_first_name'),
			text('delivery_last_name'),
			text('delivery_phone'),
			text('delivery_address_line1'),
			text('delivery_address_line2'),
			text('delivery_postal_code'),
			text('delivery_city'),
			text('delivery_country'),
			text('delivery_notes'),
			json('items'),
			num('amount_cents'),
			text('currency'),
			select('status', ['pending', 'paid', 'cancelled', 'refunded']),
			select('fulfillment_status', ['pending', 'preparing', 'shipped', 'delivered', 'cancelled']),
			text('stripe_session_id'),
			text('stripe_payment_intent_id'),
			text('paid_at'),
			text('tracking_number'),
			text('tracking_url'),
			text('fulfillment_updated_at'),
			text('payment_token')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: [
			'CREATE UNIQUE INDEX `idx_shop_orders_reference` ON `shop_orders` (`reference`)',
			'CREATE INDEX `idx_shop_orders_session` ON `shop_orders` (`stripe_session_id`)',
			'CREATE INDEX `idx_shop_orders_member` ON `shop_orders` (`member_id`)'
		]
	},
	{
		name: 'mail_threads',
		type: 'base',
		fields: [
			text('subject'),
			text('normalized_subject'),
			json('participants'),
			text('last_message_at'),
			text('last_snippet'),
			num('unread_count'),
			num('message_count'),
			rel('contact_message', 'contact_messages'),
			rel('appointment', 'appointments')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE INDEX `idx_mail_threads_norm_subject` ON `mail_threads` (`normalized_subject`)']
	},
	{
		name: 'mail_messages',
		type: 'base',
		fields: [
			rel('thread', 'mail_threads', { required: true }),
			rel('contact_message', 'contact_messages'),
			rel('appointment', 'appointments'),
			select('direction', ['in', 'out']),
			select('source', ['form', 'imap_inbox', 'imap_sent', 'admin_reply', 'system']),
			text('folder'),
			num('imap_uid'),
			text('uid_validity'),
			text('message_id'),
			text('in_reply_to'),
			text('references'),
			text('from_name'),
			text('from_email'),
			text('to_emails'),
			text('cc_emails'),
			text('subject'),
			text('body_text', { max: 100000 }),
			text('snippet', { max: 600 }),
			text('sent_at'),
			text('received_at'),
			bool('is_read'),
			bool('has_attachments'),
			json('attachments')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: [
			'CREATE INDEX `idx_mail_messages_message_id` ON `mail_messages` (`message_id`)',
			'CREATE INDEX `idx_mail_messages_thread` ON `mail_messages` (`thread`)'
		]
	},
	{
		name: 'mail_sync_state',
		type: 'base',
		fields: [
			text('key', { required: true }),
			text('folder'),
			text('uid_validity'),
			num('last_uid'),
			text('last_sync_at'),
			text('error')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE UNIQUE INDEX `idx_mail_sync_state_key` ON `mail_sync_state` (`key`)']
	},
	{
		name: 'scheduled_replies',
		type: 'base',
		fields: [
			rel('thread', 'mail_threads', { required: true }),
			text('subject', { required: true }),
			text('body', { required: true, max: 20000 }),
			text('send_at', { required: true }),
			select('status', ['pending', 'sending', 'sent', 'error', 'cancelled']),
			text('sent_at'),
			text('error'),
			text('created_by')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: [
			'CREATE INDEX `idx_scheduled_replies_status` ON `scheduled_replies` (`status`)',
			'CREATE INDEX `idx_scheduled_replies_send_at` ON `scheduled_replies` (`send_at`)'
		]
	},
	{
		name: 'role_audit_log',
		type: 'base',
		fields: [
			text('event', { required: true }),
			text('actor_email'),
			json('actor_roles'),
			text('target_id'),
			text('target_email'),
			json('roles_before'),
			json('roles_after'),
			json('granted_roles'),
			json('removed_roles'),
			text('source')
		],
		rules: { list: S, view: S, create: S, update: S, delete: S },
		indexes: ['CREATE INDEX `idx_role_audit_created` ON `role_audit_log` (`created`)']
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
