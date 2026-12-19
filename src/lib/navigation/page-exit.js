import { browser } from '$app/environment';
import { goto, preloadData } from '$app/navigation';
import gsap from 'gsap';
import { computePageExitSchedule, HEADER_INTRO_SELECTOR } from '$lib/edit/editor.svelte.js';
import { collectDocImageUrls, preloadImages } from '$lib/navigation/image-preload.js';

const CONTENT_SELECTOR =
	'h1, h2, h3, h4, p, figure.wp-block-image, .wp-block-gallery, ul.wp-block-list, ol.wp-block-list, .wp-block-buttons';
const MOBILE_MEDIA = '(max-width: 1023px), (max-height: 767px)';

function collectContentItems(main) {
	if (!main) return [];
	return Array.from(main.querySelectorAll(CONTENT_SELECTOR)).filter((el) => {
		if (el.closest('.cem-edit-controls, .cem-block-tools, .cem-editor-toolbar')) return false;
		if (el.matches('p') && el.closest('.wp-block-button')) return false;
		if (el.matches('figure.wp-block-image') && el.closest('.wp-block-gallery')) return false;
		if (el.matches('.wp-block-gallery') && el.closest('figure.wp-block-image')) return false;
		if (el.matches('p') && el.closest('.wpcf7-response-output')) return false;
		return true;
	});
}

/**
 * Animation de sortie de page : au clic sur un lien interne, les éléments du
 * contenu disparaissent de haut en bas, la page cible est préchargée pendant
 * l'animation, puis seulement la nouvelle page est affichée (son entrée est
 * ensuite jouée par PageView, sans rejouer l'en-tête ni les objets de fond).
 */
export function createPageExitController({ getTheme, isBlocked }) {
	if (!browser) return { destroy() {} };

	let busy = false;
	const warmedPages = new Set();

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

	// Au survol (ou focus) d'un lien interne, les données de la page cible puis ses
	// images sont préchargées : elles sont ainsi déjà en cache quand on clique.
	function warmPageImages(event) {
		if (isBlocked?.()) return;
		const target = event.target instanceof Element ? event.target : null;
		const anchor = target?.closest('a[href]');
		if (!anchor || !anchor.closest('.cem-site')) return;
		if (anchor.closest('.cem-edit-controls, .cem-block-tools, .cem-editor-toolbar, .cem-settings-root')) {
			return;
		}
		const url = internalNavigationUrl(anchor);
		if (!url) return;
		const key = `${url.pathname}${url.search}`;
		if (warmedPages.has(key)) return;
		warmedPages.add(key);
		preloadData(url)
			.then((result) => {
				if (result?.type !== 'loaded') return;
				const urls = collectDocImageUrls(result.data?.page?.doc);
				if (urls.length) preloadImages(urls, { timeout: 5000 });
			})
			.catch(() => {});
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

		const main = document.querySelector('.cem-site main');
		// Sur mobile, si le header est visible (page d'accueil ou header ouvert en
		// superposition via le hamburger), ce sont le header et ses éléments qui se
		// cachent avant le chargement de la page demandée. Sinon, le contenu sort.
		const isMobile = window.matchMedia(MOBILE_MEDIA).matches;
		const header = document.querySelector('.cem-site > header');
		const headerVisible = Boolean(
			isMobile &&
				header &&
				(location.pathname === '/' || header.classList.contains('is-mobile-open'))
		);
		const items = headerVisible
			? Array.from(header.querySelectorAll(HEADER_INTRO_SELECTOR))
			: collectContentItems(main);
		if (!items.length) return;
		// Les éléments disparaissent de haut en bas.
		items.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);

		event.preventDefault();
		event.stopImmediatePropagation();
		busy = true;

		const root = document.documentElement;
		root.classList.add('cem-page-exiting');
		if (main) main.style.pointerEvents = 'none';

		// Préchargement des données puis des images de la page cible pendant
		// l'animation de sortie : la nouvelle page s'affiche avec ses images prêtes.
		const preloadPromise = Promise.resolve()
			.then(() => preloadData(url))
			.then(async (result) => {
				if (result?.type !== 'loaded') return;
				const urls = collectDocImageUrls(result.data?.page?.doc);
				if (urls.length) await preloadImages(urls, { timeout: 2600 });
			})
			.catch(() => {});

		const totalMs = (plan.duration + plan.stagger * Math.max(0, items.length - 1)) * 1000 + 1200;
		const animationDone = new Promise((resolve) => {
			let settled = false;
			const finish = () => {
				if (settled) return;
				settled = true;
				resolve();
			};
			gsap.to(items, {
				opacity: 0,
				y: -20,
				duration: plan.duration,
				stagger: plan.stagger,
				ease: plan.dynamic.gsapEase,
				force3D: true,
				onComplete: finish
			});
			setTimeout(finish, totalMs);
		});

		(async () => {
			try {
				await animationDone;
				// Laisse au préchargement un court instant supplémentaire s'il est presque terminé.
				await Promise.race([preloadPromise, new Promise((resolve) => setTimeout(resolve, 1400))]);
				const destination = `${url.pathname}${url.search}${url.hash}`;
				await goto(destination, { noScroll: true, keepFocus: true });
				root.classList.remove('cem-page-exiting');
				const newMain = document.querySelector('.cem-site main');
				if (newMain) newMain.style.pointerEvents = '';
			} catch {
				// En cas d'échec de navigation, on remet le contenu en place.
				gsap.killTweensOf(items);
				gsap.to(items, {
					opacity: 1,
					y: 0,
					duration: 0.3,
					ease: 'power2.out',
					clearProps: 'opacity,transform'
				});
				root.classList.remove('cem-page-exiting');
				if (main) main.style.pointerEvents = '';
			} finally {
				busy = false;
			}
		})();
	}

	window.addEventListener('click', onClick, true);
	window.addEventListener('pointerover', warmPageImages, { passive: true });
	window.addEventListener('focusin', warmPageImages, { passive: true });

	return {
		destroy() {
			window.removeEventListener('click', onClick, true);
			window.removeEventListener('pointerover', warmPageImages);
			window.removeEventListener('focusin', warmPageImages);
		}
	};
}
