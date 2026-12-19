import { parseColorHsla, hslToRgb, hslaToHex, normalizeHsla } from './color.js';
import { resolveColorValue } from './editor.svelte.js';

/**
 * Harmonies colorées partagées par l'animation du logo, des menus et des liens.
 */
export const HARMONY_OFFSETS = {
	analogous: [0, 20, -20, 40, -40, 60, -60],
	complementary: [0, 180, 15, 195, -15, 165],
	split: [0, 150, 210, 165, 195],
	triadic: [0, 120, 240],
	tetradic: [0, 60, 180, 240],
	square: [0, 90, 180, 270]
};

function clamp01(value, min = 0, max = 1) {
	return Math.max(min, Math.min(max, value));
}

export function logoAnimationConfig(theme) {
	return theme?.logo_animation || {};
}

/** L'animation de tous les liens (comme le logo) est activée par défaut. */
export function linksAnimationEnabled(theme) {
	return logoAnimationConfig(theme).links_enabled !== false;
}

/**
 * Diviseur d'amplitude appliqué aux liens (menu et liens du site) par rapport
 * au logo : 2 par défaut (amplitudes divisées par deux), paramétrable.
 */
export function linksAmplitudeDivisor(theme, config = logoAnimationConfig(theme)) {
	const value = Number(config.links_amplitude_divisor);
	return Number.isFinite(value) && value > 0 ? Math.max(1, Math.min(20, value)) : 2;
}

export function harmonyBaseHsla(theme, config = logoAnimationConfig(theme)) {
	const baseHex = resolveColorValue(
		theme,
		config.base_color,
		resolveColorValue(theme, theme?.logo_hover_color, '#96f021')
	);
	return parseColorHsla(baseHex, '#96f021');
}

/** Couleur aléatoire calculée à partir de la couleur de base et du mode harmonique. */
export function randomHarmonyColor(base, offsets) {
	const offset = offsets[Math.floor(Math.random() * offsets.length)] ?? 0;
	const hue = (((base.h + offset + (Math.random() * 14 - 7)) % 360) + 360) % 360;
	const sat = clamp01((base.s + (Math.random() * 14 - 7)) / 100, 0.3, 1);
	const light = clamp01((base.l + (Math.random() * 16 - 8)) / 100, 0.24, 0.82);
	const alpha = base.a ?? 1;
	if (alpha < 0.995) {
		return hslaToHex({ ...normalizeHsla({ h: hue, s: sat * 100, l: light * 100, a: alpha }) });
	}
	const rgb = hslToRgb(hue, sat * 100, light * 100);
	return `#${[rgb.r, rgb.g, rgb.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Couleur aléatoire selon l'harmonie choisie dans les paramètres d'animation du logo. */
export function randomHarmonyColorForTheme(theme, config = logoAnimationConfig(theme)) {
	const offsets = HARMONY_OFFSETS[config.harmony] || HARMONY_OFFSETS.analogous;
	return randomHarmonyColor(harmonyBaseHsla(theme, config), offsets);
}
