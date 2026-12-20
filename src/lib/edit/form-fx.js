import { browser } from '$app/environment';
import { randomHarmonyColorForTheme } from '$lib/edit/harmony.js';

const FIELD_SELECTOR = [
	'.cem-site .wpcf7-form input:not([type="range"]):not([type="hidden"]):not([type="submit"]):not([type="button"])',
	'.cem-site .wpcf7-form textarea',
	'.cem-site .wpcf7-form select',
	'.cem-site .wpcf7-form .cem-dropdown-trigger'
].join(', ');

/**
 * Couleur de bordure au focus des champs de formulaire : soit une couleur
 * aléatoire issue de l'harmonie du logo à chaque focus (une couleur par focus),
 * soit la couleur unique par défaut définie dans le thème.
 */
export function initFormFocusFx({ getTheme }) {
	if (!browser) return () => {};

	function onFocusIn(event) {
		const target = event.target;
		const field = target?.closest?.(FIELD_SELECTOR);
		if (!field) return;
		const theme = getTheme() || {};
		if (theme.form_focus_random !== true) {
			field.style.removeProperty('--cem-form-focus-color');
			return;
		}
		field.style.setProperty('--cem-form-focus-color', randomHarmonyColorForTheme(theme));
	}

	function onFocusOut(event) {
		const target = event.target;
		const field = target?.closest?.(FIELD_SELECTOR);
		if (!field) return;
		field.style.removeProperty('--cem-form-focus-color');
	}

	document.addEventListener('focusin', onFocusIn, true);
	document.addEventListener('focusout', onFocusOut, true);
	return () => {
		document.removeEventListener('focusin', onFocusIn, true);
		document.removeEventListener('focusout', onFocusOut, true);
		for (const field of document.querySelectorAll('.cem-site .wpcf7-form *')) {
			field.style?.removeProperty?.('--cem-form-focus-color');
		}
	};
}
