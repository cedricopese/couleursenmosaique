/**
 * Réalisations des élèves : grille masonry paramétrable et éléments
 * (images, galeries, vidéos) alimentés depuis la médiathèque.
 * Module pur partagé entre l'administration, le site et l'éditeur.
 */

export const ACHIEVEMENT_MASONRY_OPTIONS = [
	['masonry', 'Masonry en colonnes'],
	['staggered', 'Masonry décalé'],
	['grid', 'Grille alignée']
];

export const ACHIEVEMENT_RATIO_OPTIONS = [
	['4:3', '4:3 — paysage classique'],
	['3:4', '3:4 — portrait classique'],
	['1:1', '1:1 — carré'],
	['3:2', '3:2 — paysage large'],
	['2:3', '2:3 — portrait allongé'],
	['4:5', '4:5 — portrait doux'],
	['5:4', '5:4 — paysage doux'],
	['16:9', '16:9 — panoramique'],
	['9:16', '9:16 — vertical vidéo']
];

export const ACHIEVEMENT_RATIO_VALUES = ACHIEVEMENT_RATIO_OPTIONS.map(([value]) => value);

export const ACHIEVEMENT_TITLE_POSITION_OPTIONS = [
	['bottom-left', 'En bas à gauche'],
	['bottom-right', 'En bas à droite'],
	['top-left', 'En haut à gauche'],
	['top-right', 'En haut à droite'],
	['below', 'Sous l’élément']
];

export const ACHIEVEMENT_DATE_LAYOUT_OPTIONS = [
	['inline', 'Titre et date sur une ligne'],
	['stacked', 'Titre puis date en dessous']
];

export const DEFAULT_ACHIEVEMENTS_LAYOUT = {
	masonry: 'masonry',
	columns: 3,
	gap: 18,
	offset: 34,
	radius: 14,
	ratio_mode: 'mixed',
	ratio_single: '4:3',
	ratios: ['4:3', '3:4', '1:1'],
	title_position: 'bottom-left',
	date_layout: 'inline',
	show_title: true,
	show_date: true,
	show_overlay: true
};

export const DEFAULT_ACHIEVEMENTS = {
	layout: structuredClone(DEFAULT_ACHIEVEMENTS_LAYOUT),
	items: []
};

function cleanText(value, max = 300) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function cleanUrl(value) {
	const url = cleanText(value, 1400);
	if (!url) return '';
	if (/^(https?:\/\/|\/)/i.test(url)) return url;
	return '';
}

function cleanDate(value) {
	const raw = cleanText(value, 30);
	if (!raw) return '';
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
	return match ? `${match[1]}-${match[2]}-${match[3]}` : raw.slice(0, 10);
}

function clampNumber(value, fallback, min, max) {
	const num = Number(value);
	if (!Number.isFinite(num)) return fallback;
	return Math.max(min, Math.min(max, num));
}

export function normalizeAchievementsLayout(input) {
	const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
	const masonry = ACHIEVEMENT_MASONRY_OPTIONS.some(([value]) => value === src.masonry)
		? src.masonry
		: DEFAULT_ACHIEVEMENTS_LAYOUT.masonry;
	const ratioSingle = ACHIEVEMENT_RATIO_VALUES.includes(src.ratio_single)
		? src.ratio_single
		: DEFAULT_ACHIEVEMENTS_LAYOUT.ratio_single;
	const rawRatios = Array.isArray(src.ratios) ? src.ratios : DEFAULT_ACHIEVEMENTS_LAYOUT.ratios;
	const ratios = ACHIEVEMENT_RATIO_VALUES.filter((value) => rawRatios.includes(value));
	const titlePosition = ACHIEVEMENT_TITLE_POSITION_OPTIONS.some(([value]) => value === src.title_position)
		? src.title_position
		: DEFAULT_ACHIEVEMENTS_LAYOUT.title_position;
	const dateLayout = ACHIEVEMENT_DATE_LAYOUT_OPTIONS.some(([value]) => value === src.date_layout)
		? src.date_layout
		: DEFAULT_ACHIEVEMENTS_LAYOUT.date_layout;

	return {
		masonry,
		columns: Math.round(clampNumber(src.columns, DEFAULT_ACHIEVEMENTS_LAYOUT.columns, 1, 6)),
		gap: Math.round(clampNumber(src.gap, DEFAULT_ACHIEVEMENTS_LAYOUT.gap, 0, 120)),
		offset: Math.round(clampNumber(src.offset, DEFAULT_ACHIEVEMENTS_LAYOUT.offset, 0, 240)),
		radius: Math.round(clampNumber(src.radius, DEFAULT_ACHIEVEMENTS_LAYOUT.radius, 0, 80)),
		ratio_mode: src.ratio_mode === 'uniform' ? 'uniform' : 'mixed',
		ratio_single: ratioSingle,
		ratios: ratios.length ? ratios : [...DEFAULT_ACHIEVEMENTS_LAYOUT.ratios],
		title_position: titlePosition,
		date_layout: dateLayout,
		show_title: src.show_title !== false,
		show_date: src.show_date !== false,
		show_overlay: src.show_overlay !== false
	};
}

function normalizeItem(raw, index) {
	if (!raw || typeof raw !== 'object') return null;
	const kind = ['image', 'video', 'gallery'].includes(raw.kind) ? raw.kind : 'image';
	const id =
		cleanText(raw.id, 120) ||
		`${kind}-${cleanText(raw.media_id || raw.gallery_id || raw.src || index, 80) || index}`;
	const item = {
		id,
		kind,
		media_id: cleanText(raw.media_id, 100),
		gallery_id: cleanText(raw.gallery_id, 100),
		src: cleanUrl(raw.src || raw.url),
		poster: cleanUrl(raw.poster),
		title: cleanText(raw.title || raw.name || raw.alt, 300),
		date: cleanDate(raw.date || raw.created),
		description: cleanText(raw.description || raw.caption, 2000),
		ratio: ACHIEVEMENT_RATIO_VALUES.includes(raw.ratio) ? raw.ratio : ''
	};
	if (kind === 'gallery') {
		if (!item.gallery_id && !item.src) return null;
	} else if (!item.src) {
		return null;
	}
	return item;
}

export function normalizeAchievements(input) {
	const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
	const rawItems = Array.isArray(src.items)
		? src.items
		: Array.isArray(src.elements)
			? src.elements
			: [];
	const seen = new Set();
	const items = [];
	for (let index = 0; index < rawItems.length && items.length < 240; index += 1) {
		const item = normalizeItem(rawItems[index], index);
		if (!item) continue;
		let uniqueId = item.id;
		let counter = 2;
		while (seen.has(uniqueId)) {
			uniqueId = `${item.id}-${counter}`;
			counter += 1;
		}
		seen.add(uniqueId);
		items.push({ ...item, id: uniqueId });
	}
	return {
		layout: normalizeAchievementsLayout(src.layout),
		items
	};
}

export function achievementRatioForIndex(layout, index, item = null) {
	const normalized = normalizeAchievementsLayout(layout);
	if (item?.ratio) return item.ratio;
	if (normalized.ratio_mode === 'uniform') return normalized.ratio_single;
	const list = normalized.ratios?.length ? normalized.ratios : [normalized.ratio_single];
	return list[Math.abs(Number(index) || 0) % list.length] || normalized.ratio_single;
}

export function ratioToCss(ratio) {
	const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(ratio || '').trim());
	if (!match) return '4 / 3';
	return `${match[1]} / ${match[2]}`;
}

export function formatAchievementDate(value) {
	const raw = cleanDate(value);
	if (!raw) return '';
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
	const date = match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : new Date(raw);
	if (Number.isNaN(date.getTime())) return raw;
	try {
		return new Intl.DateTimeFormat('fr-FR', {
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		}).format(date);
	} catch {
		return raw;
	}
}
