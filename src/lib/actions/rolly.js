import { browser } from '$app/environment';
import {
	registerRolly,
	unregisterRolly,
	setRollyState,
	setRollyPaused,
	scrollRollyToElement,
	scrollRollyToNumber,
	isRollyPaused
} from '$lib/scroll/rolly-store.js';
import { refreshMotion } from '$lib/scroll/motion.js';

/**
 * Rolly smooth scroll.
 *
 * Rolly runs in virtual mode: the shell is fixed and the single
 * `[data-rolly-scene]` wrapper (main + footer) is translated with an eased
 * target. No ScrollTrigger is involved. Components read the shared state from
 * `$lib/scroll/rolly-store.js`.
 */
export function rollyScene(node, params = {}) {
	if (!browser) return;

	const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (reduce) return;

	let instance = null;
	let cancelled = false;
	let resizeObserver = null;
	let heightSyncFrame = 0;

	// Largeur de la barre de défilement native avant que Rolly ne prenne la main.
	// On réserve exactement cette largeur sur la scène virtuelle (à droite) pour
	// que le contenu ne bouge pas d'un pixel quand la barre native disparaît, et
	// pour que la barre Rolly reste cliquable au bord de la fenêtre.
	const nativeGutter = Math.max(
		0,
		window.innerWidth - document.documentElement.clientWidth,
		window.innerWidth - document.documentElement.offsetWidth
	);

	const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

	// Synchronise la hauteur de la scène (FAQ qui s'ouvre/se ferme, contenu
	// ajouté en direct, images chargées…) SANS appeler `instance.update()` :
	// - `update()` clampe la cible et relance une animation de scroll (la page
	//   glisse alors vers un autre endroit, ce qui donnait l'impression que la
	//   FAQ disparaissait) ;
	// - il vide aussi le transform de la scène le temps de recalculer son cache.
	// Ici on met à jour la borne et on clampe instantanément, sans easing ni
	// flicker, en réappliquant immédiatement le transform de la scène.
	const syncContentHeight = () => {
		if (!instance || !instance.state) return;
		const state = instance.state;
		const scene = node.querySelector('[data-rolly-scene]');
		const sceneHeight = scene?.offsetHeight || 0;
		const viewHeight = window.innerHeight || Number(state.height) || 0;
		if (!sceneHeight || !viewHeight) return;

		const newBounding = Math.max(0, sceneHeight - viewHeight);
		if (!Number.isFinite(newBounding)) return;

		const previousBounding = Number(state.bounding || 0);
		const previousCurrent = Number(state.current || 0);
		const rawTarget = Number(state.target ?? previousCurrent);
		const previousTarget = Number.isFinite(rawTarget) ? rawTarget : previousCurrent;

		const nextCurrent = clamp(previousCurrent, 0, newBounding);
		const nextTarget = clamp(previousTarget, 0, newBounding);
		const moved =
			Math.abs(nextCurrent - previousCurrent) > 0.01 ||
			Math.abs(nextTarget - previousTarget) > 0.01;
		const resized = Math.abs(newBounding - previousBounding) > 0.01;
		if (!moved && !resized) return;

		state.height = viewHeight;
		state.width = window.innerWidth || state.width;
		state.bounding = newBounding;
		if (moved) {
			state.current = nextCurrent;
			state.target = nextTarget;
			state.previous = nextCurrent;
			if (Math.abs(nextTarget - nextCurrent) < 0.1) state.changing = false;
		}

		instance.scrollBar?.cache(state);
		instance.scrollBar?.change(state);
		instance.scenes?.forEach((sceneItem) => {
			try {
				sceneItem.change(state);
			} catch {
				// scène sans cache prêt : ignorée
			}
		});
		setRollyState(state);
		refreshMotion();
	};

	const scheduleHeightSync = () => {
		if (heightSyncFrame) return;
		heightSyncFrame = requestAnimationFrame(() => {
			heightSyncFrame = 0;
			syncContentHeight();
		});
	};

	const refresh = () => scheduleHeightSync();

	function onKeydown(event) {
		if (!instance || isRollyPaused()) return;
		if (event.metaKey || event.ctrlKey || event.altKey) return;

		const target = event.target;
		if (target?.isContentEditable) return;
		if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
		if (event.key === ' ' && target?.closest?.('button, a, summary, [role="button"]')) {
			return;
		}
		if (document.querySelector('.spl-scene.show')) return;

		const viewport = window.innerHeight;
		const current = Number(instance.state.target ?? instance.state.current ?? 0);
		let next = null;

		switch (event.key) {
			case 'ArrowDown':
				next = current + viewport * 0.12;
				break;
			case 'ArrowUp':
				next = current - viewport * 0.12;
				break;
			case 'PageDown':
			case ' ':
				next = current + viewport * 0.82;
				break;
			case 'PageUp':
				next = current - viewport * 0.82;
				break;
			case 'Home':
				next = 0;
				break;
			case 'End':
				next = instance.state.bounding;
				break;
			default:
				return;
		}

		event.preventDefault();
		scrollRollyToNumber(next);
	}

	function onFocusIn(event) {
		if (!instance || isRollyPaused()) return;
		const target = event.target;
		if (!(target instanceof HTMLElement) || target === document.body) return;
		if (
			target.closest(
				'header, .spl-scene.show, [role="dialog"], dialog, [data-mosa-chrome], .mosa-edit-ui, [data-mosa-popover], .cem-settings-root, .cem-editor-toolbar, .cem-admin-launcher, .cem-mobile-bar'
			)
		)
			return;

		const rect = target.getBoundingClientRect();
		const safeTop = 96;
		const safeBottom = window.innerHeight - 24;
		if (rect.top >= safeTop && rect.bottom <= safeBottom) return;

		const next = instance.state.current + rect.top - safeTop - 16;
		scrollRollyToNumber(Math.max(0, Math.min(next, instance.state.bounding)));
	}

	function onClick(event) {
		if (!instance) return;
		const link = event.target?.closest?.('a[href^="#"]');
		if (!link) return;
		const hash = link.getAttribute('href');
		if (!hash || hash === '#') return;
		const target = document.querySelector(hash);
		if (!target) return;

		event.preventDefault();
		scrollRollyToElement(target, -96);
		history.replaceState(null, '', hash);
	}

	import('rolly.js')
		.then(({ default: rolly }) => {
			if (cancelled) return;

			instance = rolly({
				view: node,
				native: false,
				preload: false,
				autoUpdate: true,
				ease: params.ease ?? 0.12,
				noScrollBar: false,
				virtualScroll: {
					mouseMultiplier: 1,
					touchMultiplier: 1.7,
					useKeyboard: false,
					...(params.virtualScroll || {})
				},
				scenes: {
					selector: '[data-rolly-scene]',
					speed: 1,
					...(params.scenes || {})
				},
				change: (state) => setRollyState(state),
				changeStart: (state) => setRollyState(state),
				changeEnd: (state) => setRollyState(state),
				ready: (state) => {
					document.body?.style.setProperty('--cem-native-gutter', `${nativeGutter}px`);
					document.documentElement.dataset.rolly = 'ready';
					document.documentElement.classList.add('rolly-active');
					registerRolly(instance);
					setRollyState(state);
					params.ready?.(state);
				}
			});

			registerRolly(instance);
			instance.init();
			setRollyState(instance.state);
			if (isRollyPaused()) instance.off(true);

			resizeObserver = new ResizeObserver(scheduleHeightSync);
			resizeObserver.observe(node.querySelector('[data-rolly-scene]') || node);

			window.addEventListener('load', refresh, { once: true });
			window.addEventListener('keydown', onKeydown, { passive: false });
			document.addEventListener('focusin', onFocusIn);
			document.addEventListener('click', onClick);
		})
		.catch(() => {});

	return {
		destroy() {
			cancelled = true;
			cancelAnimationFrame(heightSyncFrame);
			heightSyncFrame = 0;
			resizeObserver?.disconnect();
			window.removeEventListener('load', refresh);
			document.body?.style.removeProperty('--cem-native-gutter');
			window.removeEventListener('keydown', onKeydown);
			document.removeEventListener('focusin', onFocusIn);
			document.removeEventListener('click', onClick);
			document.documentElement.classList.remove('rolly-active');
			delete document.documentElement.dataset.rolly;
			unregisterRolly(instance);
			instance?.destroy();
			setRollyPaused(false, 'default');
			setRollyPaused(false, 'site-edit');
		}
	};
}
