<script>
	import { onMount, onDestroy } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { browser } from '$app/environment';
	import {
		editor,
		themeStyleText,
		resolveColorValue,
		themeResponsiveNumber
	} from '$lib/edit/editor.svelte.js';
	import { initLinkFx } from '$lib/edit/link-fx.js';
	import { initFormFocusFx } from '$lib/edit/form-fx.js';
	import { createPageExitController } from '$lib/navigation/page-exit.js';
	import Header from '$lib/components/site/Header.svelte';
	import Footer from '$lib/components/site/Footer.svelte';
	import BackgroundObjects from '$lib/components/site/BackgroundObjects.svelte';
	import { rollyScene } from '$lib/actions/rolly.js';
	import { refreshRolly, resetRollyScroll, updateRollySettings } from '$lib/scroll/rolly-store.js';
	import { refreshMotion } from '$lib/scroll/motion.js';
	import { page as pageState } from '$app/state';
	import { live, syncLiveSite } from '$lib/live/live.svelte.js';
	import { loadCart } from '$lib/shop/cart.svelte.js';
	import { siteIntro, initSiteIntro } from '$lib/intro/site-intro.svelte.js';
	import SiteIntro from '$lib/components/site/SiteIntro.svelte';
	import MosaicLogoView from '$lib/components/site/MosaicLogoView.svelte';
	import { BASE_PATH } from '$lib/base.js';

	let { data, children } = $props();

	// Introduction de première arrivée / arrivée directe sur l'accueil.
	if (browser) initSiteIntro(window.location.pathname || '/', data.site?.theme || null);

	// Site effectif : données SSR/navigation complétées en direct par le flux
	// temps réel (PocketBase Realtime → SSE /api/live).
	const currentSite = $derived(live.site || data.site || {});
	const introSite = $derived(editor.active && editor.site ? editor.site : currentSite);

	$effect(() => {
		if (!browser) return;
		syncLiveSite(data.site);
	});

	// Images décoratives de fond (objets mosaïques) préchargées dès le HTML SSR.
	const BACKGROUND_OBJECT_IMAGES = [
		'/images/couleurs_mosaique_objets_1.png',
		'/images/couleurs_mosaique_objets_2_croix_1.png',
		'/images/couleurs_mosaique_objets_3_lezard.png',
		'/images/couleurs_mosaique_objets_4_marie.png'
	];

	const themeCss = $derived(themeStyleText(currentSite.theme || {}));
	const seo = $derived(currentSite.seo || {});
	const identity = $derived(currentSite.identity || {});
	const seoThemeColor = $derived(
		resolveColorValue(
			currentSite.theme || {},
			seo.theme_color || currentSite.theme?.background_color,
			'#ffffff'
		) || '#ffffff'
	);
	const canonicalBase = $derived.by(() => {
		const raw = String(seo.canonical_base || '').trim();
		return (raw || pageState.url?.origin || '').replace(/\/+$/, '');
	});
	const gtmId = $derived.by(() => {
		const raw = String(seo.gtm_id || '').trim();
		return /^GTM-[A-Z0-9]+$/i.test(raw) ? raw.toUpperCase() : '';
	});
	const introEnabled = $derived(currentSite.theme?.page_animation?.enabled !== false);
	const introScript =
		"(function(){try{var d=document.documentElement;if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;d.classList.add('cem-intro-pending','cem-intro-running');setTimeout(function(){d.classList.remove('cem-intro-pending','cem-intro-running');},4000);}catch(e){}})();";
	const jsonLdHtml = $derived.by(() => {
		const base = canonicalBase;
		const siteName = seo.site_name || identity.logo_line1 || 'Couleurs En Mosaïque';
		const sameAs = String(seo.same_as || '')
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter((line) => /^https?:\/\//i.test(line));
		const ogImage = String(seo.og_image || '').trim();
		const image = ogImage
			? /^https?:\/\//i.test(ogImage)
				? ogImage
				: `${base}${ogImage.startsWith('/') ? ogImage : `/${ogImage}`}`
			: `${base}/images/atelier-mosaique-1.jpg`;
		const organization = {
			'@type': seo.business_type || 'LocalBusiness',
			'@id': `${base}/#organization`,
			name: siteName,
			url: `${base}/`,
			image,
			description: seo.description || '',
			telephone: String(identity.phone_href || '').replace(/^tel:/i, '') || identity.phone || '',
			email: identity.email || '',
			priceRange: seo.price_range || '',
			address: {
				'@type': 'PostalAddress',
				streetAddress: seo.street_address || identity.address_line1 || '',
				postalCode: seo.postal_code || '',
				addressLocality: seo.city || identity.address_line2 || '',
				addressRegion: seo.region || '',
				addressCountry: seo.country || 'FR'
			},
			areaServed: seo.city || '',
			openingHours: seo.opening_hours || '',
			founder: seo.author || identity.author_name
				? { '@type': 'Person', name: seo.author || identity.author_name }
				: undefined,
			sameAs: sameAs.length ? sameAs : undefined
		};
		const website = {
			'@type': 'WebSite',
			'@id': `${base}/#website`,
			url: `${base}/`,
			name: siteName,
			inLanguage: String(seo.locale || 'fr_FR').replace('_', '-'),
			publisher: { '@id': `${base}/#organization` }
		};
		const pruneEmpty = (value) => {
			if (Array.isArray(value)) {
				const list = value.map(pruneEmpty).filter((item) => item !== undefined);
				return list.length ? list : undefined;
			}
			if (value && typeof value === 'object') {
				const out = {};
				for (const [key, item] of Object.entries(value)) {
					const clean = pruneEmpty(item);
					if (clean !== undefined) out[key] = clean;
				}
				return Object.keys(out).length ? out : undefined;
			}
			if (value === undefined || value === null || value === '') return undefined;
			return value;
		};
		const payload = pruneEmpty({ '@context': 'https://schema.org', '@graph': [organization, website] });
		return JSON.stringify(payload).replace(/</g, '\\u003c');
	});
	const gtmHtml = $derived.by(() => {
		if (!gtmId) return '';
		const open = '<' + 'script>';
		const close = '<' + '/script>';
		return (
			open +
			`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');` +
			close
		);
	});
	const rollyParams = $derived.by(() => {
		const theme = currentSite.theme || {};
		return {
			ease: themeResponsiveNumber(theme, 'rolly_ease', 0.12),
			virtualScroll: {
				mouseMultiplier: themeResponsiveNumber(theme, 'rolly_mouse_multiplier', 1),
				touchMultiplier: themeResponsiveNumber(theme, 'rolly_touch_multiplier', 1.7)
			}
		};
	});

	$effect(() => {
		if (!browser) return;
		updateRollySettings({
			ease: rollyParams.ease,
			mouseMultiplier: rollyParams.virtualScroll.mouseMultiplier,
			touchMultiplier: rollyParams.virtualScroll.touchMultiplier
		});
	});

	let stopLinkFx = null;
	let stopFormFocusFx = null;
	let pageExit = null;
	// L'éditeur (et ses panneaux) n'est chargé que pour un membre de l'équipe
	// autorisé à modifier le site : les visiteurs publics n'ont pas à télécharger ces modules.
	let EditorLayer = $state(null);

	afterNavigate((navigation) => {
		pageExit?.onAfterNavigate(navigation?.to?.url?.href || location.href);
		resetRollyScroll();
		requestAnimationFrame(() => {
			refreshRolly();
			refreshMotion();
		});
	});

	const liveTheme = () =>
		(editor.active && editor.site?.theme) || live.site?.theme || pageState.data?.site?.theme || {};
	// Sur mobile, la page d'accueil (/) affiche le header complet ; les autres
	// pages affichent une barre compacte (logo + hamburger) et masquent le header.
	const isHomeRoute = $derived((pageState.url?.pathname || '/') === '/');
	const appPathname = $derived.by(() => {
		let path = pageState.url?.pathname || '/';
		if (BASE_PATH && (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`))) {
			path = path.slice(BASE_PATH.length) || '/';
		}
		return path;
	});
	const isBoutiqueWide = $derived(
		appPathname === '/boutique' ||
			appPathname.startsWith('/boutique/') ||
			appPathname === '/realisations' ||
			appPathname.startsWith('/realisations/')
	);

	onMount(() => {
		loadCart();
		if (data.user) {
			import('$lib/components/site/EditorLayer.svelte')
				.then((mod) => {
					EditorLayer = mod.default;
				})
				.catch((error) => {
					console.warn('[editeur] chargement impossible :', error?.message || error);
				});
		}
		stopLinkFx = initLinkFx({
			getTheme: liveTheme,
			canPreview: () => true
		});
		stopFormFocusFx = initFormFocusFx({ getTheme: liveTheme });
		pageExit = createPageExitController({
			getTheme: liveTheme,
			isBlocked: () => Boolean(editor.active)
		});
	});
	onDestroy(() => {
		stopLinkFx?.();
		stopFormFocusFx?.();
		pageExit?.destroy();
	});
</script>

<svelte:head>
	<meta name="theme-color" content={seoThemeColor} />
	{#if introEnabled}{@html `<script>${introScript}</script>`}{/if}
	{#if seo.google_verification}<meta name="google-site-verification" content={seo.google_verification} />{/if}
	{#if seo.bing_verification}<meta name="msvalidate.01" content={seo.bing_verification} />{/if}
	{@html `<script type="application/ld+json">${jsonLdHtml}</script>`}
	{#if gtmHtml}{@html gtmHtml}{/if}
	{@html `<style id="cem-theme-vars">${themeCss}</style>`}
	{#each data.themeFonts?.preloads || [] as preload (preload.href)}
		<link rel="preload" as="font" type={preload.type} href={preload.href} crossorigin="anonymous" />
	{/each}
	{#each BACKGROUND_OBJECT_IMAGES as src (src)}
		<link rel="preload" as="image" href={src} />
	{/each}
	{#each data.themeFonts?.cssUrls || [] as url (url)}
		<link rel="stylesheet" href={url} data-cem-font={url} />
	{/each}
</svelte:head>

<BackgroundObjects theme={currentSite.theme || {}} />

<div class="site-shell" use:rollyScene={rollyParams} inert={siteIntro.active}>
	<div
		class="cem-site"
		class:cem-mobile-content={!isHomeRoute}
		class:cem-mobile-home={isHomeRoute}
		class:cem-boutique-wide={isBoutiqueWide}
		data-rolly-scene
	>
		<Header site={currentSite} user={data.user} isHome={isHomeRoute} />
		<main id="contenu">
			{@render children()}
		</main>
		<Footer site={currentSite} />
	</div>
</div>

<SiteIntro site={introSite} />
<MosaicLogoView site={introSite} />
{#if EditorLayer}
	<EditorLayer user={data.user} site={currentSite} canUseAi={Boolean(data.canUseEditorAi)} />
{/if}
