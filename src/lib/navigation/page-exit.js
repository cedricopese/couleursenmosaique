import { browser } from '$app/environment';
import { goto, preloadData } from '$app/navigation';
import gsap from 'gsap';
import { computePageExitSchedule, HEADER_INTRO_SELECTOR } from '$lib/edit/editor.svelte.js';
import { collectDocImageUrls, preloadImages } from '$lib/navigation/image-preload.js';
import { collectContentItems } from '$lib/navigation/content-items.js';
import { resetRollyScroll } from '$lib/scroll/rolly-store.js';

const MOBILE_MEDIA = '(max-width: 1023px), (max-height: 767px)';
const HISTORY_INDEX_KEY = 'sveltekit:history';
const PAGE_URL_KEY = 'sveltekit:pageurl';

/**
 * Animation de sortie de page : au clic sur un lien interne ou lors d'une
 * navigation par l'historique (précédent / suivant), les éléments du contenu
 * disparaissent de haut en bas, la page cible est préchargée pendant
 * l'animation, puis seulement la nouvelle page est affichée (son entrée est
 * ensuite jouée par PageView, sans rejouer l'en-tête ni les objets de fond).
 */
export function createPageExitController({ getTheme, isBlocked }) {
	if (!browser) return { destroy() {}, onAfterNavigate() {} };

	let busy = false;
	let mode = null; // 'click' | 'pop' | null
	let currentUrl = new URL(location.href);
	const warmedPages = new Set();
	let pendingPopState = null;
	let syntheticPop = false;
	let fallbackTimer = 0;
	let hoverTimer = 0;
	let hoverKey = '';
	const warmingPages = new Set();

	function collectExitTargets() {
		const main = document.querySelector('.cem-site main');
		const backgroundObjects = Array.from(document.querySelectorAll('.background-objects .objects'));
		// Sur mobile, si le header est visible (page d'accueil ou header ouvert en
		// superposition via le hamburger), ce sont le header et ses éléments qui se
		// cachent avant le chargement de la page demandée. Sinon, le contenu sort.
		const isMobile = window.matchMedia(MOBILE_MEDIA).matches;
		const header = document.querySelector('.cem-site > header');
		const headerVisible = Boolean(
			isMobile &&
				header &&
				(currentUrl.pathname === '/' || header.classList.contains('is-mobile-open'))
		);
		const items = main
			? headerVisible
				? Array.from(header.querySelectorAll(HEADER_INTRO_SELECTOR))
				: collectContentItems(main)
			: [];
		// Les éléments disparaissent de haut en bas.
		items.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
		return { main, items, backgroundObjects };
	}

	function playExit(items, backgroundObjects, plan) {
		return new Promise((resolve) => {
			let settled = false;
			const finish = () => {
				if (settled) return;
				settled = true;
				resolve();
			};
			gsap.killTweensOf([...items, ...backgroundObjects]);
			const timeline = gsap.timeline({ onComplete: finish });
			if (items.length) {
				timeline.to(
					items,
					{
						opacity: 0,
						y: -20,
						duration: plan.duration,
						stagger: plan.stagger,
						ease: plan.dynamic.gsapEase,
						force3D: true
					},
					0
				);
			}
			if (backgroundObjects.length) {
				timeline.to(
					backgroundObjects,
					{
						opacity: 0,
						duration: plan.duration,
						stagger: plan.stagger,
						ease: plan.dynamic.gsapEase,
						force3D: true
					},
					0
				);
			}
			const totalItems = Math.max(items.length, backgroundObjects.length);
			const totalMs = (plan.duration + plan.stagger * Math.max(0, totalItems - 1)) * 1000 + 1200;
			setTimeout(finish, totalMs);
		});
	}

	function restoreContent(items, backgroundObjects, main) {
		gsap.killTweensOf([...items, ...backgroundObjects]);
		if (items.length) {
			gsap.to(items, {
				opacity: 1,
				y: 0,
				duration: 0.3,
				ease: 'power2.out',
				clearProps: 'opacity,transform'
			});
		}
		if (backgroundObjects.length) {
			gsap.to(backgroundObjects, {
				opacity: 1,
				duration: 0.3,
				ease: 'power2.out',
				clearProps: 'opacity'
			});
		}
		document.documentElement.classList.remove('cem-page-exiting');
		if (main) main.style.pointerEvents = '';
	}

	// Préchargement des données puis des images de la page cible pendant
	// l'animation de sortie : la nouvelle page s'affiche avec ses images prêtes.
	function preloadTarget(url) {
		return Promise.resolve()
			.then(() => preloadData(url))
			.then(async (result) => {
				if (result?.type !== 'loaded') return;
				const urls = collectDocImageUrls(result.data?.page?.doc, result.data?.site);
				if (urls.length) await preloadImages(urls, { timeout: 2600 });
			})
			.catch(() => {});
	}

	function internalNavigationUrl(anchor) {
		if (!anchor) return null;
		if (anchor.hasAttribute('download')) return null;
		const anchorTarget = anchor.getAttribute('target');
		if (anchorTarget && anchorTarget !== '_self') return null;
		let url;
		try {
			url = new URL(anchor.getAttribute('href'), location.href);
		} catch {
			return null;
		}
		if (url.origin !== location.origin) return null;
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
		if (/^\/(api|admin|auth|pb|fonts)(\/|$)/.test(url.pathname)) return null;
		if (url.pathname === location.pathname && url.search === location.search) return null;
		return url;
	}

	function cancelHoverWarm() {
		if (hoverTimer) {
			clearTimeout(hoverTimer);
			hoverTimer = 0;
		}
		hoverKey = '';
	}

	// Au survol (ou focus) d'un lien interne, on précharge uniquement les données
	// de la page cible, après un court délai et sans télécharger ses images :
	// cela évite une rafale de requêtes (et plusieurs Mo d'images) quand le
	// pointeur traverse simplement le menu. Les images sont préchargées au clic,
	// pendant l'animation de sortie.
	function warmPageData(event) {
		if (isBlocked?.()) {
			cancelHoverWarm();
			return;
		}
		const target = event.target instanceof Element ? event.target : null;
		const anchor = target?.closest('a[href]');
		if (!anchor || !anchor.closest('.cem-site')) {
			cancelHoverWarm();
			return;
		}
		if (anchor.closest('.cem-edit-controls, .cem-block-tools, .cem-editor-toolbar, .cem-settings-root')) {
			cancelHoverWarm();
			return;
		}
		const url = internalNavigationUrl(anchor);
		if (!url) {
			cancelHoverWarm();
			return;
		}
		const key = `${url.pathname}${url.search}`;
		if (key === hoverKey || warmedPages.has(key) || warmingPages.has(key)) return;
		cancelHoverWarm();
		hoverKey = key;
		hoverTimer = window.setTimeout(() => {
			hoverTimer = 0;
			if (warmedPages.has(key) || warmingPages.has(key)) return;
			warmingPages.add(key);
			preloadData(url)
				.then((result) => {
					warmingPages.delete(key);
					if (result?.type === 'loaded') warmedPages.add(key);
				})
				.catch(() => {
					warmingPages.delete(key);
				});
		}, 160);
	}

	function onClick(event) {
		if (busy || event.defaultPrevented) return;
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		if (isBlocked?.()) return;
		const target = event.target instanceof Element ? event.target : null;
		if (!target || target.isContentEditable) return;
		const anchor = target.closest('a[href]');
		if (!anchor) return;
		if (!anchor.closest('.cem-site')) return;
		if (anchor.hasAttribute('download')) return;
		const anchorTarget = anchor.getAttribute('target');
		if (anchorTarget && anchorTarget !== '_self') return;
		if (
			anchor.closest(
				'.cem-edit-controls, .cem-block-tools, .cem-editor-toolbar, .cem-admin-launcher, .cem-settings-root, .spl-scene, #spotlight'
			)
		) {
			return;
		}
		if (anchor.dataset.noPageExit !== undefined) return;

		let url;
		try {
			url = new URL(anchor.getAttribute('href'), location.href);
		} catch {
			return;
		}
		if (url.origin !== location.origin) return;
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
		if (/^\/(api|admin|auth|pb|fonts)(\/|$)/.test(url.pathname)) return;
		// Même page (ancre, filtre…) : pas d'animation de sortie.
		if (url.pathname === location.pathname && url.search === location.search) return;

		const plan = computePageExitSchedule(getTheme() || {});
		if (!plan) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		const { main, items, backgroundObjects } = collectExitTargets();
		if (!items.length && !backgroundObjects.length) return;

		event.preventDefault();
		event.stopImmediatePropagation();
		busy = true;
		mode = 'click';

		const root = document.documentElement;
		root.classList.add('cem-page-exiting');
		if (main) main.style.pointerEvents = 'none';

		const preloadPromise = preloadTarget(url);
		const animationDone = playExit(items, backgroundObjects, plan);

		(async () => {
			try {
				await animationDone;
				// Laisse au préchargement un court instant supplémentaire s'il est presque terminé.
				await Promise.race([preloadPromise, new Promise((resolve) => setTimeout(resolve, 1400))]);
				resetRollyScroll();
				const destination = `${url.pathname}${url.search}${url.hash}`;
				await goto(destination, { noScroll: true, keepFocus: true });
				root.classList.remove('cem-page-exiting');
				const newMain = document.querySelector('.cem-site main');
				if (newMain) newMain.style.pointerEvents = '';
			} catch {
				// En cas d'échec de navigation, on remet le contenu en place.
				restoreContent(items, backgroundObjects, main);
			} finally {
				busy = false;
				mode = null;
				flushPendingPop();
			}
		})();
	}

	// Rejoue l'événement popstate (après l'animation de sortie ou une navigation
	// en cours) pour laisser SvelteKit effectuer le changement de page côté client.
	function dispatchSyntheticPopState(state) {
		syntheticPop = true;
		try {
			window.dispatchEvent(new PopStateEvent('popstate', { state }));
		} finally {
			syntheticPop = false;
		}
	}

	function flushPendingPop() {
		if (busy || !pendingPopState) return;
		const state = pendingPopState;
		pendingPopState = null;
		busy = true;
		mode = 'pop';
		dispatchSyntheticPopState(state);
		armPopFallback();
	}

	function armPopFallback() {
		clearTimeout(fallbackTimer);
		fallbackTimer = window.setTimeout(() => {
			if (mode !== 'pop') return;
			busy = false;
			mode = null;
			document.documentElement.classList.remove('cem-page-exiting');
			const newMain = document.querySelector('.cem-site main');
			if (newMain) newMain.style.pointerEvents = '';
			flushPendingPop();
		}, 4000);
	}

	function onPopState(event) {
		if (syntheticPop) return;
		if (event.defaultPrevented) return;
		const state = event.state;
		if (!state || typeof state[HISTORY_INDEX_KEY] !== 'number') return;
		if (isBlocked?.()) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		const target = new URL(state[PAGE_URL_KEY] || location.href, location.href);
		// Même chemin (pagination ?page=…, filtres, ancre…) : SvelteKit gère
		// seul la navigation interne, sans animation de sortie de page entière.
		if (target.pathname === currentUrl.pathname) {
			currentUrl = target;
			return;
		}
		if (busy) {
			event.stopImmediatePropagation();
			pendingPopState = state;
			return;
		}
		const plan = computePageExitSchedule(getTheme() || {});
		const { main, items, backgroundObjects } = collectExitTargets();
		if (!plan || (!items.length && !backgroundObjects.length)) return;

		// On empêche SvelteKit de traiter le popstate immédiatement : la sortie
		// de la page courante est jouée d'abord, puis l'événement est rejoué.
		event.stopImmediatePropagation();
		busy = true;
		mode = 'pop';

		const root = document.documentElement;
		root.classList.add('cem-page-exiting');
		if (main) main.style.pointerEvents = 'none';

		const preloadPromise = preloadTarget(target);
		const animationDone = playExit(items, backgroundObjects, plan);

		(async () => {
			try {
				await animationDone;
				await Promise.race([preloadPromise, new Promise((resolve) => setTimeout(resolve, 1400))]);
				resetRollyScroll();
				dispatchSyntheticPopState(state);
				if (mode === 'pop') armPopFallback();
			} catch {
				restoreContent(items, backgroundObjects, main);
				busy = false;
				mode = null;
				flushPendingPop();
			}
		})();
	}

	function onAfterNavigate(url) {
		if (url) {
			try {
				currentUrl = new URL(String(url), location.href);
			} catch {
				// URL invalide : on conserve la dernière URL connue.
			}
		}
		if (mode !== 'pop') return;
		clearTimeout(fallbackTimer);
		mode = null;
		busy = false;
		document.documentElement.classList.remove('cem-page-exiting');
		const newMain = document.querySelector('.cem-site main');
		if (newMain) newMain.style.pointerEvents = '';
		flushPendingPop();
	}

	window.addEventListener('click', onClick, true);
	window.addEventListener('popstate', onPopState, true);
	window.addEventListener('pointerover', warmPageData, { passive: true });
	window.addEventListener('focusin', warmPageData, { passive: true });

	return {
		onAfterNavigate,
		destroy() {
			clearTimeout(fallbackTimer);
			cancelHoverWarm();
			window.removeEventListener('click', onClick, true);
			window.removeEventListener('popstate', onPopState, true);
			window.removeEventListener('pointerover', warmPageData);
			window.removeEventListener('focusin', warmPageData);
		}
	};
}
