import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbCreate, pbList, pbUpdate } from '$server/pb.js';
import { getCatalog, getSiteSettings, invalidateContentCache } from '$server/content.js';
import { getPaymentConfig, syncStripeCatalogProducts } from '$server/payments.js';
import { normalizeCatalog } from '$lib/catalog.js';

function readCatalogInput(body) {
	if (!body || typeof body !== 'object') return null;
	const source = body.catalog && typeof body.catalog === 'object' ? body.catalog : body;
	if (!source || typeof source !== 'object') return null;
	return source;
}

function validateCatalogSource(source) {
	for (const key of ['slots', 'slot_sets', 'courses']) {
		if (!Array.isArray(source[key])) {
			return 'Données du catalogue incomplètes.';
		}
	}
	if (!source.slots.length) return 'Ajoutez au moins un créneau.';
	if (!source.courses.length) return 'Ajoutez au moins un cours.';
	const hasEmptyLabel = (items) =>
		items.some((item) => !item || typeof item !== 'object' || !String(item.label ?? '').trim());
	if (hasEmptyLabel(source.slots)) return 'Chaque créneau doit avoir un libellé.';
	if (hasEmptyLabel(source.slot_sets)) return 'Chaque jeu de créneaux doit avoir un libellé.';
	if (hasEmptyLabel(source.courses)) return 'Chaque cours doit avoir un libellé.';
	const slotIds = new Set(source.slots.map((slot) => String(slot.id || '').trim()).filter(Boolean));
	for (const set of source.slot_sets) {
		const slotIdsForSet = Array.isArray(set.slot_ids) ? set.slot_ids : [];
		if (!slotIdsForSet.length) return `Le jeu de créneaux « ${set.label} » ne contient aucun créneau.`;
		if (slotIdsForSet.some((id) => !slotIds.has(String(id || '').trim()))) {
			return `Le jeu de créneaux « ${set.label} » référence un créneau introuvable.`;
		}
	}
	const catalog = normalizeCatalog(source);
	if (!catalog.slots.some((slot) => slot.active !== false)) {
		return 'Au moins un créneau doit être actif.';
	}
	if (!catalog.courses.some((course) => course.active !== false)) {
		return 'Au moins un cours doit être actif.';
	}
	return catalog;
}

export async function GET() {
	try {
		const catalog = await getCatalog();
		return json({ ok: true, catalog });
	} catch (error) {
		return apiError(error);
	}
}

async function saveCatalog(request) {
	const body = await request.json().catch(() => null);
	const source = readCatalogInput(body);
	if (!source) return json({ message: 'Requête invalide.' }, { status: 400 });
	const result = validateCatalogSource(source);
	if (typeof result === 'string') {
		return json({ message: result }, { status: 400 });
	}
	const catalog = result;
	const rows = await pbList('site_data', { perPage: 1, filter: 'key = "catalog"' });
	const row = rows.items?.[0] || null;
	if (row) {
		await pbUpdate('site_data', row.id, { key: 'catalog', published: catalog });
	} else {
		await pbCreate('site_data', { key: 'catalog', published: catalog });
	}
	invalidateContentCache();

	let stripeSync = null;
	try {
		const settings = await getSiteSettings();
		stripeSync = await syncStripeCatalogProducts(catalog, getPaymentConfig(settings));
	} catch (error) {
		console.warn('[catalogue] synchronisation Stripe impossible :', error?.message || error);
		stripeSync = { synced: false, reason: 'error', results: [] };
	}

	return json({ ok: true, catalog, stripeSync });
}

export async function PUT({ request }) {
	try {
		return await saveCatalog(request);
	} catch (error) {
		return apiError(error);
	}
}

export async function PATCH({ request }) {
	try {
		return await saveCatalog(request);
	} catch (error) {
		return apiError(error);
	}
}
