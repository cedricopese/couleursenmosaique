import { pbCreate, pbGetOne, pbList, pbUpdate } from './pb.js';
import { invalidateContentCache } from './content.js';
import { normalizeAchievements } from '$lib/achievements.js';

const KEY = 'achievements';

function cleanText(value, max = 300) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function todayIso() {
	return new Date().toISOString().slice(0, 10);
}

function mediaUrl(record) {
	if (!record) return '';
	if (record.url) return record.url;
	if (record.file) {
		return `/pb/api/files/${record.collectionId || record.collectionName || 'media'}/${record.id}/${record.file}`;
	}
	return '';
}

async function findRow() {
	const rows = await pbList('site_data', {
		perPage: 1,
		filter: `key = "${KEY}"`
	});
	return rows?.items?.[0] || null;
}

export async function getAchievements() {
	try {
		const row = await findRow();
		return normalizeAchievements(row?.published);
	} catch (error) {
		console.warn('[réalisations] lecture impossible :', error?.message || error);
		return normalizeAchievements(null);
	}
}

export async function saveAchievements(input) {
	const normalized = normalizeAchievements(input);
	const row = await findRow();
	if (row) {
		await pbUpdate('site_data', row.id, { key: KEY, published: normalized });
	} else {
		await pbCreate('site_data', { key: KEY, published: normalized });
	}
	invalidateContentCache();
	return normalized;
}

export async function removeMediaAchievements(mediaId = '') {
	const id = cleanText(mediaId, 100);
	if (!id) return null;
	const current = await getAchievements();
	const next = current.items.filter(
		(item) => !(item.kind !== 'gallery' && (String(item.media_id || '') === id || item.id === `media-${id}`))
	);
	if (next.length === current.items.length) return current;
	return saveAchievements({ ...current, items: next });
}

export async function toggleMediaAchievement({ media_id = '', enabled = false } = {}) {
	const id = cleanText(media_id, 100);
	if (!id) {
		const error = new Error('Image introuvable.');
		error.status = 404;
		throw error;
	}
	const record = await pbGetOne('media', id).catch((error) => {
		if (error?.status === 404) return null;
		throw error;
	});
	if (!record) {
		const error = new Error('Image introuvable.');
		error.status = 404;
		throw error;
	}
	const current = await getAchievements();
	const itemId = `media-${id}`;
	const existing = current.items.find(
		(item) => item.id === itemId || (item.kind !== 'gallery' && item.media_id === id)
	);
	let items = current.items;
	if (enabled) {
		if (!existing) {
			const src = mediaUrl(record);
			if (!src) {
				const error = new Error('Média sans fichier exploitable.');
				error.status = 400;
				throw error;
			}
			const mime = String(record.mime || '').toLowerCase();
			const kind = mime.startsWith('video/') ? 'video' : 'image';
			items = [
				...items,
				{
					id: itemId,
					kind,
					media_id: id,
					src,
					title: cleanText(record.alt || record.name || 'Réalisation', 300),
					date: todayIso(),
					description: cleanText(record.caption, 2000)
				}
			];
		}
	} else {
		items = items.filter(
			(item) => !(item.id === itemId || (item.kind !== 'gallery' && item.media_id === id))
		);
	}
	const achievements = await saveAchievements({ ...current, items });
	return {
		achievements,
		enabled: Boolean(enabled),
		item: achievements.items.find((item) => item.id === itemId) || null
	};
}

/**
 * Synchronise les éléments de la grille Réalisations avec les galeries
 * (`in_achievements`). Ajoute en fin de grille les nouvelles galeries cochées,
 * retire celles décochées ou supprimées et met à jour titre/date/description.
 */
export async function syncGalleryAchievements(nextGalleries = [], previousGalleries = []) {
	const current = await getAchievements();
	const nextIds = new Set(nextGalleries.map((gallery) => String(gallery.id)));
	const removedIds = new Set(
		previousGalleries
			.map((gallery) => String(gallery.id))
			.filter((id) => id && !nextIds.has(id))
	);
	let items = current.items.filter((item) => {
		if (item.kind !== 'gallery') return true;
		if (item.gallery_id && removedIds.has(String(item.gallery_id))) return false;
		return true;
	});
	for (const gallery of nextGalleries) {
		const galleryId = String(gallery.id);
		const itemId = `gallery-${galleryId}`;
		const index = items.findIndex(
			(item) => item.kind === 'gallery' && (item.id === itemId || String(item.gallery_id) === galleryId)
		);
		if (!gallery.in_achievements) {
			if (index >= 0) items = items.filter((_, itemIndex) => itemIndex !== index);
			continue;
		}
		const existing = index >= 0 ? items[index] : null;
		const entry = {
			id: existing?.id || itemId,
			kind: 'gallery',
			gallery_id: galleryId,
			src: gallery.images?.[0]?.src || existing?.src || '',
			title: cleanText(gallery.achievement_title || existing?.title || gallery.title || 'Galerie', 300),
			date: cleanText(gallery.achievement_date || existing?.date || todayIso(), 30),
			description: cleanText(gallery.description || existing?.description || '', 2000)
		};
		if (index >= 0) {
			items = items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...entry } : item));
		} else {
			items = [...items, entry];
		}
	}
	const changed = JSON.stringify(items) !== JSON.stringify(current.items);
	if (!changed) return current;
	return saveAchievements({ ...current, items });
}
