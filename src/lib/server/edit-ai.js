import { env } from '$env/dynamic/private';
import {
	getAiSettings,
	getPage,
	getSiteSettings,
	invalidateContentCache,
	listMedia,
	listPages,
	savePageLive,
	saveSiteLive
} from './content.js';
import { sanitizeDoc, sanitizeSite } from './edit.js';
import { normalizeCatalog } from '$lib/catalog.js';
import { normalizeGalleries } from '$lib/galleries.js';
import { pbCreate, pbDelete, pbList, pbUpdate } from './pb.js';
import {
	createShopProduct,
	deleteShopProduct,
	listShopProducts,
	normalizeShopProductInput,
	updateShopProduct
} from './shop.js';
import {
	getPaymentConfig,
	normalizePaymentConfig,
	syncStripeCatalogProducts
} from './payments.js';

export const EDITOR_AI_SITE_KEYS = [
	'identity',
	'theme',
	'navigation',
	'reservation',
	'seo',
	'emails'
];

const EDITABLE_PAGE_ROOTS = new Set(['title', 'blocks', 'seo']);
const SITE_SKILL_BY_KEY = {
	identity: 'site_identity',
	theme: 'site_theme',
	navigation: 'site_navigation',
	reservation: 'site_reservation',
	seo: 'site_seo',
	emails: 'site_emails'
};
const ADMIN_SKILL_BY_KEY = {
	catalog: 'admin_catalog',
	galleries: 'admin_galleries',
	payment: 'admin_payment',
	shop_products: 'admin_shop'
};
const EDITOR_ADMIN_KEYS = ['catalog', 'galleries', 'payment', 'shop_products'];
const RESERVED_PAGE_SLUGS = new Set(['admin', 'auth', 'api', 'pb', 'reservation']);
const SHOP_PRODUCT_FIELDS = [
	'title',
	'slug',
	'description',
	'price_cents',
	'currency',
	'image_url',
	'images',
	'hover_slideshow',
	'active',
	'sort_order'
];
const FORBIDDEN_PATH_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const MAX_OPERATIONS = 60;
const EDITOR_AI_MEMORY_KEY = 'editor_ai_history';
const MEMORY_MAX_MESSAGES = 40;
const MEMORY_MAX_MODIFICATIONS = 60;

function httpError(message, status = 400) {
	const error = new Error(message);
	error.status = status;
	return error;
}

function cleanText(value, max = 5000) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function deepClone(value) {
	if (value === undefined) return undefined;
	return JSON.parse(JSON.stringify(value));
}

function cleanStringList(list, max = 30) {
	return (Array.isArray(list) ? list : [])
		.map((item) => cleanText(item, 120))
		.filter(Boolean)
		.slice(0, max);
}

function normalizeOperationSummary(list) {
	return (Array.isArray(list) ? list : [])
		.slice(0, MAX_OPERATIONS)
		.map((operation) => ({
			target: cleanText(operation?.target, 20),
			...(operation?.slug ? { slug: cleanText(operation.slug, 90) } : {}),
			op: cleanText(operation?.op || 'set', 24),
			...(operation?.path ? { path: cleanText(operation.path, 240) } : {})
		}))
		.filter((operation) => operation.target);
}

function sanitizeModificationEntry(entry) {
	if (!entry || typeof entry !== 'object') return null;
	return {
		at: cleanText(entry.at, 40),
		request: cleanText(entry.request, 1500),
		reply: cleanText(entry.reply, 1200),
		operations: normalizeOperationSummary(entry.operations),
		changedPages: cleanStringList(entry.changedPages),
		changedSiteKeys: cleanStringList(entry.changedSiteKeys),
		changedAdminKeys: cleanStringList(entry.changedAdminKeys)
	};
}

export async function loadEditorAiMemory() {
	const empty = { version: 1, updated_at: '', messages: [], modifications: [] };
	try {
		const rows = await pbList('site_data', {
			perPage: 1,
			filter: `key = "${EDITOR_AI_MEMORY_KEY}"`
		});
		const raw = rows.items?.[0]?.published;
		if (!raw || typeof raw !== 'object') return empty;
		const messages = (Array.isArray(raw.messages) ? raw.messages : [])
			.map((message) => ({
				role: message?.role === 'assistant' ? 'assistant' : 'user',
				content: cleanText(message?.content, 3000),
				at: cleanText(message?.at, 40)
			}))
			.filter((message) => message.content)
			.slice(-MEMORY_MAX_MESSAGES);
		const modifications = (Array.isArray(raw.modifications) ? raw.modifications : [])
			.map(sanitizeModificationEntry)
			.filter((entry) => entry && entry.request)
			.slice(-MEMORY_MAX_MODIFICATIONS);
		return {
			version: 1,
			updated_at: cleanText(raw.updated_at, 40),
			messages,
			modifications
		};
	} catch (error) {
		console.warn('[editor-ai] mémoire indisponible :', error?.message || error);
		return empty;
	}
}

export async function saveEditorAiMemory(memory = {}) {
	const payload = {
		version: 1,
		updated_at: new Date().toISOString(),
		messages: (Array.isArray(memory.messages) ? memory.messages : []).slice(-MEMORY_MAX_MESSAGES),
		modifications: (Array.isArray(memory.modifications) ? memory.modifications : [])
			.map(sanitizeModificationEntry)
			.filter((entry) => entry && entry.request)
			.slice(-MEMORY_MAX_MODIFICATIONS)
	};
	const rows = await pbList('site_data', {
		perPage: 1,
		filter: `key = "${EDITOR_AI_MEMORY_KEY}"`
	});
	const row = rows.items?.[0] || null;
	let saved;
	if (row) {
		saved = await pbUpdate('site_data', row.id, { published: payload });
	} else {
		saved = await pbCreate('site_data', { key: EDITOR_AI_MEMORY_KEY, published: payload });
	}
	return saved?.published || payload;
}

export async function getEditorAiHistory() {
	const memory = await loadEditorAiMemory();
	return {
		ok: true,
		updated_at: memory.updated_at,
		messages: memory.messages,
		modifications: memory.modifications
	};
}

export async function clearEditorAiHistory() {
	await saveEditorAiMemory({ messages: [], modifications: [] });
	return { ok: true };
}

function buildMemoryContextForPrompt(memory, fallbackHistory = []) {
	const sourceMessages = memory.messages.length ? memory.messages : fallbackHistory;
	const history = sourceMessages
		.slice(-20)
		.map((item) => ({
			role: item.role === 'assistant' ? 'assistant' : 'user',
			content: cleanText(item.content, 1800),
			...(item.at ? { at: item.at } : {})
		}))
		.filter((item) => item.content);
	const modifications = memory.modifications.slice(-25).map((entry) => ({
		date: entry.at,
		demande: cleanText(entry.request, 900),
		reponse: cleanText(entry.reply, 700),
		pages_modifiees: entry.changedPages,
		sections_site_modifiees: entry.changedSiteKeys,
		sections_admin_modifiees: entry.changedAdminKeys,
		operations: entry.operations.slice(0, 25)
	}));
	return { history, modifications };
}

function parseJsonContent(content) {
	let text = String(content ?? '').trim();
	if (!text) throw new Error('Réponse vide du modèle.');
	text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
	try {
		return JSON.parse(text);
	} catch {
		const start = text.indexOf('{');
		const end = text.lastIndexOf('}');
		if (start >= 0 && end > start) {
			return JSON.parse(text.slice(start, end + 1));
		}
		throw new Error('Réponse JSON invalide du modèle.');
	}
}

async function callEditorAi({ system, user, settings, session = '' }) {
	const apiKey = String(env.OPENAI_API_KEY || '').trim();
	if (!apiKey) {
		throw httpError(
			'L’assistant IA n’est pas configuré : renseignez la clé API IA dans le fichier .env du serveur.',
			503
		);
	}
	const baseUrl = String(
		settings.base_url || env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
	).replace(/\/+$/, '');
	const model = String(settings.model || env.OPENAI_MODEL || 'gpt-4.1-mini').trim();
	const sessionId =
		String(session || 'cem-editor-ai').replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 120) ||
		'cem-editor-ai';
	const payload = {
		model,
		temperature: 0.18,
		max_tokens: 3200,
		response_format: { type: 'json_object' },
		messages: [
			{ role: 'system', content: system },
			{ role: 'user', content: user }
		]
	};
	const parseCompletion = (data) =>
		parseJsonContent(data?.choices?.[0]?.message?.content || '');
	const request = async (body) => {
		const res = await fetch(`${baseUrl}/chat/completions`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${apiKey}`,
				'content-type': 'application/json',
				'user-agent': 'couleurs-en-mosaique-site/2.0',
				'x-opencode-session': sessionId
			},
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(60000)
		});
		const data = await res.json().catch(() => null);
		if (!res.ok) {
			const message = data?.error?.message || data?.message || `Erreur API IA (${res.status}).`;
			const error = new Error(message);
			error.status = res.status;
			error.code = data?.error?.code || '';
			throw error;
		}
		return data;
	};
	let data;
	try {
		data = await request(payload);
	} catch (error) {
		if (error?.status === 400 && /response_format|json_object/i.test(error.message || '')) {
			const fallback = { ...payload };
			delete fallback.response_format;
			data = await request(fallback);
		} else {
			throw error;
		}
	}
	let parsed;
	try {
		parsed = parseCompletion(data);
	} catch (firstError) {
		const finishReason = String(data?.choices?.[0]?.finish_reason || '');
		const content = String(data?.choices?.[0]?.message?.content || '').trim();
		if (!content || finishReason === 'length') {
			data = await request({ ...payload, max_tokens: 6400 });
			parsed = parseCompletion(data);
		} else {
			throw firstError;
		}
	}
	return { parsed, model };
}

function parsePath(rawPath) {
	const raw = String(rawPath ?? '').trim();
	if (!raw) throw httpError('Chemin de modification manquant.');
	if (raw.length > 260) throw httpError('Chemin de modification trop long.');
	const normalized = raw.replace(/\[(\d+)\]/g, '.$1');
	const parts = normalized.split('.');
	if (parts.some((part) => !part)) throw httpError(`Chemin de modification invalide : ${raw}`);
	const path = parts.map((part) => {
		if (/^\d+$/.test(part)) return Number(part);
		if (!/^[a-zA-Z0-9_-]+$/.test(part)) throw httpError(`Chemin de modification invalide : ${raw}`);
		if (FORBIDDEN_PATH_KEYS.has(part)) throw httpError('Chemin de modification interdit.');
		return part;
	});
	if (path.length > 24) throw httpError('Chemin de modification trop profond.');
	return path;
}

function assertSafeValue(value, depth = 0) {
	if (depth > 30) throw httpError('Valeur de modification trop complexe.');
	if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
		if (typeof value === 'string' && value.length > 30000) {
			throw httpError('Texte de modification trop long.');
		}
		return;
	}
	if (Array.isArray(value)) {
		if (value.length > 200) throw httpError('Liste de modification trop longue.');
		for (const item of value) assertSafeValue(item, depth + 1);
		return;
	}
	if (typeof value === 'object') {
		for (const [key, item] of Object.entries(value)) {
			if (FORBIDDEN_PATH_KEYS.has(key)) throw httpError('Valeur de modification interdite.');
			assertSafeValue(item, depth + 1);
		}
		return;
	}
	throw httpError('Valeur de modification invalide.');
}

function isContainer(value) {
	return value !== null && typeof value === 'object';
}

function resolveParent(root, path, { create = true } = {}) {
	let current = root;
	for (let index = 0; index < path.length - 1; index += 1) {
		const key = path[index];
		const nextKey = path[index + 1];
		if (Array.isArray(current)) {
			if (typeof key !== 'number' || key < 0 || key >= current.length) {
				throw httpError(`Index introuvable dans le chemin : ${path.join('.')}`);
			}
			current = current[key];
		} else if (isContainer(current)) {
			if (FORBIDDEN_PATH_KEYS.has(String(key))) throw httpError('Chemin de modification interdit.');
			let child = current[key];
			if (child === undefined || child === null) {
				if (!create) throw httpError(`Chemin introuvable : ${path.join('.')}`);
				child = typeof nextKey === 'number' ? [] : {};
				current[key] = child;
			}
			current = child;
		} else {
			throw httpError(`Chemin introuvable : ${path.join('.')}`);
		}
		if (!isContainer(current)) {
			throw httpError(`Chemin introuvable : ${path.join('.')}`);
		}
	}
	if (!isContainer(current)) throw httpError(`Chemin introuvable : ${path.join('.')}`);
	const lastKey = path[path.length - 1];
	if (Array.isArray(current)) {
		if (typeof lastKey !== 'number' || lastKey < 0) {
			throw httpError(`Index invalide dans le chemin : ${path.join('.')}`);
		}
	} else if (FORBIDDEN_PATH_KEYS.has(String(lastKey))) {
		throw httpError('Chemin de modification interdit.');
	}
	return { parent: current, key: lastKey };
}

function resolveTarget(root, path) {
	let current = root;
	for (const key of path) {
		if (Array.isArray(current)) {
			if (typeof key !== 'number' || key < 0 || key >= current.length) {
				throw httpError(`Index introuvable dans le chemin : ${path.join('.')}`);
			}
			current = current[key];
		} else if (isContainer(current)) {
			if (FORBIDDEN_PATH_KEYS.has(String(key))) throw httpError('Chemin de modification interdit.');
			if (!(key in current)) throw httpError(`Chemin introuvable : ${path.join('.')}`);
			current = current[key];
		} else {
			throw httpError(`Chemin introuvable : ${path.join('.')}`);
		}
	}
	return current;
}

function applyPathOperation(root, operation) {
	const rawOp = String(operation.op ?? 'set').trim().toLowerCase();
	const op = rawOp === '' ? 'set' : rawOp === 'delete' ? 'remove' : rawOp;
	if (!['set', 'append', 'remove'].includes(op)) {
		throw httpError(`Opération non prise en charge : ${rawOp}`);
	}
	const path = parsePath(operation.path);
	if (op === 'remove') {
		const { parent, key } = resolveParent(root, path, { create: false });
		if (Array.isArray(parent)) {
			if (typeof key !== 'number' || key < 0 || key >= parent.length) {
				throw httpError(`Index introuvable dans le chemin : ${path.join('.')}`);
			}
			parent.splice(key, 1);
		} else if (Object.prototype.hasOwnProperty.call(parent, key)) {
			delete parent[key];
		}
		return;
	}
	if (!Object.prototype.hasOwnProperty.call(operation, 'value')) {
		throw httpError('Valeur manquante pour une modification.');
	}
	const value = deepClone(operation.value);
	assertSafeValue(value);
	if (op === 'append') {
		const target = resolveTarget(root, path);
		if (!Array.isArray(target)) {
			throw httpError(`Ajout impossible : « ${path.join('.')} » n’est pas une liste.`);
		}
		target.push(value);
		return;
	}
	const { parent, key } = resolveParent(root, path, { create: true });
	if (Array.isArray(parent)) {
		if (typeof key !== 'number' || key < 0 || key > parent.length) {
			throw httpError(`Index invalide dans le chemin : ${path.join('.')}`);
		}
		parent[key] = value;
	} else {
		parent[key] = value;
	}
}

export async function getEditorAiSnapshot(slug = '', allowedSiteKeys = EDITOR_AI_SITE_KEYS) {
	const settings = await getSiteSettings();
	const site = {};
	const allowed = new Set(allowedSiteKeys || []);
	for (const key of EDITOR_AI_SITE_KEYS) {
		if (allowed.has(key) && settings[key] !== undefined) site[key] = deepClone(settings[key]);
	}
	const pages = {};
	const infos = await listPages();
	for (const info of infos) {
		if (!info?.slug) continue;
		try {
			const page = await getPage(info.slug);
			if (page?.doc) pages[info.slug] = deepClone(page.doc);
		} catch (error) {
			console.warn(`[editor-ai] page ${info.slug} illisible :`, error?.message || error);
		}
	}
	const currentSlug = String(slug || '').trim();
	if (currentSlug && !pages[currentSlug]) {
		try {
			const page = await getPage(currentSlug);
			if (page?.doc) pages[currentSlug] = deepClone(page.doc);
		} catch {
			// page absente : l'IA travaillera uniquement sur les pages connues
		}
	}
	return { site, pages, settings };
}

async function getEditorAiAdminSnapshot({ settings, aiSettings }) {
	const skills = aiSettings?.editor_skills || {};
	const admin = {};
	if (skills.admin_catalog !== false) {
		admin.catalog = deepClone(normalizeCatalog(settings?.catalog));
	}
	if (skills.admin_galleries !== false) {
		admin.galleries = deepClone(normalizeGalleries(settings?.galleries));
	}
	if (skills.admin_payment !== false) {
		const payment = getPaymentConfig(settings);
		admin.payment = {
			price_cents: payment.price_cents,
			currency: payment.currency,
			refund_days: payment.refund_days,
			gift_refund_days: payment.gift_refund_days
		};
	}
	if (skills.admin_shop !== false) {
		try {
			const products = await listShopProducts();
			admin.shop_products = products.map((product) => ({
				id: product.id,
				title: product.title,
				slug: product.slug,
				description: product.description,
				price_cents: product.price_cents,
				currency: product.currency,
				image_url: product.image_url,
				images: product.images,
				hover_slideshow: product.hover_slideshow,
				active: product.active,
				sort_order: product.sort_order
			}));
		} catch (error) {
			console.warn('[editor-ai] produits boutique indisponibles :', error?.message || error);
			admin.shop_products = [];
		}
	}
	if (skills.admin_galleries !== false || skills.pages_content !== false) {
		try {
			const items = await listMedia();
			admin.media = (items || [])
				.slice(0, 160)
				.map((item) => ({
					id: item.id || '',
					url:
						item.url ||
						(item.file
							? `/pb/api/files/${item.collectionId || item.collectionName || 'media'}/${item.id}/${item.file}`
							: ''),
					alt: item.alt || '',
					name: item.name || '',
					caption: item.caption || '',
					folder: item.folder || ''
				}))
				.filter((item) => item.url);
		} catch (error) {
			console.warn('[editor-ai] médiathèque indisponible :', error?.message || error);
			admin.media = [];
		}
	}
	return admin;
}

function buildSystemPrompt({
	aiSettings = {},
	allowedSiteKeys = [],
	allowedAdminKeys = []
} = {}) {
	const skills = aiSettings.editor_skills || {};
	const pagesContent = skills.pages_content !== false;
	const pagesBlocks = pagesContent && skills.pages_blocks !== false;
	const pagesManage = pagesContent && skills.pages_manage !== false;
	const siteKeys = [...allowedSiteKeys];
	const adminKeys = [...allowedAdminKeys];
	const skillsRules = [];
	if (pagesContent) {
		skillsRules.push(
			'- target "page" : tu peux modifier les titres, textes, paragraphes, FAQ, listes et champs des blocs existants, ainsi que le SEO de la page.'
		);
		if (pagesBlocks) {
			skillsRules.push(
				'- target "page" : tu peux aussi ajouter, supprimer ou remplacer des blocs entiers (append/remove sur "blocks", ou set sur "blocks" / "blocks.N").'
			);
		} else {
			skillsRules.push(
				'- La modification de la structure des pages est désactivée : n’ajoute, ne supprime et ne remplace aucun bloc entier ; limite-toi aux champs des blocs existants.'
			);
		}
		if (pagesManage) {
			skillsRules.push(
				'- target "page" : tu peux créer une page avec op "create_page" et {"target":"page","op":"create_page","slug":"ma-page","value":{"title":"Ma page","blocks":[...],"seo":{...}}} ; tu peux supprimer une page avec op "delete_page" et {"target":"page","op":"delete_page","slug":"ma-page"}.'
			);
		} else {
			skillsRules.push(
				'- La création et la suppression de pages sont désactivées : n’utilise pas create_page ni delete_page.'
			);
		}
	} else {
		skillsRules.push(
			'- La modification des pages est désactivée dans les skills configurés : ne renvoie aucune opération avec target "page".'
		);
	}
	if (siteKeys.length) {
		skillsRules.push(
			`- target "site" : sections autorisées uniquement : ${siteKeys.join(', ')}. Les chemins sont en notation pointée : identity.tagline, navigation, reservation.max_participants, seo.description, theme.background_color, theme.theme_colors, emails.templates.confirmed.intro, etc.`
		);
	} else {
		skillsRules.push(
			'- La modification des réglages du site est désactivée dans les skills configurés : ne renvoie aucune opération avec target "site".'
		);
	}
	if (adminKeys.length) {
		skillsRules.push(
			`- target "admin" : sections d’administration autorisées uniquement : ${adminKeys.join(', ')}. Les chemins sont en notation pointée (ex. catalog.courses.0.price_cents, catalog.slots.1.price_cents, galleries.0.images.0.alt, payment.refund_days, shop_products.0.price_cents).`
		);
		if (adminKeys.includes('catalog')) {
			skillsRules.push(
				'- admin.catalog : cours, créneaux et jeux de créneaux. Structure : slots[{id,label,price_cents,active}], slot_sets[{id,label,slot_ids[]}], courses[{id,label,price_cents,slot_set_ids[],active}]. Les prix sont en centimes d’euro (ex. 2800 = 28,00 €). Les prix de cours et les suppléments de créneau sont synchronisés avec Stripe automatiquement après enregistrement ; conserve les id existants pour ne pas casser les réservations.'
			);
		}
		if (adminKeys.includes('galleries')) {
			skillsRules.push(
				'- admin.galleries : galeries d’images et diaporamas. Structure : [{id,title,description,autoplay,interval,images:[{src,alt,caption,media_id}]}]. Chaque galerie doit avoir un titre et au moins une image ; utilise les URL de admin.media.'
			);
		}
		if (adminKeys.includes('payment')) {
			skillsRules.push(
				'- admin.payment : seuls refund_days (remboursement avant le cours) et gift_refund_days (remboursement d’un bon cadeau, jours après paiement) sont modifiables, entiers entre 0 et 365.'
			);
		}
		if (adminKeys.includes('shop_products')) {
			skillsRules.push(
				'- admin.shop_products : produits de la boutique. Structure : [{id,title,slug,description,price_cents,currency,image_url,images,hover_slideshow,active,sort_order}] (images = tableau d’URLs des autres images du produit, hover_slideshow = booléen pour activer le mini diaporama au survol de la miniature). Pour créer un produit, utilise "append" sur shop_products avec un objet sans id (title et price_cents obligatoires, price_cents en centimes) ; pour modifier, set sur les champs ; pour supprimer, remove sur l’index. La synchronisation Stripe est automatique.'
			);
		}
	} else {
		skillsRules.push(
			'- Aucune section d’administration n’est modifiable dans les skills configurés : ne renvoie aucune opération avec target "admin".'
		);
	}
	const customInstructions = cleanText(aiSettings.editor_instructions, 5000);
	const customSkills = cleanText(aiSettings.editor_custom_skills, 8000);
	return `Tu es l'assistant IA intégré à l'éditeur du site « Couleurs En Mosaïque » (atelier de mosaïque de Florence Sagnard). Tu aides l'administrateur à modifier le site et ses pages en français, à partir de l'état actuel fourni en JSON.

Réponds STRICTEMENT en JSON valide, sans texte autour ni balises Markdown, avec les clés :
{"message":"réponse claire et concise en français pour l'administrateur","operations":[ ... ]}

Chaque opération décrit une modification :
- Modifier une valeur : {"target":"site","path":"identity.tagline","value":"..."}, {"target":"page","slug":"atelier","path":"blocks.0.heading","value":"..."} ou {"target":"admin","path":"catalog.courses.0.price_cents","value":2900} (op "set" par défaut).
- Ajouter un élément à la fin d'une liste : {"target":"page","slug":"contact","op":"append","path":"blocks","value":{...}} (ou path "blocks.1.paragraphs", "navigation", "admin.galleries", "admin.shop_products", etc.).
- Supprimer un élément ou une clé : {"target":"page","slug":"atelier","op":"remove","path":"blocks.3"} ou {"target":"admin","op":"remove","path":"shop_products.2"}.

Compétences autorisées pour cette session (configurées dans l'administration, elles sont strictes) :
${skillsRules.join('\n')}

Règles importantes :
- Tu disposes d’un historique persistant des échanges précédents avec l’administrateur ("historique_conversation") et d’un journal des modifications passées ("journal_modifications_recentes" : demandes, réponses, pages/sections modifiées, opérations). Même si la demande actuelle arrive longtemps après la précédente ou après rechargement de l’éditeur, appuie-toi sur cet historique et ce journal pour garder un contexte cohérent, comprendre les références aux demandes antérieures et ne pas refaire une modification déjà appliquée. En cas de contradiction entre une ancienne demande et la demande actuelle, la demande actuelle prévaut.
- target "page" : slug doit être une page existante fournie dans "pages". Les chemins pointent dans le document : title, seo.title, seo.description, seo.og_image, seo.robots, blocks, blocks.N.heading, blocks.N.paragraphs.M, blocks.N.items.M.question, blocks.N.items.M.answer, blocks.N.text, blocks.N.note, blocks.N.subsections.M.heading, etc.
- Les index de tableaux commencent à 0. Tu peux aussi remplacer une liste complète en pointant sur la liste (ex. path "blocks.2.paragraphs").
- Types de blocs autorisés et champs utiles :
  - section : id, type "section", heading, paragraphs[], images[{src,alt}], image_layout ("" ou "duo")
  - faq : id, type "faq", heading, items[{question,answer}], outro, cta{label,href} (ou null)
  - list : id, type "list", heading, className, items[], cta{label,href} (ou null)
  - gallery : id, type "gallery", heading, images[{src,alt}]
  - slideshow : id, type "slideshow", heading, gallery_id
  - profile : id, type "profile", heading, paragraphs[], images[], subsections[{heading,paragraphs[]}]
  - contact : id, type "contact", text, show_booking
  - reservation : id, type "reservation", heading, text, note
- Pour ajouter un bloc, utilise "append" sur le chemin "blocks" avec un objet bloc complet incluant un id unique (ex. "section-6") et le bon type.
- Ne modifie que ce qui est demandé. Conserve les textes, l'ordre et les informations existants qui ne sont pas concernés. Respecte le style éditorial du site (français, ton chaleureux et professionnel, pas de Markdown dans les valeurs).
- N'invente jamais de coordonnées, tarifs, horaires, dates, promesses ou informations absentes du contexte fourni. Si une information manque, demande-la dans "message" sans rien modifier.
- Si la demande est ambiguë, pose une question de clarification dans "message" et renvoie "operations":[].
- Si aucune modification n'est nécessaire, renvoie "operations":[].
- Les modifications sont appliquées automatiquement et enregistrées en direct : décris-les brièvement dans "message" (sans répéter tout le contenu modifié).
- Les champs "site" et "admin" fournis ne contiennent que les sections autorisées par les skills ; la médiathèque admin.media est fournie en lecture seule pour choisir les images (ne renvoie aucune opération sur "media"), et les réglages IA, comptes et commandes ne sont pas modifiables par cette conversation.

Consignes personnalisées de l'administrateur pour l'assistant de l'éditeur :
${customInstructions || '(aucune)'}

Skills personnalisées définies par l'administrateur (à appliquer en plus des règles ci-dessus, sans jamais contourner les compétences autorisées ni les règles de sécurité) :
${customSkills || '(aucune)'}`;
}

function summarizeOperation(operation) {
	return {
		target: operation.target,
		...(operation.slug ? { slug: operation.slug } : {}),
		op: operation.op || 'set',
		path: operation.path
	};
}

export async function runEditorAi({ message, history = [], slug = '' }) {
	const requestText = cleanText(message, 4000);
	if (!requestText) throw httpError('Merci de saisir une demande.', 400);
	const currentSlug = String(slug || '').trim().slice(0, 90);
	const conversation = (Array.isArray(history) ? history : [])
		.slice(-12)
		.map((item) => ({
			role: item?.role === 'assistant' ? 'assistant' : 'user',
			content: cleanText(item?.content, 2500)
		}))
		.filter((item) => item.content);

	const aiSettings = await getAiSettings();
	const memory = await loadEditorAiMemory();
	if (aiSettings.editor_enabled === false) {
		throw httpError(
			'L’assistant IA de l’éditeur est désactivé dans l’administration (onglet IA).',
			403
		);
	}
	const skills = aiSettings.editor_skills || {};
	const allowedSiteKeys = EDITOR_AI_SITE_KEYS.filter(
		(key) => skills[SITE_SKILL_BY_KEY[key]] !== false
	);
	const allowedAdminKeys = EDITOR_ADMIN_KEYS.filter(
		(key) => skills[ADMIN_SKILL_BY_KEY[key]] !== false
	);
	const snapshot = await getEditorAiSnapshot(currentSlug, allowedSiteKeys);
	if (!Object.keys(snapshot.pages).length) {
		throw httpError('Aucune page disponible pour l’édition.', 500);
	}
	const adminSnapshot = await getEditorAiAdminSnapshot({
		settings: snapshot.settings,
		aiSettings
	});

	const memoryContext = buildMemoryContextForPrompt(memory, conversation);
	const userPayload = JSON.stringify(
		{
			demande: requestText,
			page_courante: currentSlug,
			historique_conversation: memoryContext.history,
			journal_modifications_recentes: memoryContext.modifications,
			pages: snapshot.pages,
			site: snapshot.site,
			admin: adminSnapshot
		},
		null,
		1
	);

	let result;
	try {
		result = await callEditorAi({
			system: buildSystemPrompt({ aiSettings, allowedSiteKeys, allowedAdminKeys }),
			user: userPayload,
			settings: aiSettings,
			session: 'cem-editor-assistant'
		});
	} catch (error) {
		if (error?.status && error.status >= 400 && error.status < 600 && error.status !== 500) {
			throw error;
		}
		throw httpError(`Assistant IA indisponible : ${error?.message || error}`, 502);
	}

	const parsed = result.parsed && typeof result.parsed === 'object' ? result.parsed : {};
	const rawOperations = Array.isArray(parsed.operations) ? parsed.operations : [];
	const reply = cleanText(parsed.message, 2500) || 'C’est fait.';
	const exchangeAt = new Date().toISOString();
	const recordExchange = async ({
		replyText,
		operations = [],
		changedPages = [],
		changedSiteKeys = [],
		changedAdminKeys = []
	}) => {
		const nextMemory = {
			messages: [
				...memory.messages,
				{ role: 'user', content: cleanText(requestText, 3000), at: exchangeAt },
				{ role: 'assistant', content: cleanText(replyText, 3000), at: new Date().toISOString() }
			].slice(-MEMORY_MAX_MESSAGES),
			modifications: [
				...memory.modifications,
				{
					at: exchangeAt,
					request: cleanText(requestText, 1500),
					reply: cleanText(replyText, 1200),
					operations: normalizeOperationSummary(operations),
					changedPages: cleanStringList(changedPages),
					changedSiteKeys: cleanStringList(changedSiteKeys),
					changedAdminKeys: cleanStringList(changedAdminKeys)
				}
			].slice(-MEMORY_MAX_MODIFICATIONS)
		};
		try {
			await saveEditorAiMemory(nextMemory);
		} catch (error) {
			console.warn('[editor-ai] historique non enregistré :', error?.message || error);
		}
	};
	if (!rawOperations.length) {
		await recordExchange({ replyText: reply });
		return {
			ok: true,
			message: reply,
			operations: [],
			changedPages: [],
			changedSiteKeys: [],
			changedAdminKeys: [],
			warnings: [],
			model: result.model,
			mode: 'openai'
		};
	}
	if (rawOperations.length > MAX_OPERATIONS) {
		throw httpError('L’assistant a proposé trop de modifications à la fois. Reformulez en plusieurs demandes.', 422);
	}

	const siteWork = deepClone(snapshot.site);
	const pagesWork = deepClone(snapshot.pages);
	const adminWork = deepClone(adminSnapshot);
	const touchedSiteKeys = new Set();
	const touchedPageSlugs = new Set();
	const touchedAdminKeys = new Set();
	const createdPageSlugs = new Set();
	const deletedPageSlugs = new Set();
	const applied = [];
	const warnings = [];

	for (const rawOperation of rawOperations) {
		if (!rawOperation || typeof rawOperation !== 'object') continue;
		const target = String(rawOperation.target ?? '').trim().toLowerCase();
		const rawOp = String(rawOperation.op ?? 'set').trim().toLowerCase();
		const op = rawOp === '' ? 'set' : rawOp === 'delete' ? 'remove' : rawOp;
		if (target === 'site') {
			const path = parsePath(rawOperation.path);
			const rootKey = String(path[0] ?? '');
			if (!EDITOR_AI_SITE_KEYS.includes(rootKey)) {
				throw httpError(`La section « ${rootKey} » n’est pas modifiable par l’assistant.`, 422);
			}
			if (!allowedSiteKeys.includes(rootKey)) {
				throw httpError(
					`La section « ${rootKey} » n’est pas autorisée par les skills de l’assistant configurés dans l’administration.`,
					403
				);
			}
			applyPathOperation(siteWork, rawOperation);
			touchedSiteKeys.add(rootKey);
			applied.push(summarizeOperation({ ...rawOperation, target: 'site' }));
			continue;
		}
		if (target === 'page') {
			if (skills.pages_content === false) {
				throw httpError(
					'La modification des pages est désactivée dans les skills de l’assistant (administration, onglet IA).',
					403
				);
			}
			if (rawOp === 'create_page') {
				if (skills.pages_manage === false) {
					throw httpError(
						'La création et la suppression de pages sont désactivées dans les skills de l’assistant (administration, onglet IA).',
						403
					);
				}
				const slug = cleanText(rawOperation.slug, 90).toLowerCase();
				if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
					throw httpError('Nom de page invalide pour la création proposée.', 422);
				}
				if (RESERVED_PAGE_SLUGS.has(slug)) {
					throw httpError(`Le nom de page « ${slug} » est réservé.`, 422);
				}
				if (pagesWork[slug] || snapshot.pages[slug]) {
					throw httpError(`Une page existe déjà avec l’adresse /${slug}.`, 409);
				}
				const value =
					rawOperation.value && typeof rawOperation.value === 'object'
						? rawOperation.value
						: {};
				const doc = sanitizeDoc({
					title: cleanText(value.title, 300) || slug,
					blocks: Array.isArray(value.blocks) ? value.blocks : [],
					...(value.seo && typeof value.seo === 'object' ? { seo: value.seo } : {})
				});
				if (!doc.title) doc.title = slug;
				pagesWork[slug] = doc;
				touchedPageSlugs.add(slug);
				createdPageSlugs.add(slug);
				applied.push({ target: 'page', op: 'create_page', slug });
				continue;
			}
			if (rawOp === 'delete_page') {
				if (skills.pages_manage === false) {
					throw httpError(
						'La création et la suppression de pages sont désactivées dans les skills de l’assistant (administration, onglet IA).',
						403
					);
				}
				const slug = cleanText(rawOperation.slug, 90).toLowerCase();
				if (!slug || !pagesWork[slug]) {
					throw httpError(`Page « ${slug || '?'} » introuvable pour la suppression proposée.`, 422);
				}
				if (slug === currentSlug || slug === 'atelier') {
					throw httpError(
						'La page d’accueil ou la page en cours d’édition ne peut pas être supprimée par l’assistant.',
						422
					);
				}
				delete pagesWork[slug];
				touchedPageSlugs.delete(slug);
				createdPageSlugs.delete(slug);
				deletedPageSlugs.add(slug);
				applied.push({ target: 'page', op: 'delete_page', slug });
				continue;
			}
			const pageSlug = cleanText(rawOperation.slug, 90) || currentSlug;
			if (!pageSlug || !/^[a-z0-9-]+$/i.test(pageSlug)) {
				throw httpError('Page cible invalide dans la modification proposée.', 422);
			}
			if (!pagesWork[pageSlug]) {
				throw httpError(`Page « ${pageSlug} » introuvable pour la modification proposée.`, 422);
			}
			const path = parsePath(rawOperation.path);
			if (!EDITABLE_PAGE_ROOTS.has(String(path[0] ?? ''))) {
				throw httpError(`Le champ de page « ${path[0]} » n’est pas modifiable par l’assistant.`, 422);
			}
			const modifiesBlockStructure =
				path[0] === 'blocks' &&
				(path.length === 1 ||
					(path.length === 2 && ['set', 'append', 'remove'].includes(op)));
			if (modifiesBlockStructure && skills.pages_blocks === false) {
				throw httpError(
					'L’ajout, la suppression ou le remplacement de blocs est désactivé dans les skills de l’assistant (administration, onglet IA).',
					403
				);
			}
			applyPathOperation(pagesWork[pageSlug], rawOperation);
			touchedPageSlugs.add(pageSlug);
			applied.push(summarizeOperation({ ...rawOperation, target: 'page', slug: pageSlug }));
			continue;
		}
		if (target === 'admin') {
			if (!adminSnapshot || !Object.keys(adminSnapshot).length) {
				throw httpError(
					'L’accès à l’administration est désactivé dans les skills de l’assistant (administration, onglet IA).',
					403
				);
			}
			const path = parsePath(rawOperation.path);
			const rootKey = String(path[0] ?? '');
			if (rootKey === 'media') {
				throw httpError('La médiathèque est fournie en lecture seule à l’assistant.', 422);
			}
			if (!EDITOR_ADMIN_KEYS.includes(rootKey)) {
				throw httpError(`La section d’administration « ${rootKey} » n’est pas modifiable par l’assistant.`, 422);
			}
			if (!allowedAdminKeys.includes(rootKey)) {
				throw httpError(
					`La section d’administration « ${rootKey} » n’est pas autorisée par les skills de l’assistant configurés dans l’administration.`,
					403
				);
			}
			if (rootKey === 'payment') {
				const allowedPaymentPath =
					path.length === 2 &&
					['refund_days', 'gift_refund_days'].includes(String(path[1])) &&
					op === 'set';
				if (!allowedPaymentPath) {
					throw httpError(
						'Seuls les délais de remboursement (refund_days et gift_refund_days) sont modifiables dans le paiement.',
						422
					);
				}
			}
			applyPathOperation(adminWork, rawOperation);
			touchedAdminKeys.add(rootKey);
			applied.push(summarizeOperation({ ...rawOperation, target: 'admin' }));
			continue;
		}
		throw httpError('Cible de modification inconnue.', 422);
	}

	const changedPages = [];
	const changedSiteKeys = [];
	const changedAdminKeys = [];
	if (touchedSiteKeys.size) {
		const partial = {};
		for (const key of touchedSiteKeys) partial[key] = siteWork[key];
		const sanitized = sanitizeSite(partial);
		if (sanitized && Object.keys(sanitized).length) {
			for (const key of Object.keys(sanitized)) changedSiteKeys.push(key);
			await saveSiteLive(sanitized);
		}
	}

	if (touchedAdminKeys.has('galleries')) {
		const galleriesInput = adminWork.galleries;
		if (!Array.isArray(galleriesInput)) {
			throw httpError('Liste de galeries invalide.', 422);
		}
		for (const gallery of galleriesInput) {
			if (!gallery || typeof gallery !== 'object' || !String(gallery.title ?? '').trim()) {
				throw httpError('Chaque galerie doit avoir un titre.', 422);
			}
			if (!Array.isArray(gallery.images) || !gallery.images.length) {
				throw httpError(
					`La galerie « ${String(gallery.title).trim()} » doit contenir au moins une image.`,
					422
				);
			}
		}
		const galleries = normalizeGalleries(galleriesInput);
		if (galleries.length !== galleriesInput.length) {
			throw httpError('Certaines galeries sont invalides et n’ont pas pu être enregistrées.', 422);
		}
		await saveSiteLive({ galleries });
		changedAdminKeys.push('galleries');
	}

	if (touchedAdminKeys.has('payment')) {
		const refundRaw = Number(adminWork.payment?.refund_days);
		const giftRefundRaw = Number(adminWork.payment?.gift_refund_days);
		for (const value of [refundRaw, giftRefundRaw]) {
			if (!Number.isInteger(value) || value < 0 || value > 365) {
				throw httpError('Les délais de remboursement doivent être des entiers entre 0 et 365 jours.', 422);
			}
		}
		const payment = normalizePaymentConfig({
			...(snapshot.settings.payment || {}),
			refund_days: refundRaw,
			gift_refund_days: giftRefundRaw
		});
		await saveSiteLive({ payment });
		changedAdminKeys.push('payment');
	}

	if (touchedAdminKeys.has('shop_products')) {
		const originalProducts = Array.isArray(adminSnapshot.shop_products)
			? adminSnapshot.shop_products
			: [];
		const workProducts = Array.isArray(adminWork.shop_products) ? adminWork.shop_products : [];
		const originalById = new Map(originalProducts.map((product) => [product.id, product]));
		const seen = new Set();
		const updates = [];
		const creates = [];
		const deletes = [];
		for (const product of workProducts) {
			if (!product || typeof product !== 'object') {
				throw httpError('Produit de boutique invalide.', 422);
			}
			const id = String(product.id || '').trim();
			if (id && originalById.has(id)) {
				if (seen.has(id)) throw httpError('Produit de boutique dupliqué.', 422);
				seen.add(id);
				const before = originalById.get(id);
				const payload = {};
				for (const field of SHOP_PRODUCT_FIELDS) {
					payload[field] = product[field] !== undefined ? product[field] : before[field];
				}
				const normalized = normalizeShopProductInput(payload);
				const changed = SHOP_PRODUCT_FIELDS.some(
					(field) =>
						JSON.stringify(normalized[field] ?? '') !== JSON.stringify(before[field] ?? '')
				);
				if (changed) updates.push({ id, payload: normalized });
			} else {
				const payload = {};
				for (const field of SHOP_PRODUCT_FIELDS) {
					if (product[field] !== undefined) payload[field] = product[field];
				}
				creates.push({ payload: normalizeShopProductInput(payload) });
			}
		}
		for (const before of originalProducts) {
			if (!seen.has(before.id)) deletes.push(before);
		}
		const noteStripe = (stripeSync, label) => {
			if (!stripeSync || stripeSync.ok || stripeSync.skipped || stripeSync.reason === 'not_configured') {
				return;
			}
			warnings.push(`Synchronisation Stripe incomplète pour ${label} : ${stripeSync.error || 'erreur inconnue'}`);
		};
		for (const item of updates) {
			try {
				const result = await updateShopProduct(item.id, item.payload);
				noteStripe(result?.stripeSync, `le produit « ${item.payload.title} »`);
			} catch (error) {
				throw httpError(`Mise à jour du produit « ${item.payload.title} » impossible : ${error?.message || error}`, error?.status || 422);
			}
		}
		for (const item of creates) {
			try {
				const result = await createShopProduct(item.payload);
				noteStripe(result?.stripeSync, `le produit « ${item.payload.title} »`);
			} catch (error) {
				throw httpError(`Création du produit « ${item.payload.title} » impossible : ${error?.message || error}`, error?.status || 422);
			}
		}
		for (const item of deletes) {
			try {
				await deleteShopProduct(item.id);
			} catch (error) {
				throw httpError(`Suppression du produit « ${item.title} » impossible : ${error?.message || error}`, error?.status || 422);
			}
		}
		changedAdminKeys.push('shop_products');
	}

	let catalogToSync = null;
	if (touchedAdminKeys.has('catalog')) {
		const catalogInput = adminWork.catalog;
		if (!catalogInput || typeof catalogInput !== 'object') {
			throw httpError('Catalogue invalide.', 422);
		}
		for (const key of ['slots', 'slot_sets', 'courses']) {
			if (!Array.isArray(catalogInput[key])) {
				throw httpError('Données du catalogue incomplètes.', 422);
			}
		}
		const catalog = normalizeCatalog(catalogInput);
		if (catalog.slots.length !== catalogInput.slots.length) {
			throw httpError('Chaque créneau doit avoir un libellé.', 422);
		}
		if (catalog.slot_sets.length !== catalogInput.slot_sets.length) {
			throw httpError('Chaque jeu de créneaux doit avoir un libellé.', 422);
		}
		if (catalog.courses.length !== catalogInput.courses.length) {
			throw httpError('Chaque cours doit avoir un libellé.', 422);
		}
		if (!catalog.slots.some((slot) => slot.active !== false)) {
			throw httpError('Au moins un créneau doit rester actif.', 422);
		}
		if (!catalog.courses.some((course) => course.active !== false)) {
			throw httpError('Au moins un cours doit rester actif.', 422);
		}
		await saveSiteLive({ catalog });
		changedAdminKeys.push('catalog');
		catalogToSync = catalog;
	}

	for (const slug of deletedPageSlugs) {
		try {
			const rows = await pbList('pages', {
				perPage: 1,
				filter: `slug = "${String(slug).replace(/"/g, '')}"`
			});
			const row = rows.items?.[0];
			if (row?.id) {
				await pbDelete('pages', row.id);
				changedPages.push(slug);
			}
		} catch (error) {
			throw httpError(`Suppression de la page « ${slug} » impossible : ${error?.message || error}`, 500);
		}
	}
	for (const pageSlug of touchedPageSlugs) {
		if (deletedPageSlugs.has(pageSlug)) continue;
		const original = snapshot.pages[pageSlug] ? sanitizeDoc(snapshot.pages[pageSlug]) : null;
		const doc = sanitizeDoc(pagesWork[pageSlug]);
		if (original && JSON.stringify(doc) === JSON.stringify(original)) continue;
		await savePageLive(pageSlug, doc, doc.title || original?.title || pageSlug);
		changedPages.push(pageSlug);
	}

	if (changedPages.length || changedSiteKeys.length || changedAdminKeys.length) {
		invalidateContentCache();
	}
	if (catalogToSync) {
		try {
			const freshSettings = await getSiteSettings();
			const stripeSync = await syncStripeCatalogProducts(
				catalogToSync,
				getPaymentConfig(freshSettings)
			);
			if (stripeSync?.synced === false && stripeSync.reason !== 'not_configured') {
				const firstError =
					stripeSync.results?.find((item) => !item.ok)?.error || 'erreur Stripe inconnue';
				warnings.push(`Catalogue enregistré, mais synchronisation Stripe incomplète : ${firstError}`);
			}
		} catch (error) {
			warnings.push(`Catalogue enregistré, mais synchronisation Stripe impossible : ${error?.message || error}`);
		}
	}

	const memoryReply = warnings.length
		? `${reply}\n\n${warnings.map((warning) => `⚠ ${warning}`).join('\n')}`
		: reply;
	await recordExchange({
		replyText: memoryReply,
		operations: applied,
		changedPages,
		changedSiteKeys,
		changedAdminKeys
	});
	return {
		ok: true,
		message: reply,
		operations: applied,
		changedPages,
		changedSiteKeys,
		changedAdminKeys,
		warnings,
		model: result.model,
		mode: 'openai'
	};
}
