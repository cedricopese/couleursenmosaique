<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { page as pageState } from '$app/state';
	import gsap from 'gsap';
	import { editor, computePageEntrySchedule } from '$lib/edit/editor.svelte.js';
	import { setupContentParallax } from '$lib/scroll/content-parallax.js';
	import {
		collectDocImageUrls,
		preloadImages,
		setInitialPageImagesPromise
	} from '$lib/navigation/image-preload.js';
	import { live } from '$lib/live/live.svelte.js';
	import { whenSiteIntroDone } from '$lib/intro/site-intro.svelte.js';
	import EditableText from './EditableText.svelte';
	import AnimatedH1 from './AnimatedH1.svelte';
	import PageBlocks from './PageBlocks.svelte';

	let { page } = $props();
	// Horodatage de montage : seuls les événements live postérieurs prennent le
	// pas sur le document chargé côté serveur (toujours à jour).
	const mountedAt = Date.now();
	let introTween = null;
	let enterFrame = 0;
	let finishTimer = 0;
	let introOwner = null;
	let parallaxCtl = null;
	let destroyed = false;

	const PARALLAX_KEYS = [
		'rolly_parallax_heading',
		'rolly_parallax_paragraph',
		'rolly_parallax_image',
		'rolly_parallax_gallery',
		'rolly_parallax_list',
		'rolly_parallax_buttons'
	];
	const parallaxSignature = $derived.by(() => {
		const theme =
			(editor.active && editor.site?.theme) ||
			live.site?.theme ||
			pageState.data?.site?.theme ||
			{};
		return JSON.stringify(PARALLAX_KEYS.map((key) => Number(theme[key]) || 0));
	});

	$effect(() => {
		// Aperçu en direct : toute modification d'un décalage parallaxe est
		// appliquée immédiatement (y compris pendant que le panneau est ouvert).
		void parallaxSignature;
		void (editor.active && editor.settingsOpen);
		parallaxCtl?.refresh();
	});

	function beginIntroRunning() {
		const html = document.documentElement;
		introOwner = `${Date.now()}-${Math.random()}`;
		html._cemIntroOwner = introOwner;
		html.classList.add('cem-intro-running');
	}

	function finishIntro() {
		if (!browser) return;
		const html = document.documentElement;
		if (!introOwner || html._cemIntroOwner !== introOwner) return;
		html.classList.remove('cem-intro-pending', 'cem-intro-running');
		delete html._cemIntroOwner;
		introOwner = null;
	}

	function clearIntroPending() {
		if (!browser) return;
		const html = document.documentElement;
		html.classList.remove('cem-intro-pending', 'cem-intro-running');
		delete html._cemIntroOwner;
	}

	const livePage = $derived(live.pages[page.slug] || null);
	const doc = $derived(
		editor.active && editor.page && editor.page.slug === page.slug
			? editor.page.doc
			: livePage && livePage.at >= mountedAt
				? livePage.doc
				: page.doc
	);
	const site = $derived(
		editor.active && editor.site ? editor.site : live.site || pageState.data?.site || {}
	);
	// Images de la page préchargées dès le HTML SSR (links rel=preload) puis en JS.
	const pageImageUrls = $derived(collectDocImageUrls(doc));
	const siteSeo = $derived(site.seo || {});
	const identity = $derived(site.identity || {});
	const pageSeo = $derived(doc?.seo || {});
	const isHome = $derived(page.slug === 'atelier');

	const canonicalBase = $derived.by(() => {
		const raw = String(siteSeo.canonical_base || '').trim();
		const fallbackOrigin = pageState.url?.origin || '';
		return (raw || fallbackOrigin).replace(/\/+$/, '');
	});
	const canonicalUrl = $derived.by(() => {
		if (!canonicalBase) return '';
		if (isHome) return `${canonicalBase}/`;
		const path = `/${String(page.slug || '').replace(/^\/+|\/+$/g, '')}`;
		return `${canonicalBase}${path}`;
	});
	const siteName = $derived(siteSeo.site_name || identity.logo_line1 || 'Couleurs En Mosaïque');
	const metaTitle = $derived.by(() => {
		const custom = String(pageSeo.title || '').trim();
		if (custom) return custom;
		const rawTitle = String(doc?.title || page.title || '').trim() || siteName;
		if (isHome) {
			return String(siteSeo.default_title || '').trim() || `${rawTitle} — ${siteName}`;
		}
		const template = String(siteSeo.title_template || '%s — ' + siteName);
		return template.includes('%s') ? template.replace('%s', rawTitle) : `${rawTitle} — ${siteName}`;
	});
	const metaDescription = $derived(
		String(pageSeo.description || siteSeo.description || '').trim() || description(doc)
	);
	const metaKeywords = $derived(String(siteSeo.keywords || '').trim());
	const metaRobots = $derived(
		siteSeo.robots_index === false || pageSeo.robots === 'noindex'
			? 'noindex, nofollow'
			: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
	);
	const ogImage = $derived.by(() => {
		const raw = String(pageSeo.og_image || siteSeo.og_image || '/images/atelier-mosaique-1.jpg').trim();
		if (!raw) return '';
		if (/^https?:\/\//i.test(raw)) return raw;
		return `${canonicalBase}${raw.startsWith('/') ? raw : `/${raw}`}`;
	});
	const twitterHandle = $derived.by(() => {
		const raw = String(siteSeo.twitter_handle || '').trim();
		if (!raw) return '';
		return raw.startsWith('@') ? raw : `@${raw}`;
	});
	const locale = $derived(siteSeo.locale || 'fr_FR');

	function setTitle(value) {
		if (editor.active && editor.page && editor.page.slug === page.slug) {
			editor.page.doc.title = value;
		}
	}

	function collectContentItems(main) {
		if (!main) return [];
		// Les champs de formulaire (p / blocs boutons du formulaire) sont inclus
		// dans le flux et animés un par un, rapidement, dans l'ordre du DOM.
		const selector =
			'h1, h2, h3, h4, p, figure.wp-block-image, .wp-block-gallery, ul.wp-block-list, ol.wp-block-list, .wp-block-buttons';
		return Array.from(main.querySelectorAll(selector)).filter((el) => {
			if (el.closest('.cem-edit-controls, .cem-block-tools, .cem-editor-toolbar')) return false;
			if (el.matches('p') && el.closest('.wp-block-button')) return false;
			if (el.matches('figure.wp-block-image') && el.closest('.wp-block-gallery')) return false;
			if (el.matches('.wp-block-gallery') && el.closest('figure.wp-block-image')) return false;
			if (el.matches('p') && el.closest('.wpcf7-response-output')) return false;
			return true;
		});
	}

	function animateContentItems(items, schedule) {
		// Les transitions CSS de survol sont neutralisées pendant l'entrée GSAP
		// pour que `gsap.set(opacity: 0)` soit immédiat (pas de fondu parasite).
		beginIntroRunning();
		gsap.killTweensOf(items);
		gsap.set(items, { y: 26, opacity: 0 });
		const baseDuration = Math.max(
			0.05,
			schedule.contentDuration ?? schedule.dynamic.duration / 1000
		);
		const baseStagger = Math.max(0, schedule.contentStagger ?? schedule.dynamic.stagger / 1000);
		// Formulaires : affichage rapide champ par champ (décalage court).
		const formDuration = Math.max(0.18, Math.min(baseDuration, 0.42));
		const formStagger = Math.max(0.025, Math.min(baseStagger || 0.06, 0.06));
		const timeline = gsap.timeline({
			delay: schedule.contentDelay,
			onStart: () => {
				if (browser) window.dispatchEvent(new CustomEvent('cem:page-h1-animate'));
			},
			onComplete: finishIntro
		});
		let position = 0;
		for (const el of items) {
			const isFormField = Boolean(el.closest('.wpcf7-form'));
			timeline.to(
				el,
				{
					y: 0,
					opacity: 1,
					duration: isFormField ? formDuration : baseDuration,
					ease: schedule.dynamic.gsapEase,
					clearProps: 'transform,opacity'
				},
				position
			);
			position += isFormField ? formStagger : baseStagger;
		}
		introTween = timeline;
	}

	// Rejoue l'animation d'entrée complète (header + contenu + objets) pour
	// l'aperçu en direct pendant l'édition des paramètres d'animation.
	function replayEntryPreview() {
		if (!browser || !editor.active || !editor.settingsOpen) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		introTween?.kill();
		introTween = null;
		const theme = editor.site?.theme || {};
		const previewSchedule = computePageEntrySchedule(theme, { navigation: false });
		const main = document.querySelector('.cem-site main');
		const items = collectContentItems(main);
		if (!previewSchedule) {
			gsap.killTweensOf(items);
			if (items.length) gsap.set(items, { clearProps: 'transform,opacity' });
			finishIntro();
			return;
		}
		if (items.length) animateContentItems(items, previewSchedule);
	}

	onMount(() => {
		if (!browser) return;
		destroyed = false;
		const html = document.documentElement;
		// Première visite complète du site ou navigation interne (SvelteKit) :
		// le layout, le header et les objets de fond persistent, seul le contenu
		// de la nouvelle page est monté et animé.
		const isInitialLoad = html.dataset.cemBooted !== '1';
		html.dataset.cemBooted = '1';
		window.addEventListener('cem:preview-page-entry', replayEntryPreview);

		const main = document.querySelector('.cem-site main');

		// Parallaxe des éléments du contenu pilotée par le scroll Rolly.
		// Active aussi pendant l'aperçu du panneau de réglages (panneau ouvert).
		parallaxCtl?.destroy();
		parallaxCtl = setupContentParallax(main, {
			getTheme: () =>
				(editor.active && editor.site?.theme) ||
				live.site?.theme ||
				pageState.data?.site?.theme ||
				{},
			isActive: () => !editor.active || editor.settingsOpen
		});

		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce || editor.active) {
			setInitialPageImagesPromise(null);
			if (isInitialLoad) clearIntroPending();
			return;
		}

		const theme = (live.site || pageState.data?.site || {}).theme || {};
		const schedule = computePageEntrySchedule(theme, { navigation: !isInitialLoad });
		if (!schedule) {
			setInitialPageImagesPromise(null);
			if (isInitialLoad) clearIntroPending();
			if (!editor.active) {
				requestAnimationFrame(() => {
					if (!destroyed) window.dispatchEvent(new CustomEvent('cem:page-h1-animate'));
				});
			}
			return;
		}

		const items = collectContentItems(main);
		// Masque immédiatement le contenu (sans flash) le temps du préchargement
		// des images, puis l'animation d'entrée repart de cet état.
		if (items.length) {
			beginIntroRunning();
			gsap.killTweensOf(items);
			gsap.set(items, { y: 26, opacity: 0 });
		}
		// Toutes les images de la page (document + DOM) sont préchargées avant de
		// lancer l'animation d'entrée, avec un délai maximum pour ne pas bloquer.
		const domImages = main
			? Array.from(main.querySelectorAll('img')).map(
					(img) => img.currentSrc || img.getAttribute('src') || img.src || ''
				)
			: [];
		const preloadPromise = items.length
			? preloadImages([...pageImageUrls, ...domImages], { timeout: isInitialLoad ? 1800 : 2200 })
			: Promise.resolve([]);
		// Au premier chargement, l'animation d'entrée de la page attend la fin de
		// l'intro du site (logo plein écran) avant de démarrer.
		const introPromise = isInitialLoad ? whenSiteIntroDone() : Promise.resolve();
		const readyPromise =
			items.length || isInitialLoad
				? Promise.all([preloadPromise, introPromise]).then(() => undefined)
				: preloadPromise;
		if (isInitialLoad) setInitialPageImagesPromise(readyPromise);

		const startIntro = () => {
			if (destroyed) return;
			if (items.length) {
				animateContentItems(items, schedule);
			}
			enterFrame = requestAnimationFrame(() => {
				if (isInitialLoad) {
					// Première visite : laisse le temps aux objets de fond et à l'en-tête
					// d'appliquer leur état initial, retire le masque anti-flash et déclenche
					// la séquence des objets de fond, presque simultanée avec le contenu.
					window.dispatchEvent(
						new CustomEvent('cem:page-enter', {
							detail: { schedule }
						})
					);
					if (items.length) {
						const root = document.documentElement;
						if (root._cemIntroOwner === introOwner) {
							root.classList.remove('cem-intro-pending');
						}
					} else {
						const totalMs =
							(schedule.backgroundDelay +
								schedule.dynamic.duration / 1000 +
								schedule.backgroundStagger * 4) *
								1000 +
							120;
						finishTimer = setTimeout(finishIntro, totalMs);
					}
					return;
				}
				// Navigation interne : ni header ni objets de fond rejoués ; si la page
				// n'a aucun élément animable, on rend la main immédiatement.
				if (!items.length) finishIntro();
			});
		};

		if (items.length || isInitialLoad) readyPromise.then(startIntro, startIntro);
		else startIntro();
	});

	onDestroy(() => {
		destroyed = true;
		if (browser) {
			cancelAnimationFrame(enterFrame);
			clearTimeout(finishTimer);
			window.removeEventListener('cem:preview-page-entry', replayEntryPreview);
		}
		parallaxCtl?.destroy();
		parallaxCtl = null;
		introTween?.kill();
		finishIntro();
	});

	function description(input) {
		for (const block of input?.blocks || []) {
			const text = block.text || block.paragraphs?.[0] || block.items?.[0]?.answer || '';
			if (text) return String(text).replace(/\s+/g, ' ').trim().slice(0, 160);
		}
		return 'Couleurs En Mosaïque — Atelier de mosaïque sur Lille par Florence Sagnard.';
	}
</script>

<svelte:head>
	<title>{metaTitle}</title>
	<meta name="description" content={metaDescription} />
	{#if metaKeywords}<meta name="keywords" content={metaKeywords} />{/if}
	<meta name="robots" content={metaRobots} />
	{#if canonicalUrl}<link rel="canonical" href={canonicalUrl} />{/if}
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={siteName} />
	<meta property="og:locale" content={locale} />
	<meta property="og:title" content={metaTitle} />
	<meta property="og:description" content={metaDescription} />
	{#if canonicalUrl}<meta property="og:url" content={canonicalUrl} />{/if}
	{#if ogImage}
		<meta property="og:image" content={ogImage} />
		<meta property="og:image:alt" content={metaTitle} />
	{/if}
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={metaTitle} />
	<meta name="twitter:description" content={metaDescription} />
	{#if ogImage}<meta name="twitter:image" content={ogImage} />{/if}
	{#if twitterHandle}<meta name="twitter:site" content={twitterHandle} />{/if}
	{#each pageImageUrls as src, index (src)}
		<link rel="preload" as="image" href={src} fetchpriority={index === 0 ? 'high' : undefined} />
	{/each}
</svelte:head>

{#if editor.active && editor.page && editor.page.slug === page.slug}
	<EditableText as="h1" value={doc.title} oninput={setTitle} placeholder="Titre de la page" />
{:else}
	<AnimatedH1 value={doc.title || page.title || ''} theme={site.theme || {}} />
{/if}

<PageBlocks {doc} />
