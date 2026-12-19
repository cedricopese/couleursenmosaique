<script>
	import { onDestroy } from 'svelte';
	import { page } from '$app/state';
	import { editor, openMedia, touch, resolveColorValue } from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import HoloMosaic from './HoloMosaic.svelte';

	let {
		image = $bindable(),
		class: className = '',
		imgClass = '',
		style = '',
		loading = 'eager',
		width = null,
		height = null
	} = $props();

	let hovered = $state(false);
	let activated = $state(false);
	let deactivateTimer = null;

	const theme = $derived(
		(editor.active && editor.site?.theme) || live.site?.theme || page.data?.site?.theme || {}
	);
	const halo = $derived(theme.image_halo || null);
	// Aperçu en direct possible dès que le panneau de réglages est ouvert
	// (les guides d'édition sont masqués dans ce mode).
	const haloEnabled = $derived(Boolean(halo?.enabled) && (!editor.active || editor.settingsOpen));
	const haloColor = $derived(resolveColorValue(theme, halo?.color, '#14110e'));
	const haloMetal = $derived(resolveColorValue(theme, halo?.metal_color, '#e8ebf1'));
	const fadeDuration = $derived(Math.max(0, Number(halo?.fade_duration) || 350));
	// Un clic sur une image du contenu l'ouvre en grand dans Spotlight.
	// En mode édition (panneau fermé), le clic reste réservé à l'édition.
	const canZoom = $derived(Boolean(!editor.active || editor.settingsOpen));

	async function openViewer(event) {
		if (!canZoom) return;
		const current = event?.currentTarget;
		const img =
			current instanceof HTMLImageElement ? current : current?.querySelector?.('img') || null;
		if (!(img instanceof HTMLImageElement)) return;
		const wrapper = img.closest('.cem-holo-image') || img.parentElement;
		const scope = wrapper?.closest('.wp-block-gallery, .images-x2, .wp-block-group') || wrapper?.parentElement;
		if (!scope) return;
		const seen = new Set();
		const slides = [];
		let startIndex = 0;
		for (const node of Array.from(scope.querySelectorAll('img'))) {
			const src = node.currentSrc || node.src;
			if (!src) continue;
			const key = `${src}|${node.alt || ''}`;
			if (seen.has(key)) continue;
			seen.add(key);
			if (node === img) startIndex = slides.length;
			slides.push({ src, title: node.alt || '', alt: node.alt || '' });
		}
		if (!slides.length) return;
		// L'image cliquée est placée en premier pour s'afficher immédiatement en grand.
		const ordered = slides.slice(startIndex).concat(slides.slice(0, startIndex));
		try {
			// Module ES source : le bundle navigateur de spotlight.js expose window.Spotlight
			// mais aucun export, ce qui ne convient pas aux imports dynamiques Vite.
			const { default: Spotlight } = await import('spotlight.js/src/js/spotlight.js');
			Spotlight.show(ordered, { infinite: true, theme: 'dark', title: true, preload: true });
		} catch {
			// La visionneuse est un enrichissement : en cas d'échec, on ouvre l'image seule.
			window.open(img.currentSrc || img.src, '_blank', 'noopener');
		}
	}

	function replace() {
		openMedia((item) => {
			const url = item.url || (item.file ? `/pb/api/files/${item.collectionId}/${item.id}/${item.file}` : '');
			if (!url) return;
			image.src = url;
			if (item.alt) image.alt = item.alt;
			touch();
		});
	}

	function clearDeactivate() {
		if (deactivateTimer) {
			clearTimeout(deactivateTimer);
			deactivateTimer = null;
		}
	}

	function enter() {
		if (!haloEnabled) return;
		hovered = true;
		clearDeactivate();
		activated = true;
	}

	function leave() {
		hovered = false;
		clearDeactivate();
		if (!haloEnabled) return;
		deactivateTimer = setTimeout(() => {
			activated = false;
			deactivateTimer = null;
		}, fadeDuration + 80);
	}

	onDestroy(() => {
		clearDeactivate();
	});
</script>

<span
	class="cem-holo-image {className}"
	style={haloEnabled ? `--cem-holo-fade:${fadeDuration}ms;` : ''}
>
	{#if editor.active}
		<span class="cem-image-edit">
			<button
				type="button"
				class="cem-zoom-btn"
				class:is-zoomable={canZoom}
				aria-label={canZoom ? `Agrandir l’image${image.alt ? ' : ' + image.alt : ''}` : undefined}
				tabindex={canZoom ? 0 : -1}
				onclick={openViewer}
			>
				<img
					src={image.src}
					alt={image.alt || ''}
					class={imgClass}
					{style}
					{loading}
					{width}
					{height}
					decoding="async"
					onpointerenter={enter}
					onpointerleave={leave}
				/>
			</button>
			<button type="button" class="cem-image-replace" onclick={replace}>Remplacer l’image</button>
		</span>
	{:else}
		<button
			type="button"
			class="cem-zoom-btn is-zoomable"
			aria-label={`Agrandir l’image${image.alt ? ' : ' + image.alt : ''}`}
			onclick={openViewer}
		>
			<img
				src={image.src}
				alt={image.alt || ''}
				class={imgClass}
				{style}
				{loading}
				{width}
				{height}
				decoding="async"
				onpointerenter={enter}
				onpointerleave={leave}
			/>
		</button>
	{/if}

	{#if haloEnabled && activated && halo}
		<span
			class="cem-holo-overlay"
			class:is-visible={hovered}
			style={`mix-blend-mode:${halo.blend_mode || 'overlay'};`}
			aria-hidden="true"
		>
			<HoloMosaic
				color={haloColor}
				metalColor={haloMetal}
				spectrum={halo.spectrum || 'full'}
				tileSize={Number(halo.tile_size) || 1}
				gap={Number(halo.gap) || 0}
				roundness={Number(halo.roundness) || 0}
				bevel={Number(halo.bevel) || 0}
				rotation={Number(halo.rotation) || 0}
				scatter={Number(halo.scatter) || 0}
				tilt={Number(halo.tilt) || 0}
				swirl={Number(halo.swirl) || 0}
				ripple={Number(halo.ripple) || 0}
				bands={Number(halo.bands) || 1}
				softness={Number(halo.softness) || 0}
				intensity={Number(halo.intensity) || 0}
				saturation={Number(halo.saturation) || 0}
				glitter={Number(halo.glitter) || 0}
				sheen={Number(halo.sheen) || 0}
				grain={Number(halo.grain) || 0}
				speed={Number(halo.speed) || 0}
				variation={Number(halo.variation) || 0}
				filter={halo.filter || 'none'}
				filterSize={Number(halo.filter_size) || 1}
				fade={Number(halo.fade) || 0}
				opacity={halo.opacity === 0 ? 0 : Number(halo.opacity ?? 1)}
				intro={halo.intro !== false}
				mouseInteraction={halo.mouse_interaction !== false}
				mouseStrength={Number(halo.mouse_strength) || 0}
				mouseRadius={Number(halo.mouse_radius) || 0.25}
				flipOnClick={halo.flip_on_click !== false}
				lightMode={Boolean(halo.light_mode)}
				paused={Boolean(halo.paused) || !hovered}
				dpr={Number(halo.dpr) || 1.5}
			/>
		</span>
	{/if}
</span>
