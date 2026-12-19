import { pbList, pbCreate, pbUpdate, pbDelete, pbGetOne } from './pb.js';
import { PAGES } from '../../../scripts/content-data.mjs';
import { DEFAULT_SETTINGS, mergeSettings } from '$lib/settings-defaults.js';

const PAGES_FALLBACK = new Map(PAGES.map((page) => [page.slug, page.doc]));

let cache = null;
let cacheTime = 0;
const CACHE_TTL = 4000;

export function invalidateContentCache() {
	cache = null;
	cacheTime = 0;
}

function deepMerge(base, patch) {
	if (Array.isArray(patch)) return patch;
	if (patch && typeof patch === 'object' && !Array.isArray(patch)) {
		const out = { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}) };
		for (const [key, value] of Object.entries(patch)) {
			out[key] = deepMerge(out[key], value);
		}
		return out;
	}
	return patch === undefined ? base : patch;
}

async function loadAllData() {
	if (cache && Date.now() - cacheTime < CACHE_TTL) return cache;

	const result = {
		site: structuredClone(DEFAULT_SETTINGS),
		siteDrafts: {},
		pages: new Map(),
		pageRecords: []
	};

	try {
		const [siteRows, pageRows] = await Promise.all([
			pbList('site_data', { perPage: 100 }),
			pbList('pages', { perPage: 100, sort: 'created' })
		]);

		for (const row of siteRows.items) {
			const value = row.published ?? row.draft;
			if (value !== null && value !== undefined) {
				result.site[row.key] = deepMerge(result.site[row.key], value);
			}
			if (row.draft !== null && row.draft !== undefined) {
				result.siteDrafts[row.key] = row.draft;
			}
		}

		for (const row of pageRows.items) {
			const published = row.published || row.draft || PAGES_FALLBACK.get(row.slug) || null;
			const entry = {
				id: row.id,
				slug: row.slug,
				title: row.title,
				published,
				draft: row.draft || null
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
				published: page.doc,
				draft: null
			});
		}
	}

	cache = result;
	cacheTime = Date.now();
	return result;
}

export async function getSiteSettings() {
	const data = await loadAllData();
	return mergeSettings(DEFAULT_SETTINGS, data.site);
}

export async function getSiteDrafts() {
	const data = await loadAllData();
	return data.siteDrafts;
}

export async function getPage(slug) {
	const data = await loadAllData();
	const page = data.pages.get(slug);
	if (!page) return null;
	const doc = structuredClone(page.published || page.draft || { title: page.title, blocks: [] });
	return {
		slug: page.slug,
		title: doc.title || page.title,
		doc,
		hasDraft: Boolean(page.draft)
	};
}

export async function listPages() {
	const data = await loadAllData();
	return Array.from(data.pages.values()).map((page) => ({
		slug: page.slug,
		title: page.title,
		noindex: page.published?.seo?.robots === 'noindex'
	}));
}

export async function getEditorState(slug) {
	const pageRecord = await pbList('pages', { perPage: 1, filter: `slug = "${slug.replace(/"/g, '')}"` });
	const row = pageRecord.items[0] || null;
	const siteRows = await pbList('site_data', { perPage: 100 });
	const site = {};
	for (const item of siteRows.items) {
		site[item.key] = item.draft ?? item.published ?? null;
	}
	return {
		page: row
			? {
					id: row.id,
					slug: row.slug,
					title: row.title,
					published: row.published,
					draft: row.draft
				}
			: null,
		site
	};
}

export async function savePageDraft(slug, doc, title = null) {
	const existing = await pbList('pages', { perPage: 1, filter: `slug = "${slug.replace(/"/g, '')}"` });
	const row = existing.items[0];
	if (!row) {
		const created = await pbCreate('pages', {
			slug,
			title: title || doc?.title || slug,
			published: doc,
			draft: null
		});
		return created.id;
	}
	// Le titre de la page publiée n'est jamais modifié par un brouillon.
	await pbUpdate('pages', row.id, { draft: doc });
	return row.id;
}

export async function publishPage(slug, doc, title = null) {
	const existing = await pbList('pages', { perPage: 1, filter: `slug = "${slug.replace(/"/g, '')}"` });
	const row = existing.items[0];
	if (!row) {
		const created = await pbCreate('pages', {
			slug,
			title: title || doc?.title || slug,
			published: doc,
			draft: null
		});
		return created.id;
	}
	await pbUpdate('pages', row.id, {
		...(title ? { title } : {}),
		published: doc,
		draft: null
	});
	return row.id;
}

export async function saveSiteDrafts(values) {
	const existing = await pbList('site_data', { perPage: 100 });
	const byKey = new Map(existing.items.map((item) => [item.key, item]));
	for (const [key, value] of Object.entries(values || {})) {
		if (byKey.has(key)) {
			await pbUpdate('site_data', byKey.get(key).id, { draft: value });
		} else {
			await pbCreate('site_data', { key, published: value, draft: null });
		}
	}
}

export async function publishSite(values) {
	const existing = await pbList('site_data', { perPage: 100 });
	const byKey = new Map(existing.items.map((item) => [item.key, item]));
	for (const [key, value] of Object.entries(values || {})) {
		if (byKey.has(key)) {
			await pbUpdate('site_data', byKey.get(key).id, { published: value, draft: null });
		} else {
			await pbCreate('site_data', { key, published: value, draft: null });
		}
	}
}

export async function listMedia() {
	const data = await pbList('media', { perPage: 200, sort: '-created' });
	return data.items;
}

export async function getPageRecordById(id) {
	return pbGetOne('pages', id);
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
