<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { page as pageState } from '$app/state';
	import gsap from 'gsap';
	import { onRollyChange } from '$lib/scroll/rolly-store.js';
	import { whenSiteIntroDone } from '$lib/intro/site-intro.svelte.js';
	import {
		editor,
		computePageEntrySchedule,
		isMobileViewportNow
	} from '$lib/edit/editor.svelte.js';
	import { BASE_PATH } from '$lib/base.js';

	let { theme = {} } = $props();

	let object1 = $state(null);
	let object2 = $state(null);
	let object3 = $state(null);
	let object4 = $state(null);

	const currentTheme = $derived(editor.active && editor.site?.theme ? editor.site.theme : theme);
	// Sur mobile, la page d'accueil n'affiche que le header : les objets de fond
	// (visibles sur les pages de contenu) sont masqués sur cette page.
	let appPathname = $derived.by(() => {
		let path = pageState.url?.pathname || '/';
		if (BASE_PATH && (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`))) {
			path = path.slice(BASE_PATH.length) || '/';
		}
		return path;
	});
	const isHomeRoute = $derived(appPathname === '/');
	const isProductRoute = $derived(
		/^\/boutique\/[^/]+\/?$/.test(appPathname) && !/^\/boutique\/merci\/?$/.test(appPathname)
	);
	const isShopRoute = $derived(/^\/boutique\/?$/.test(appPathname));
	const hideForProduct = $derived(
		isProductRoute && !currentTheme?.product_show_background_objects
	);
	const hideForShop = $derived(
		isShopRoute && currentTheme?.shop_show_background_objects === false
	);
	const hideBackgroundObjects = $derived(hideForProduct || hideForShop);

	let unsubscribe = null;
	let setters = [];

	onMount(() => {
		const items = [
			{ el: object1, key: 'parallax_speed_1', fallback: 0.18 },
			{ el: object2, key: 'parallax_speed_2', fallback: 0.34 },
			{ el: object3, key: 'parallax_speed_3', fallback: 0.1 },
			{ el: object4, key: 'parallax_speed_4', fallback: 0.26 }
		].filter((item) => item.el);

		const speedOf = (key, fallback) => {
			const mobileValue = Number(currentTheme?.[`${key}_mobile`]);
			if (isMobileViewportNow() && Number.isFinite(mobileValue) && mobileValue > 0) {
				return Math.max(0, Math.min(0.95, mobileValue));
			}
			const value = Number(currentTheme?.[key]);
			return Number.isFinite(value) ? Math.max(0, Math.min(0.95, value)) : fallback;
		};

		setters = items.map((item) => gsap.quickSetter(item.el, 'y', 'px'));
		const elements = items.map((item) => item.el);

		unsubscribe = onRollyChange((state) => {
			const current = Number(state.current || 0);
			items.forEach((item, index) => {
				const speed = speedOf(item.key, item.fallback);
				setters[index](-current * (1 - speed));
			});
		});

		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		let introTweens = [];

		const playIntro = (schedule = null, { force = false } = {}) => {
			if (!elements.length) return;
			introTweens.forEach((tween) => tween?.kill());
			introTweens = [];
			gsap.killTweensOf(elements);
			if (reduce || (editor.active && !force)) {
				gsap.set(elements, { opacity: 1, clearProps: 'opacity' });
				return;
			}
			const activeSchedule = schedule || computePageEntrySchedule(currentTheme || {});
			if (!activeSchedule) {
				gsap.set(elements, { opacity: 1, clearProps: 'opacity' });
				return;
			}
			// Les objets restent strictement à leur position finale (déjà définie
			// selon le device par les variables CSS) : seule l'opacité est animée,
			// sans mise à l'échelle ni déplacement.
			gsap.set(elements, { opacity: 0 });
			introTweens.push(
				gsap.to(elements, {
					opacity: 1,
					duration: Math.max(0.05, activeSchedule.dynamic.duration / 1000),
					stagger: activeSchedule.backgroundStagger,
					delay: activeSchedule.backgroundDelay,
					ease: activeSchedule.dynamic.gsapEase,
					clearProps: 'opacity'
				})
			);
		};

		// Masque immédiatement les objets si l'animation d'entrée est active, afin
		// d'éviter tout flash avant le retrait du masque anti-flash de la page.
		if (!reduce && !editor.active && computePageEntrySchedule(currentTheme || {}) && elements.length) {
			gsap.set(elements, { opacity: 0 });
		}

		const onPageEnter = (event) => {
			document.documentElement.dataset.cemEntered = '1';
			playIntro(event?.detail?.schedule || null);
		};

		window.addEventListener('cem:page-enter', onPageEnter);
		// PageView déclenche l'événement au montage ; ce délai sert de secours
		// (page d'erreur sans PageView, par exemple), après l'éventuelle intro.
		let fallbackTimer = 0;
		let disposed = false;
		whenSiteIntroDone().then(() => {
			if (disposed) return;
			fallbackTimer = setTimeout(() => {
				if (document.documentElement.dataset.cemEntered !== '1') playIntro();
			}, 160);
		});

		const onPreviewEntry = () => {
			if (!editor.active || !editor.settingsOpen || reduce) return;
			const schedule = computePageEntrySchedule(currentTheme || {});
			playIntro(schedule, { force: true });
		};
		window.addEventListener('cem:preview-page-entry', onPreviewEntry);

		return () => {
			disposed = true;
			clearTimeout(fallbackTimer);
			introTweens.forEach((tween) => tween?.kill());
			introTweens = [];
			window.removeEventListener('cem:page-enter', onPageEnter);
			window.removeEventListener('cem:preview-page-entry', onPreviewEntry);
			unsubscribe?.();
			unsubscribe = null;
		};
	});

	onDestroy(() => {
		unsubscribe?.();
	});
</script>

{#if browser}
	<div class="background-objects" class:is-mobile-home={isHomeRoute} class:is-background-hidden={hideBackgroundObjects} aria-hidden="true">
		<div id="object-1" class="objects" bind:this={object1}>
			<span class="object-shape"></span>
		</div>
		<div id="object-2" class="objects" bind:this={object2}>
			<span class="object-shape"></span>
		</div>
		<div id="object-3" class="objects" bind:this={object3}>
			<span class="object-shape"></span>
		</div>
		<div id="object-4" class="objects" bind:this={object4}>
			<span class="object-shape"></span>
		</div>
	</div>
{/if}
