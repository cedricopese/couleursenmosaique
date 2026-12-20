/**
 * Paramètres complets de l'animation des titres H1 (rendu identique au logo).
 * Sans réglage `title_animation` enregistré, les valeurs reprennent celles de
 * `logo_animation` (couleurs, harmonie, dynamique et les deux amplitudes), afin
 * de rester compatible avec les thèmes existants.
 */
export const TITLE_ANIMATION_DEFAULTS = {
	load_enabled: true,
	hover_enabled: true,
	dynamic: 'fluid',
	colors_per_letter: 4,
	harmony: 'analogous',
	base_color: 'palette:logo-hover',
	rotation_amplitude: 24,
	vertical_amplitude: 10
};

const LOGO_CORE_KEYS = [
	'dynamic',
	'colors_per_letter',
	'harmony',
	'base_color',
	'rotation_amplitude',
	'vertical_amplitude'
];

function present(value) {
	return value !== undefined && value !== null && value !== '';
}

export function resolveTitleAnimation(theme) {
	const logo =
		theme?.logo_animation && typeof theme.logo_animation === 'object'
			? theme.logo_animation
			: {};
	const raw =
		theme?.title_animation && typeof theme.title_animation === 'object'
			? theme.title_animation
			: {};

	const out = {
		load_enabled: present(raw.load_enabled)
			? raw.load_enabled !== false
			: present(logo.h1_load_enabled)
				? logo.h1_load_enabled !== false
				: true,
		hover_enabled: present(raw.hover_enabled)
			? raw.hover_enabled !== false
			: present(logo.h1_hover_enabled)
				? logo.h1_hover_enabled !== false
				: true
	};
	for (const key of LOGO_CORE_KEYS) {
		if (present(raw[key])) out[key] = raw[key];
		else if (present(logo[key])) out[key] = logo[key];
		else out[key] = TITLE_ANIMATION_DEFAULTS[key];
	}
	return out;
}
