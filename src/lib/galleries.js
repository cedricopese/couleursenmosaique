/**
 * Galeries d'images et diaporamas (partagé admin, site et serveur).
 * Les galeries sont stockées dans `site_data.galleries` et diffusées en direct.
 */

function cleanText(value, max = 300) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function cleanImageUrl(value) {
	const url = cleanText(value, 1200);
	if (!url) return '';
	if (/^(https?:\/\/|\/)/i.test(url)) return url;
	return '';
}

function slugify(value, fallback = 'galerie') {
	const slug = String(value ?? '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
	return slug || fallback;
}

function uniqueId(base, used) {
	const root = slugify(base, 'galerie');
	let candidate = root;
	let counter = 2;
	while (used.has(candidate)) {
		candidate = `${root}-${counter}`;
		counter += 1;
	}
	used.add(candidate);
	return candidate;
}

export function normalizeGalleries(input) {
	const list = Array.isArray(input) ? input : [];
	const used = new Set();
	const galleries = [];
	for (const item of list.slice(0, 100)) {
		if (!item || typeof item !== 'object') continue;
		const title = cleanText(item.title || item.label || item.name, 200);
		if (!title) continue;
		const id = uniqueId(cleanText(item.id, 80) || title, used);
		const rawImages = Array.isArray(item.images) ? item.images : [];
		const images = [];
		for (const raw of rawImages.slice(0, 120)) {
			if (!raw || typeof raw !== 'object') continue;
			const src = cleanImageUrl(raw.src || raw.url);
			if (!src) continue;
			images.push({
				src,
				alt: cleanText(raw.alt, 300),
				caption: cleanText(raw.caption, 500),
				media_id: cleanText(raw.media_id || raw.id, 80)
			});
		}
		const intervalRaw = Number(item.interval);
		const interval = Number.isFinite(intervalRaw)
			? Math.max(1.5, Math.min(20, intervalRaw))
			: 2.5;
		const durationRaw = Number(item.transition_duration ?? item.speed);
		const transitionDuration = Number.isFinite(durationRaw)
			? Math.round(Math.max(150, Math.min(5000, durationRaw)))
			: 1500;
		const achievementDate = cleanText(item.achievement_date, 30).slice(0, 10);
		galleries.push({
			id,
			folder: cleanText(item.folder, 80) || 'galeries',
			title,
			description: cleanText(item.description, 2000),
			autoplay: item.autoplay !== false,
			interval,
			effect: item.effect === 'slide' ? 'slide' : 'fade',
			transition_duration: transitionDuration,
			images,
			in_achievements: Boolean(item.in_achievements),
			achievement_title: cleanText(item.achievement_title, 300),
			achievement_date: /^\d{4}-\d{2}-\d{2}$/.test(achievementDate) ? achievementDate : ''
		});
	}
	return galleries;
}

export function getGalleryById(galleries, galleryId) {
	const id = String(galleryId || '').trim();
	if (!id) return null;
	return normalizeGalleries(galleries).find((gallery) => gallery.id === id) || null;
}
