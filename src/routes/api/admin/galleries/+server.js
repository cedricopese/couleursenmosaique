import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbCreate, pbList, pbUpdate } from '$server/pb.js';
import { getGalleries, invalidateContentCache } from '$server/content.js';
import { getAchievements, syncGalleryAchievements } from '$server/achievements.js';
import { normalizeGalleries } from '$lib/galleries.js';

async function galleriesWithFlags() {
	const [galleries, achievements] = await Promise.all([getGalleries(), getAchievements()]);
	const showcaseIds = new Set(
		achievements.items
			.filter((item) => item.kind === 'gallery' && item.gallery_id)
			.map((item) => item.gallery_id)
	);
	return normalizeGalleries(galleries).map((gallery) => ({
		...gallery,
		in_achievements: showcaseIds.has(gallery.id) || Boolean(gallery.in_achievements)
	}));
}

export async function GET() {
	try {
		const galleries = await galleriesWithFlags();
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
	const previousGalleries = normalizeGalleries(await getGalleries());
	const galleries = normalizeGalleries(source);
	const rows = await pbList('site_data', { perPage: 1, filter: 'key = "galleries"' });
	const row = rows.items?.[0] || null;
	if (row) {
		await pbUpdate('site_data', row.id, { key: 'galleries', published: galleries });
	} else {
		await pbCreate('site_data', { key: 'galleries', published: galleries });
	}
	invalidateContentCache();
	const achievements = await syncGalleryAchievements(galleries, previousGalleries);
	const showcaseIds = new Set(
		achievements.items
			.filter((item) => item.kind === 'gallery' && item.gallery_id)
			.map((item) => item.gallery_id)
	);
	return json({
		ok: true,
		galleries: galleries.map((gallery) => ({
			...gallery,
			in_achievements: showcaseIds.has(gallery.id)
		})),
		achievements
	});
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
