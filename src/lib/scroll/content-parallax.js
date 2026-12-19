import { getRollyState, onRollyChange } from './rolly-store.js';

/**
 * Parallaxe des éléments du contenu, pilotée par la position de scroll Rolly.
 *
 * Chaque famille d'éléments (titres, paragraphes, images, galeries, listes,
 * boutons) possède un décalage réglable dans Thème > Rolly. Un décalage positif
 * ralentit l'élément (il « traîne » derrière le scroll), un décalage négatif
 * l'accélère. La translation utilise la propriété CSS `translate`, distincte de
 * `transform` (ainsi les états de survol et l'animation d'entrée GSAP ne sont
 * pas perturbés).
 */

const PARALLAX_TYPES = [
	{ key: 'rolly_parallax_heading', selector: 'h1, h2, h3, h4, h5, h6' },
	{ key: 'rolly_parallax_paragraph', selector: 'p' },
	{ key: 'rolly_parallax_image', selector: 'figure.wp-block-image' },
	{ key: 'rolly_parallax_gallery', selector: '.wp-block-gallery' },
	{ key: 'rolly_parallax_list', selector: 'ul.wp-block-list, ol.wp-block-list' },
	{ key: 'rolly_parallax_buttons', selector: '.wp-block-buttons' }
];

function isEligible(el, selector) {
	if (el.closest('.cem-edit-controls, .cem-block-tools, .cem-editor-toolbar, .cem-settings-root')) return false;
	if (el.matches('p') && el.closest('.wp-block-button')) return false;
	if (el.matches('p') && el.closest('.wpcf7-response-output')) return false;
	if (selector === 'figure.wp-block-image' && el.closest('.wp-block-gallery')) return false;
	return true;
}

export function setupContentParallax(main, { getTheme, isActive }) {
	if (!main || typeof window === 'undefined') return () => {};
	const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (reduce) return () => {};

	let items = [];
	let unsubscribe = null;
	let resizeObserver = null;
	let resizeTimer = 0;
	const timers = [];

	function factorOf(key) {
		const raw = Number(getTheme?.()?.[key]);
		if (!Number.isFinite(raw)) return 0;
		return Math.max(-0.6, Math.min(0.6, raw));
	}

	function hasAnyFactor() {
		return PARALLAX_TYPES.some(({ key }) => factorOf(key) !== 0);
	}

	function clearAll() {
		for (const item of items) {
			if (item.el.style.translate) item.el.style.translate = '';
			item.applied = false;
		}
	}

	function collect() {
		const seen = new Map();
		for (const { key, selector } of PARALLAX_TYPES) {
			for (const el of main.querySelectorAll(selector)) {
				if (seen.has(el)) continue;
				if (!isEligible(el, selector)) continue;
				seen.set(el, key);
			}
		}
		items = Array.from(seen, ([el, key]) => ({ el, key, top: 0, height: 0, applied: false }));
	}

	function measure() {
		if (!items.length) return;
		const current = Number(getRollyState().current || 0);
		for (const item of items) {
			const previous = item.el.style.translate;
			// Mesure la position « naturelle » de l'élément, sans sa translation parallaxe.
			if (previous) item.el.style.translate = '';
			const rect = item.el.getBoundingClientRect();
			item.top = rect.top + current;
			item.height = rect.height;
			if (previous) item.el.style.translate = previous;
		}
	}

	function apply(state = getRollyState()) {
		if (!isActive()) {
			clearAll();
			return;
		}
		if (!hasAnyFactor()) {
			clearAll();
			return;
		}
		const viewport = Number(state.height || window.innerHeight || 0);
		const current = Number(state.current || 0);
		for (const item of items) {
			const factor = factorOf(item.key);
			if (!factor) {
				if (item.applied) {
					item.el.style.translate = '';
					item.applied = false;
				}
				continue;
			}
			const naturalY = item.top + item.height / 2 - (current + viewport / 2);
			const y = Math.round(-naturalY * factor * 100) / 100;
			item.el.style.translate = `0 ${y}px`;
			item.applied = true;
		}
	}

	function refresh() {
		clearTimeout(resizeTimer);
		resizeTimer = setTimeout(() => {
			collect();
			measure();
			apply();
		}, 120);
	}

	collect();
	measure();
	apply();
	unsubscribe = onRollyChange((state) => apply(state));
	window.addEventListener('resize', refresh);
	if (typeof ResizeObserver !== 'undefined') {
		resizeObserver = new ResizeObserver(refresh);
		resizeObserver.observe(main);
	}
	// Les images peuvent charger après le montage et décaler les éléments.
	for (const delay of [250, 700, 1400]) {
		timers.push(setTimeout(() => { measure(); apply(); }, delay));
	}

	return {
		refresh() {
			collect();
			measure();
			apply();
		},
		destroy() {
			clearTimeout(resizeTimer);
			timers.forEach((timer) => clearTimeout(timer));
			window.removeEventListener('resize', refresh);
			resizeObserver?.disconnect();
			unsubscribe?.();
			clearAll();
			items = [];
		}
	};
}
