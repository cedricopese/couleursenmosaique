/**
 * Vue « Mosaïque du logo » : configuration de l'animation spéciale du logo
 * (découpe en morceaux de mosaïque, assemblage puis interaction au survol).
 * La vue n'est affichée que lorsqu'elle est activée depuis les réglages
 * (Animations > Mosaïque), comme l'aperçu live de l'intro.
 */
export const MOSAIC_LOGO_DEFAULTS = {
	background_color: '#f4efe7',
	logo_size: 340,
	logo_size_mobile: 170,
	cut_type: 'voronoi',
	piece_count: 90,
	voronoi_jitter: 0.42,
	piece_gap: 0.06,
	seed: 7,
	color_mode: 'harmony',
	base_color: 'palette:logo-hover',
	harmony: 'analogous',
	color_count: 6,
	custom_color_1: '#e4572e',
	custom_color_2: '#f3a712',
	custom_color_3: '#2a9d8f',
	custom_color_4: '#264653',
	animation_type: 'heartbeat',
	start_delay: 250,
	heartbeat_beats: 1,
	explode_duration: 750,
	explode_ease: 'elastic.out(1, 0.55)',
	heartbeat_hold: 180,
	heartbeat_return_duration: 900,
	heartbeat_return_ease: 'elastic.out(1, 0.65)',
	assemble_duration: 900,
	assemble_stagger: 18,
	assemble_ease: 'back.out(1.7)',
	assemble_order: 'random',
	scatter_distance: 220,
	scatter_rotation: 45,
	scatter_scale: 0.35,
	start_opacity: 0,
	hover_enabled: true,
	hover_radius: 130,
	hover_distance: 26,
	hover_rotation: 12,
	hover_scale: 1.06,
	hover_duration: 450
};

export const MOSAIC_ANIMATION_TYPE_OPTIONS = [
	['heartbeat', 'Battement de cœur (feu d’artifice)'],
	['assembly', 'Assemblage depuis l’éclaté']
];

export const MOSAIC_CUT_TYPE_OPTIONS = [
	['voronoi', 'Voronoï'],
	['grid', 'Grille régulière'],
	['brick', 'Briques décalées'],
	['triangles', 'Triangles']
];

export const MOSAIC_COLOR_MODE_OPTIONS = [
	['harmony', 'Harmonie colorée'],
	['custom', 'Couleurs personnalisées'],
	['theme', 'Palette du thème']
];

export const MOSAIC_ORDER_OPTIONS = [
	['random', 'Aléatoire'],
	['center', 'Du centre vers les bords'],
	['edges', 'Des bords vers le centre'],
	['bottom', 'De bas en haut'],
	['top', 'De haut en bas'],
	['left', 'De gauche à droite'],
	['right', 'De droite à gauche']
];

export const MOSAIC_EASE_OPTIONS = [
	['elastic.out(1, 0.55)', 'Élastique (feu d’artifice)'],
	['elastic.out(1, 0.65)', 'Élastique (retour souple)'],
	['elastic.out(1, 0.7)', 'Élastique classique'],
	['back.out(1.7)', 'Rebond (back.out 1.7)'],
	['back.out(2.4)', 'Rebond marqué (back.out 2.4)'],
	['power2.out', 'Doux'],
	['power3.out', 'Fluide'],
	['power4.out', 'Fluide appuyé'],
	['expo.out', 'Très rapide puis lent'],
	['none', 'Linéaire']
];

export const MOSAIC_ANIMATION_TYPES = MOSAIC_ANIMATION_TYPE_OPTIONS.map(([value]) => value);
export const MOSAIC_CUT_TYPES = MOSAIC_CUT_TYPE_OPTIONS.map(([value]) => value);
export const MOSAIC_COLOR_MODES = MOSAIC_COLOR_MODE_OPTIONS.map(([value]) => value);
export const MOSAIC_ORDERS = MOSAIC_ORDER_OPTIONS.map(([value]) => value);
export const MOSAIC_EASES = MOSAIC_EASE_OPTIONS.map(([value]) => value);

export const MOSAIC_HARMONY_MODES = ['analogous', 'complementary', 'split', 'triadic', 'tetradic', 'square'];

const NUMBER_LIMITS = {
	logo_size: [60, 1200],
	logo_size_mobile: [30, 800],
	piece_count: [8, 240],
	voronoi_jitter: [0, 0.95],
	piece_gap: [0, 0.6],
	seed: [1, 999999],
	color_count: [2, 12],
	start_delay: [0, 5000],
	heartbeat_beats: [1, 10],
	explode_duration: [80, 5000],
	heartbeat_hold: [0, 5000],
	heartbeat_return_duration: [80, 5000],
	assemble_duration: [80, 5000],
	assemble_stagger: [0, 300],
	scatter_distance: [0, 2000],
	scatter_rotation: [0, 360],
	scatter_scale: [0.05, 2],
	start_opacity: [0, 1],
	hover_radius: [10, 800],
	hover_distance: [0, 300],
	hover_rotation: [0, 180],
	hover_scale: [0.5, 2],
	hover_duration: [40, 3000]
};

function clampNumber(value, fallback, min, max) {
	if (value === undefined || value === null || value === '') return fallback;
	const num = Number(value);
	if (!Number.isFinite(num)) return fallback;
	return Math.max(min, Math.min(max, num));
}

function present(value) {
	return value !== undefined && value !== null && value !== '';
}

export function resolveMosaicLogoConfig(theme) {
	const raw =
		theme?.mosaic_logo_animation && typeof theme.mosaic_logo_animation === 'object'
			? theme.mosaic_logo_animation
			: {};
	const out = {};
	for (const [key, fallback] of Object.entries(MOSAIC_LOGO_DEFAULTS)) {
		const value = raw[key];
		if (typeof fallback === 'boolean') {
			out[key] =
				typeof value === 'boolean'
					? value
					: value === 'true'
						? true
						: value === 'false'
							? false
							: fallback;
		} else if (typeof fallback === 'number') {
			const limits = NUMBER_LIMITS[key] || [0, 100000];
			const numeric = clampNumber(value, fallback, limits[0], limits[1]);
			out[key] =
				key === 'seed' ||
				key === 'piece_count' ||
				key === 'color_count' ||
				key === 'heartbeat_beats'
					? Math.round(numeric)
					: numeric;
		} else {
			out[key] = present(value) ? String(value) : fallback;
		}
	}
	if (!MOSAIC_ANIMATION_TYPES.includes(out.animation_type)) {
		out.animation_type = MOSAIC_LOGO_DEFAULTS.animation_type;
	}
	if (!MOSAIC_CUT_TYPES.includes(out.cut_type)) out.cut_type = MOSAIC_LOGO_DEFAULTS.cut_type;
	if (!MOSAIC_COLOR_MODES.includes(out.color_mode)) out.color_mode = MOSAIC_LOGO_DEFAULTS.color_mode;
	if (!MOSAIC_ORDERS.includes(out.assemble_order)) out.assemble_order = MOSAIC_LOGO_DEFAULTS.assemble_order;
	if (!MOSAIC_EASES.includes(out.assemble_ease)) out.assemble_ease = MOSAIC_LOGO_DEFAULTS.assemble_ease;
	if (!MOSAIC_EASES.includes(out.explode_ease)) out.explode_ease = MOSAIC_LOGO_DEFAULTS.explode_ease;
	if (!MOSAIC_EASES.includes(out.heartbeat_return_ease)) {
		out.heartbeat_return_ease = MOSAIC_LOGO_DEFAULTS.heartbeat_return_ease;
	}
	if (!MOSAIC_HARMONY_MODES.includes(out.harmony)) out.harmony = MOSAIC_LOGO_DEFAULTS.harmony;
	return out;
}
