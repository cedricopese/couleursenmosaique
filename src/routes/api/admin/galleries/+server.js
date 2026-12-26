import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbCreate, pbList, pbUpdate } from '$server/pb.js';
import { getGalleries, invalidateContentCache } from '$server/content.js';
import { normalizeGalleries } from '$lib/galleries.js';

export async function GET() {
	try {
		const galleries = await getGalleries();
		return json({ ok: true, galleries });
	} catch (error) {
		return apiError(error);
	}
}

async function saveGalleries(request) {
	const body = await request.json().catch(() => null);
	if (!body || typeof body !== 'object') {
		return json({ message: 'Requête invalide.' }, { status: 400 });
	}
	const source = Array.isArray(body.galleries) ? body.galleries : body;
	if (!Array.isArray(source)) {
		return json({ message: 'Liste de galeries invalide.' }, { status: 400 });
	}
	for (const item of source) {
		if (!item || typeof item !== 'object') {
			return json({ message: 'Galerie invalide.' }, { status: 400 });
		}
		if (!String(item.title ?? '').trim()) {
			return json({ message: 'Chaque galerie doit avoir un titre.' }, { status: 400 });
		}
		if (!Array.isArray(item.images) || !item.images.length) {
			return json(
				{ message: `La galerie « ${String(item.title).trim()} » doit contenir au moins une image.` },
				{ status: 400 }
			);
		}
	}
	const galleries = normalizeGalleries(source);
	const rows = await pbList('site_data', { perPage: 1, filter: 'key = "galleries"' });
	const row = rows.items?.[0] || null;
	if (row) {
		await pbUpdate('site_data', row.id, { key: 'galleries', published: galleries });
	} else {
		await pbCreate('site_data', { key: 'galleries', published: galleries });
	}
	invalidateContentCache();
	return json({ ok: true, galleries });
}

export async function PUT({ request }) {
	try {
		return await saveGalleries(request);
	} catch (error) {
		return apiError(error);
	}
}

export async function PATCH({ request }) {
	try {
		return await saveGalleries(request);
	} catch (error) {
		return apiError(error);
	}
}
