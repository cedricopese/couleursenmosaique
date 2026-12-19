<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { page as pageState } from '$app/state';
	import gsap from 'gsap';
	import { editor, computePageEntrySchedule } from '$lib/edit/editor.svelte.js';
	import EditableText from './EditableText.svelte';
	import PageBlocks from './PageBlocks.svelte';

	let { page } = $props();
	let introTween = null;
	let enterFrame = 0;
	let finishTimer = 0;
	let introOwner = null;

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

	const doc = $derived(
		editor.active && editor.page && editor.page.slug === page.slug ? editor.page.doc : page.doc
	);
	const site = $derived(editor.active && editor.site ? editor.site : pageState.data?.site || {});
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

	onMount(() => {
		if (!browser) return;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce || editor.active) {
			clearIntroPending();
			return;
		}

		const theme = pageState.data?.site?.theme || {};
		const schedule = computePageEntrySchedule(theme);
		if (!schedule) {
			clearIntroPending();
			return;
		}

		const main = document.querySelector('.cem-site main');
		const selector =
			'h1, h2, h3, h4, p, figure.wp-block-image, .wp-block-gallery, ul.wp-block-list, ol.wp-block-list, .wp-block-buttons, .wp-block-contact-form-7-contact-form-selector';
		const items = main
			? Array.from(main.querySelectorAll(selector)).filter((el) => {
					if (el.closest('.cem-edit-controls, .cem-block-tools, .cem-editor-toolbar')) return false;
					if (el.closest('.wp-block-contact-form-7-contact-form-selector')) return false;
					if (el.matches('p') && el.closest('.wp-block-button')) return false;
					if (el.matches('figure.wp-block-image') && el.closest('.wp-block-gallery')) return false;
					if (el.matches('.wp-block-gallery') && el.closest('figure.wp-block-image')) return false;
					return true;
				})
			: [];

		if (items.length) {
			// Les transitions CSS de survol sont neutralisées pendant l'entrée GSAP
			// pour que `gsap.set(opacity: 0)` soit immédiat (pas de fondu parasite).
			beginIntroRunning();
			gsap.killTweensOf(items);
			gsap.set(items, { y: 26, opacity: 0 });
			introTween = gsap.to(items, {
				y: 0,
				opacity: 1,
				duration: Math.max(0.05, schedule.dynamic.duration / 1000),
				stagger: Math.max(0, schedule.dynamic.stagger / 1000),
				delay: schedule.contentDelay,
				ease: schedule.dynamic.gsapEase,
				clearProps: 'transform,opacity',
				onComplete: finishIntro
			});
		}

		// Laisse le temps aux objets de fond et à l'en-tête (frères dans le layout)
		// d'appliquer leur état initial, puis retire le masque anti-flash et déclenche
		// la séquence des objets de fond, presque simultanée avec le contenu.
		enterFrame = requestAnimationFrame(() => {
			window.dispatchEvent(
				new CustomEvent('cem:page-enter', {
					detail: { schedule }
				})
			);
			if (items.length) {
				const html = document.documentElement;
				if (html._cemIntroOwner === introOwner) {
					html.classList.remove('cem-intro-pending');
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
		});
	});

	onDestroy(() => {
		if (browser) {
			cancelAnimationFrame(enterFrame);
			clearTimeout(finishTimer);
		}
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
</svelte:head>

{#if editor.active && editor.page && editor.page.slug === page.slug}
	<EditableText as="h1" value={doc.title} oninput={setTitle} placeholder="Titre de la page" />
{:else}
	<h1>{doc.title || page.title}</h1>
{/if}

<PageBlocks {doc} />
