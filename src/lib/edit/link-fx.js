import { browser } from '$app/environment';
import gsap from 'gsap';
import { resolveDynamic } from '$lib/edit/editor.svelte.js';
import {
	HARMONY_OFFSETS,
	harmonyBaseHsla,
	linksAmplitudeDivisor,
	linksAnimationEnabled,
	logoAnimationConfig,
	randomHarmonyColor,
	randomHarmonyColorForTheme
} from '$lib/edit/harmony.js';

/**
 * Effets de survol des liens et boutons du site (hors logo et menus de
 * l'en-tête, gérés par Header.svelte avec les mêmes réglages) :
 * - liens : animation des lettres identique au logo (amplitudes divisées par
 *   le diviseur configuré) lorsqu'elle est activée, sinon couleur aléatoire
 *   issue de l'harmonie du logo ;
 * - boutons (liens-boutons, boutons de formulaire) : jamais d'animation de
 *   texte, uniquement une couleur de fond aléatoire (harmonie du logo)
 *   différente à chaque survol.
 */

const CHROME_SELECTOR =
	'.cem-editor-toolbar, .cem-admin-launcher, .cem-settings-root, .cem-edit-controls, .cem-block-tools, [data-no-link-fx], .spl-scene, #spotlight';
const BUTTON_SELECTOR =
	'button, input[type="submit"], input[type="button"], a.wp-block-button__link, a.wp-element-button';

function isExcluded(anchor) {
	if (!anchor) return true;
	if (!anchor.closest('.cem-site')) return true;
	if (anchor.closest('.site-menu, .site-logo, .site-logo-link, .cem-cart-link')) return true;
	if (anchor.closest(CHROME_SELECTOR)) return true;
	// Ne jamais remplacer le contenu d'un lien qui contient une image animée
	// (HoloImage / diaporama) : cela détruirait ses écouteurs et son état.
	if (anchor.querySelector?.('.cem-holo-image')) return true;
	return false;
}

function findButton(target) {
	if (!(target instanceof Element)) return null;
	if (!target.closest('.cem-site')) return null;
	if (target.closest(`${CHROME_SELECTOR}, .cem-zoom-btn, .cem-faq-question`)) return null;
	const button = target.closest(BUTTON_SELECTOR);
	if (!button) return null;
	if (button.disabled || button.getAttribute('aria-disabled') === 'true') return null;
	return button;
}

function tokenizeText(text) {
	const fragment = document.createDocumentFragment();
	const letters = [];
	let word = null;
	let wordLetters = [];
	const flushWord = () => {
		if (word && wordLetters.length) {
			fragment.appendChild(word);
			letters.push(...wordLetters);
		}
		word = null;
		wordLetters = [];
	};
	for (const char of Array.from(String(text ?? ''))) {
		if (/\s/.test(char)) {
			flushWord();
			const space = document.createElement('span');
			space.className = 'cem-link-letter cem-link-space cem-anim-letter is-space';
			space.setAttribute('aria-hidden', 'true');
			space.textContent = '\u00A0';
			fragment.appendChild(space);
		} else {
			if (!word) {
				word = document.createElement('span');
				word.className = 'cem-link-word';
			}
			const letter = document.createElement('span');
			letter.className = 'cem-link-letter cem-anim-letter';
			letter.setAttribute('aria-hidden', 'true');
			letter.textContent = char;
			word.appendChild(letter);
			wordLetters.push(letter);
		}
	}
	flushWord();
	return { fragment, letters };
}

function letterizeAnchor(anchor) {
	const originalNodes = Array.from(anchor.childNodes).map((node) => node.cloneNode(true));
	const letters = [];

	const walk = (node) => {
		if (node.nodeType === Node.TEXT_NODE) {
			if (!node.textContent || !node.textContent.trim()) return;
			const { fragment, letters: added } = tokenizeText(node.textContent);
			letters.push(...added);
			node.parentNode.replaceChild(fragment, node);
			return;
		}
		if (node.nodeType !== Node.ELEMENT_NODE) return;
		const tag = node.tagName;
		// La pastille du nombre d'articles reste statique.
		if (node.classList?.contains('cem-cart-badge')) return;
		// L'icone panier fait partie des elements animes (couleur + mouvement).
		if (node.classList?.contains('cem-cart-link-icon')) {
			letters.push(node);
			return;
		}
		if (tag === 'BR' || tag === 'IMG' || tag === 'SVG' || tag === 'INPUT') return;
		for (const child of Array.from(node.childNodes)) walk(child);
	};

	for (const child of Array.from(anchor.childNodes)) walk(child);

	// Filet de sécurité : si le texte n'a pas pu être découpé, on restaure.
	if (!letters.length) {
		anchor.replaceChildren(...originalNodes.map((node) => node.cloneNode(true)));
		return null;
	}

	const accessibleLabel = anchor.getAttribute('aria-label') || anchor.textContent.replace(/\u00A0/g, ' ').trim();
	if (accessibleLabel) anchor.setAttribute('aria-label', accessibleLabel);

	return { originalNodes, letters };
}

export function initLinkFx({ getTheme, canPreview }) {
	if (!browser) return () => {};

	const states = new WeakMap();
	const activeButtons = new WeakSet();
	const activeThumbs = new WeakSet();
	const activeCheckboxes = new WeakSet();

	function findScrollThumb(target) {
		return target instanceof Element ? target.closest('.rolly-scroll-bar-thumb') : null;
	}

	function findCheckboxLabel(target) {
		if (!(target instanceof Element)) return null;
		const label = target.closest('.cem-checkbox-label');
		if (!label || !label.closest('.cem-site')) return null;
		if (label.closest(CHROME_SELECTOR)) return null;
		return label;
	}

	function randomizeCheckboxColor(label) {
		if (!label) return;
		label.style.setProperty(
			'--cem-checkbox-checked-color',
			randomHarmonyColorForTheme(getTheme() || {})
		);
	}

	function enterCheckbox(label) {
		if (!canPreview() || activeCheckboxes.has(label)) return;
		activeCheckboxes.add(label);
		randomizeCheckboxColor(label);
	}

	function leaveCheckbox(label) {
		activeCheckboxes.delete(label);
	}

	function onChange(event) {
		const input = event.target;
		if (!(input instanceof HTMLInputElement) || input.type !== 'checkbox') return;
		if (!canPreview()) return;
		const label = input.closest('.cem-checkbox-label');
		if (!label || !label.closest('.cem-site') || label.closest(CHROME_SELECTOR)) return;
		if (input.checked) randomizeCheckboxColor(label);
	}

	function enterThumb(thumb) {
		if (!canPreview() || activeThumbs.has(thumb)) return;
		activeThumbs.add(thumb);
		// La poignée de scroll prend une nouvelle couleur aléatoire (harmonie du logo)
		// à chaque survol, via la variable CSS utilisée par son fond.
		thumb.style.setProperty('--cem-scrollbar-color', randomHarmonyColorForTheme(getTheme() || {}));
	}

	function leaveThumb(thumb) {
		// La couleur reste posée pour le prochain survol (elle sera remplacée).
		activeThumbs.delete(thumb);
	}

	function enterButton(button) {
		if (!canPreview() || activeButtons.has(button)) return;
		activeButtons.add(button);
		const color = randomHarmonyColorForTheme(getTheme() || {});
		// La couleur de survol des boutons est pilotée par variables CSS : on
		// remplace uniquement ces variables, sans toucher au texte ni à sa mise en page.
		// Une nouvelle couleur aléatoire est choisie à chaque nouveau survol.
		button.style.setProperty('--cem-button-hover-bg', color);
		button.style.setProperty('--cem-button-hover-border-color', color);
	}

	function leaveButton(button) {
		// La variable de couleur reste posée sur le bouton : elle n'est utilisée que
		// par la règle CSS :hover (aucun effet hors survol) et évite tout retrait
		// prématuré si le contenu se décale légèrement sous le curseur.
		activeButtons.delete(button);
	}

	function clearButtonHover(button) {
		activeButtons.delete(button);
		button.style.removeProperty('--cem-button-hover-bg');
		button.style.removeProperty('--cem-button-hover-border-color');
	}

	function getState(anchor) {
		return states.get(anchor) || null;
	}

	function restoreAnchor(anchor, state) {
		if (!state) return;
		state.timelines?.forEach((tl) => tl.kill());
		state.cleanupTimers?.forEach((timer) => clearTimeout(timer));
		if (anchor.isConnected && state.originalNodes) {
			anchor.replaceChildren(...state.originalNodes.map((node) => node.cloneNode(true)));
			// Retire l'aria-label ajouté seulement pour l'animation décorative si nécessaire.
		}
		states.delete(anchor);
	}

	function stopLetterAnimation(anchor, state, { restore = true } = {}) {
		if (!state) return;
		state.timelines?.forEach((tl) => tl.kill());
		state.timelines = [];
		const letters = state.letters || [];
		if (!letters.length) {
			if (restore) restoreAnchor(anchor, state);
			return;
		}
		if (!restore) return;
		// Laisse les lettres revenir à leur état d'origine avant de restaurer le DOM.
		const timer = setTimeout(() => {
			if (states.get(anchor) === state) restoreAnchor(anchor, state);
		}, 400);
		state.cleanupTimers = state.cleanupTimers || [];
		state.cleanupTimers.push(timer);
		gsap.to(letters, {
			color: '',
			rotation: 0,
			y: 0,
			duration: 0.35,
			ease: 'power2.out',
			clearProps: 'color,transform'
		});
	}

	function runLetters(anchor, state) {
		const theme = getTheme() || {};
		const config = logoAnimationConfig(theme);
		const dynamic = resolveDynamic(theme, config.dynamic);
		const duration = Math.max(0.05, dynamic.duration / 1000);
		const delay = dynamic.delay / 1000;
		const stagger = dynamic.stagger / 1000;
		// Amplitudes des liens divisées par le diviseur configuré (2 par défaut).
		const amplitudeDivisor = linksAmplitudeDivisor(theme, config);
		const ampRot = Math.max(0, Number(config.rotation_amplitude) || 0) / amplitudeDivisor;
		const ampY = Math.max(0, Number(config.vertical_amplitude) || 0) / amplitudeDivisor;
		const count = Math.max(2, Math.min(12, Math.round(Number(config.colors_per_letter) || 4)));
		const offsets = HARMONY_OFFSETS[config.harmony] || HARMONY_OFFSETS.analogous;
		const base = harmonyBaseHsla(theme, config);
		const letters = state.letters || [];
		if (!letters.length) return;

		state.timelines?.forEach((tl) => tl.kill());
		gsap.killTweensOf(letters);

		const timelines = [];
		letters.forEach((el, index) => {
			const initialColor = randomHarmonyColor(base, offsets);
			gsap.set(el, { color: initialColor, rotation: 0, y: 0, transformOrigin: '50% 50%' });
			const colors = Array.from({ length: count }, () => randomHarmonyColor(base, offsets));
			const stepDuration = duration / Math.max(1, colors.length);
			const tl = gsap.timeline({ repeat: -1, delay: delay + index * stagger });
			colors.forEach((color, colorIndex) => {
				tl.to(
					el,
					{
						color,
						rotation: (Math.random() * 2 - 1) * ampRot,
						y: (Math.random() * 2 - 1) * ampY,
						duration: stepDuration,
						ease: dynamic.gsapEase
					},
					colorIndex * stepDuration
				);
			});
			timelines.push(tl);
		});
		state.timelines = timelines;
	}

	function enter(anchor) {
		if (!canPreview()) return;
		// Ne jamais découper en lettres un texte en cours d'édition (contenteditable).
		if (
			anchor.isContentEditable ||
			anchor.querySelector?.('[contenteditable="true"], [data-cem-editable]')
		) {
			return;
		}
		const theme = getTheme() || {};
		const config = logoAnimationConfig(theme);
		const state = getState(anchor);

		// Animation désactivée : couleur aléatoire selon l'harmonie du logo.
		if (!linksAnimationEnabled(theme)) {
			if (state?.mode === 'letters') {
				stopLetterAnimation(anchor, state, { restore: true });
			}
			const colorState = state || { mode: 'color' };
			if (!colorState.color) {
				colorState.previousColor = anchor.style.getPropertyValue('color');
				colorState.previousColorPriority = anchor.style.getPropertyPriority('color');
				colorState.color = randomHarmonyColorForTheme(theme, config);
			}
			anchor.style.setProperty('color', colorState.color, 'important');
			anchor.style.setProperty('transition', 'color 0.25s ease', 'important');
			states.set(anchor, colorState);
			return;
		}

		// Animation des lettres activée.
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce) return;
		let letterState = state?.mode === 'letters' ? state : null;
		if (!letterState) {
			if (state?.mode === 'color') {
				anchor.style.removeProperty('color');
				anchor.style.removeProperty('transition');
			}
			const built = letterizeAnchor(anchor);
			if (!built) return;
			letterState = { mode: 'letters', ...built, timelines: [] };
			states.set(anchor, letterState);
		} else {
			// Nouvelle entrée pendant le retour à l'état initial : on annule la restauration.
			letterState.cleanupTimers?.forEach((timer) => clearTimeout(timer));
			letterState.cleanupTimers = [];
		}
		runLetters(anchor, letterState);
	}

	function leave(anchor) {
		const state = getState(anchor);
		if (!state) return;
		if (state.mode === 'color') {
			if (state.previousColor) {
				anchor.style.setProperty('color', state.previousColor, state.previousColorPriority || '');
			} else {
				anchor.style.removeProperty('color');
			}
			anchor.style.removeProperty('transition');
			states.delete(anchor);
			return;
		}
		stopLetterAnimation(anchor, state, { restore: true });
	}

	function onPointerOver(event) {
		const thumb = findScrollThumb(event.target);
		if (thumb) {
			if (event.relatedTarget && thumb.contains(event.relatedTarget)) return;
			enterThumb(thumb);
			return;
		}
		const checkbox = findCheckboxLabel(event.target);
		if (checkbox) {
			if (event.relatedTarget && checkbox.contains(event.relatedTarget)) return;
			enterCheckbox(checkbox);
			return;
		}
		const button = findButton(event.target);
		if (button) {
			if (event.relatedTarget && button.contains(event.relatedTarget)) return;
			enterButton(button);
			return;
		}
		const anchor = event.target?.closest?.('a[href]');
		if (!anchor || isExcluded(anchor)) return;
		if (event.relatedTarget && anchor.contains(event.relatedTarget)) return;
		enter(anchor);
	}

	function onPointerOut(event) {
		const thumb = findScrollThumb(event.target);
		if (thumb) {
			if (event.relatedTarget && thumb.contains(event.relatedTarget)) return;
			leaveThumb(thumb);
			return;
		}
		const checkbox = findCheckboxLabel(event.target);
		if (checkbox) {
			if (event.relatedTarget && checkbox.contains(event.relatedTarget)) return;
			leaveCheckbox(checkbox);
			return;
		}
		const button = findButton(event.target);
		if (button) {
			if (event.relatedTarget && button.contains(event.relatedTarget)) return;
			leaveButton(button);
			return;
		}
		const anchor = event.target?.closest?.('a[href]');
		if (!anchor || isExcluded(anchor)) return;
		if (event.relatedTarget && anchor.contains(event.relatedTarget)) return;
		leave(anchor);
	}

	document.addEventListener('pointerover', onPointerOver, true);
	document.addEventListener('pointerout', onPointerOut, true);
	document.addEventListener('change', onChange, true);

	return () => {
		document.removeEventListener('pointerover', onPointerOver, true);
		document.removeEventListener('pointerout', onPointerOut, true);
		document.removeEventListener('change', onChange, true);
		for (const anchor of document.querySelectorAll('.cem-site a[href]')) {
			const state = getState(anchor);
			if (state) {
				if (state.mode === 'letters') restoreAnchor(anchor, state);
				else {
					anchor.style.removeProperty('color');
					anchor.style.removeProperty('transition');
					states.delete(anchor);
				}
			}
		}
		for (const button of document.querySelectorAll(`.cem-site ${BUTTON_SELECTOR.split(', ').join(', .cem-site ')}`)) {
			if (
				button.style.getPropertyValue('--cem-button-hover-bg') ||
				button.style.getPropertyValue('--cem-button-hover-border-color')
			) {
				clearButtonHover(button);
			}
		}
		for (const thumb of document.querySelectorAll('.rolly-scroll-bar-thumb')) {
			activeThumbs.delete(thumb);
			thumb.style.removeProperty('--cem-scrollbar-color');
		}
		for (const label of document.querySelectorAll('.cem-site .cem-checkbox-label')) {
			activeCheckboxes.delete(label);
			label.style.removeProperty('--cem-checkbox-checked-color');
		}
	};
}
