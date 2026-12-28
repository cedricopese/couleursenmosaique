import { pbList, pbCreate, pbUpdate, pbDelete } from './pb.js';
import { PAGES } from '../../../scripts/content-data.mjs';
import { DEFAULT_SETTINGS, mergeSettings } from '$lib/settings-defaults.js';
import { DEFAULT_AI_SETTINGS, sanitizeAiSettings } from '$lib/ai-settings.js';
import { normalizeCatalog } from '$lib/catalog.js';
import { normalizeGalleries } from '$lib/galleries.js';
import { normalizeAchievements } from '$lib/achievements.js';

const PAGES_FALLBACK = new Map(PAGES.map((page) => [page.slug, page.doc]));

let cache = null;
let cacheTime = 0;
const CACHE_TTL = 4000;

// Identifiants PocketBase mémorisés pour éviter une requête de recherche à
// chaque enregistrement en direct (les collections sont stables).
const recordIds = {
	site: new Map(),
	pages: new Map()
};

export function invalidateContentCache() {
	cache = null;
	cacheTime = 0;
}

function deepMerge(base, patch) {
	if (Array.isArray(patch)) return structuredClone(patch);
	if (patch && typeof patch === 'object' && !Array.isArray(patch)) {
		const out = { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}) };
		for (const [key, value] of Object.entries(patch)) {
			out[key] = deepMerge(out[key], value);
		}
		return out;
	}
	return patch === undefined ? structuredClone(base) : structuredClone(patch);
}

/**
 * Valeur effective d'une clé de réglage site : réglages par défaut fusionnés
 * avec la valeur enregistrée dans PocketBase (utilisée côté serveur, pour
 * l'état de l'éditeur et pour les événements temps réel).
 */
export function effectiveSiteValue(key, value) {
	const base = DEFAULT_SETTINGS[key];
	if (key === 'catalog') {
		return normalizeCatalog(value === null || value === undefined ? base : value);
	}
	if (key === 'galleries') {
		return normalizeGalleries(value === null || value === undefined ? base : value);
	}
	if (key === 'achievements') {
		return normalizeAchievements(value === null || value === undefined ? base : value);
	}
	if (value === null || value === undefined) {
		return base === undefined ? null : structuredClone(base);
	}
	if (base === undefined) return structuredClone(value);
	let patch = value;
	// Compatibilité : les anciens thèmes stockaient l'arrondi des boutons dans
	// `radius` (chaîne "8px") sans clé `button_radius`.
	if (
		key === 'theme' &&
		value &&
		typeof value === 'object' &&
		!Array.isArray(value) &&
		!('button_radius' in value)
	) {
		const legacyRadius = Number.parseFloat(String(value.radius ?? '').trim());
		if (Number.isFinite(legacyRadius)) {
			patch = { ...value, button_radius: Math.max(0, Math.min(200, legacyRadius)) };
		}
	}
	return deepMerge(base, patch);
}

async function loadAllData() {
	if (cache && Date.now() - cacheTime < CACHE_TTL) return cache;

	const result = {
		site: structuredClone(DEFAULT_SETTINGS),
		ai: structuredClone(DEFAULT_AI_SETTINGS),
		pages: new Map(),
		pageRecords: []
	};

	try {
		const [siteRows, pageRows] = await Promise.all([
			pbList('site_data', { perPage: 100 }),
			pbList('pages', { perPage: 100, sort: 'created' })
		]);

		for (const row of siteRows.items) {
			recordIds.site.set(row.key, row.id);
			// La configuration de l'IA, la sécurité, les comptes administrateurs, les
			// autorisations des rôles et la mémoire de l'assistant de l'éditeur restent privés.
			if (
				row.key === 'admin_mfa' ||
				row.key === 'admin_users' ||
				row.key === 'role_permissions' ||
				row.key === 'editor_ai_history'
			) {
				continue;
			}
			if (row.key === 'ai') {
				const value = row.published ?? null;
				if (value !== null && value !== undefined) {
					result.ai = sanitizeAiSettings(value);
				}
				continue;
			}
			const value = row.published ?? null;
			if (value !== null && value !== undefined) {
				result.site[row.key] = effectiveSiteValue(row.key, value);
			}
		}

		for (const row of pageRows.items) {
			recordIds.pages.set(row.slug, row.id);
			const doc = row.published || PAGES_FALLBACK.get(row.slug) || null;
			const entry = {
				id: row.id,
				slug: row.slug,
				title: row.title || doc?.title || row.slug,
				doc
			};
			result.pages.set(row.slug, entry);
			result.pageRecords.push(entry);
		}
	} catch (error) {
		console.warn('[content] PocketBase indisponible, contenus de secours utilisés :', error?.message || error);
	}

	for (const page of PAGES) {
		if (!result.pages.has(page.slug)) {
			result.pages.set(page.slug, {
				id: null,
				slug: page.slug,
				title: page.title,
				doc: page.doc
			});
		}
	}

	cache = result;
	cacheTime = Date.now();
	return result;
}

export async function getSiteSettings() {
	const data = await loadAllData();
	const settings = mergeSettings(DEFAULT_SETTINGS, data.site);
	settings.catalog = normalizeCatalog(settings.catalog);
	settings.galleries = normalizeGalleries(settings.galleries);
	settings.achievements = normalizeAchievements(settings.achievements);
	return settings;
}

export async function getCatalog() {
	const settings = await getSiteSettings();
	return settings.catalog;
}

export async function getGalleries() {
	const settings = await getSiteSettings();
	return settings.galleries;
}

export async function getAiSettings() {
	const data = await loadAllData();
	return structuredClone(data.ai || DEFAULT_AI_SETTINGS);
}

export async function getPage(slug) {
	const data = await loadAllData();
	const page = data.pages.get(slug);
	if (!page) return null;
	const doc = structuredClone(page.doc || { title: page.title, blocks: [] });
	return {
		slug: page.slug,
		title: doc.title || page.title,
		doc
	};
}

export async function listPages() {
	const data = await loadAllData();
	return Array.from(data.pages.values()).map((page) => ({
		slug: page.slug,
		title: page.doc?.title || page.title || page.slug,
		noindex: page.doc?.seo?.robots === 'noindex'
	}));
}

export async function getEditorState(slug) {
	const pageRecord = await pbList('pages', {
		perPage: 1,
		filter: `slug = "${String(slug).replace(/"/g, '')}"`
	});
	const row = pageRecord.items[0] || null;
	if (row) recordIds.pages.set(row.slug, row.id);
	const siteRows = await pbList('site_data', { perPage: 100 });
	const site = {};
	for (const item of siteRows.items) {
		recordIds.site.set(item.key, item.id);
		if (
			item.key === 'ai' ||
			item.key === 'admin_mfa' ||
			item.key === 'admin_users' ||
			item.key === 'role_permissions' ||
			item.key === 'editor_ai_history'
		) {
			continue;
		}
		site[item.key] = effectiveSiteValue(item.key, item.published ?? null);
	}
	return {
		page: row
			? {
					id: row.id,
					slug: row.slug,
					title: row.title || row.published?.title || row.slug,
					published: row.published ?? null
				}
			: null,
		site
	};
}

/**
 * Enregistrement en direct d'une page : la version `published` est mise à jour
 * immédiatement (plus de brouillon) et PocketBase Realtime diffuse la modification.
 */
export async function savePageLive(slug, doc, title = null) {
	const cleanSlug = String(slug || '').replace(/"/g, '');
	let id = recordIds.pages.get(slug);
	if (id) {
		try {
			const record = await pbUpdate('pages', id, {
				...(title || doc?.title ? { title: title || doc.title } : {}),
				published: doc
			});
			return record;
		} catch (error) {
			if (error?.status !== 404) throw error;
			recordIds.pages.delete(slug);
		}
	}
	const existing = await pbList('pages', { perPage: 1, filter: `slug = "${cleanSlug}"` });
	const row = existing.items[0];
	if (row) {
		recordIds.pages.set(slug, row.id);
		return pbUpdate('pages', row.id, {
			...(title || doc?.title ? { title: title || doc.title } : {}),
			published: doc
		});
	}
	const created = await pbCreate('pages', {
		slug,
		title: title || doc?.title || slug,
		published: doc
	});
	recordIds.pages.set(slug, created.id);
	return created;
}

async function saveSiteRowLive(key, value) {
	let id = recordIds.site.get(key);
	if (id) {
		try {
			return await pbUpdate('site_data', id, { published: value });
		} catch (error) {
			if (error?.status !== 404) throw error;
			recordIds.site.delete(key);
		}
	}
	const cleanKey = String(key).replace(/"/g, '');
	const existing = await pbList('site_data', { perPage: 1, filter: `key = "${cleanKey}"` });
	const row = existing.items[0];
	if (row) {
		recordIds.site.set(key, row.id);
		return pbUpdate('site_data', row.id, { published: value });
	}
	const created = await pbCreate('site_data', { key, published: value });
	recordIds.site.set(key, created.id);
	return created;
}

/**
 * Enregistrement en direct des réglages du site (uniquement les clés fournies).
 * Chaque clé modifiée est écrite immédiatement dans `published`.
 */
export async function saveSiteLive(values) {
	const entries = Object.entries(values || {});
	if (!entries.length) return [];
	return Promise.all(entries.map(([key, value]) => saveSiteRowLive(key, value)));
}

export async function listMedia() {
	const data = await pbList('media', { perPage: 200, sort: '-created' });
	return data.items;
}

/* Thèmes visuels enregistrés */
export async function listSavedThemes() {
	const res = await pbList('site_themes', { perPage: 200, sort: '-updated' });
	return (res.items || []).map((item) => ({
		id: item.id,
		name: item.name,
		value: item.value || {},
		created: item.created,
		updated: item.updated
	}));
}

export async function saveSavedTheme(name, theme) {
	const cleanName = String(name || '').trim().slice(0, 120);
	if (!cleanName) {
		const error = new Error('Le nom du thème est requis.');
		error.status = 400;
		throw error;
	}
	const existing = await pbList('site_themes', { perPage: 200 });
	const found = (existing.items || []).find(
		(item) => item.name.trim().toLowerCase() === cleanName.toLowerCase()
	);
	if (found) {
		await pbUpdate('site_themes', found.id, { name: cleanName, value: theme });
		return { ...found, name: cleanName, value: theme };
	}
	const created = await pbCreate('site_themes', { name: cleanName, value: theme });
	return created;
}

export async function removeSavedTheme(id) {
	await pbDelete('site_themes', id);
}
