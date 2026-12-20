/**
 * Paramètres de l'animation d'introduction (première arrivée / arrivée directe
 * sur l'accueil). Les valeurs de base absentes de `theme.intro_animation`
 * reprennent celles de l'animation du logo (`logo_animation`) afin que le cœur
 * de l'intro (couleurs harmoniques, dynamique et les deux amplitudes de
 * mouvement) reste identique au rendu du logo, y compris pour les thèmes
 * existants enregistrés avant l'ajout de cette section.
 */
export const INTRO_DEFAULTS = {
	enabled: true,
	background_color: '#ffffff',
	logo_size: 140,
	logo_size_mobile: 54,
	start_delay: 0,
	appear_duration: 420,
	appear_stagger: 66,
	appear_stagger_mobile: 55,
	appear_start_scale: 0.55,
	appear_start_y: 18,
	appear_ease: 'back.out(2.2)',
	color_duration: 420,
	settle_duration: 350,
	colors_per_letter: 4,
	dynamic: 'fluid',
	harmony: 'analogous',
	base_color: 'palette:logo-hover',
	rotation_amplitude: 24,
	vertical_amplitude: 10,
	desktop_hold_delay: 140,
	desktop_pop_scale: 1.14,
	desktop_pop_duration: 200,
	desktop_pop_stagger: 0,
	desktop_pop_ease: 'back.out(2.6)',
	desktop_shrink_delay: 0,
	desktop_shrink_duration: 600,
	desktop_shrink_stagger: 12,
	desktop_shrink_ease: 'back.in(1.7)',
	desktop_overlay_fade: 160,
	mobile_flight_delay: 100,
	mobile_flight_duration: 840,
	mobile_flight_stagger: 55,
	mobile_flight_ease: 'elastic.out(1, 0.62)',
	mobile_overlay_fade: 220,
	mobile_flight_header_delay: 0
};

// Paramètres du cœur visuel repris de l'animation du logo s'ils ne sont pas
// encore définis dans `intro_animation`.
const LOGO_CORE_KEYS = [
	'dynamic',
	'harmony',
	'base_color',
	'colors_per_letter',
	'rotation_amplitude',
	'vertical_amplitude'
];

// Les paramètres numériques du cœur disposant d'une surcharge mobile.
export const INTRO_MOBILE_NUMBER_KEYS = [
	'logo_size',
	'start_delay',
	'appear_duration',
	'appear_stagger',
	'appear_start_scale',
	'appear_start_y',
	'color_duration',
	'settle_duration',
	'colors_per_letter',
	'rotation_amplitude',
	'vertical_amplitude'
];

// Surcharges mobiles dont la valeur par défaut ne reprend pas le bureau.
const INDEPENDENT_MOBILE_DEFAULTS = {
	logo_size_mobile: 54,
	appear_stagger_mobile: 55
};

const MOBILE_KEYS = [
	'logo_size',
	'start_delay',
	'appear_duration',
	'appear_stagger',
	'appear_start_scale',
	'appear_start_y',
	'color_duration',
	'settle_duration',
	'colors_per_letter',
	'rotation_amplitude',
	'vertical_amplitude'
];

function present(value) {
	return value !== undefined && value !== null && value !== '';
}

function finiteNumber(value) {
	if (!present(value)) return null;
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
}

export function resolveIntroConfig(theme) {
	const logo = theme?.logo_animation && typeof theme.logo_animation === 'object'
		? theme.logo_animation
		: {};
	const raw =
		theme?.intro_animation && typeof theme.intro_animation === 'object'
			? theme.intro_animation
			: {};

	const base = {};
	for (const [key, fallback] of Object.entries(INTRO_DEFAULTS)) {
		if (key.endsWith('_mobile')) continue;
		if (key === 'enabled') {
			base.enabled = raw.enabled !== false;
			continue;
		}
		if (present(raw[key])) {
			base[key] = raw[key];
		} else if (LOGO_CORE_KEYS.includes(key) && present(logo[key])) {
			base[key] = logo[key];
		} else {
			base[key] = fallback;
		}
	}

	const resolved = { ...base, mobile: {} };
	for (const key of MOBILE_KEYS) {
		const overrideKey = `${key}_mobile`;
		const fromRaw = finiteNumber(raw[overrideKey]);
		let value;
		if (fromRaw !== null) {
			value = fromRaw;
		} else if (overrideKey in INDEPENDENT_MOBILE_DEFAULTS) {
			value = INDEPENDENT_MOBILE_DEFAULTS[overrideKey];
		} else {
			const desktop = finiteNumber(base[key]);
			value = desktop !== null ? desktop : Number(INTRO_DEFAULTS[key]) || 0;
		}
		resolved[overrideKey] = value;
		resolved.mobile[key] = value;
	}
	return resolved;
}
