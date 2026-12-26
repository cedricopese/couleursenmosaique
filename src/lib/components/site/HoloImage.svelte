<script>
	import { onDestroy } from 'svelte';
	import { page } from '$app/state';
	import { editor, resolveColorValue } from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import { productImageUrls } from '$lib/shop/product-images.js';
	import HoloMosaic from './HoloMosaic.svelte';

	let {
		src = '',
		images = [],
		slideshow = false,
		alt = '',
		class: className = '',
		imgClass = '',
		style = '',
		loading = 'eager',
		decoding = 'async'
	} = $props();

	let hovered = $state(false);
	let activated = $state(false);
	let deactivateTimer = null;
	let slideTimer = null;
	let slideIndex = $state(0);
	let rootEl = $state(null);

	const gallery = $derived(productImageUrls({ image_url: src, images }));
	const slideshowEnabled = $derived(
		Boolean(slideshow && gallery.length > 1 && (!editor.active || editor.settingsOpen))
	);

	const theme = $derived(
		(editor.active && editor.site?.theme) || live.site?.theme || page.data?.site?.theme || {}
	);
	const halo = $derived(theme.image_halo || null);
	const haloEnabled = $derived(Boolean(halo?.enabled));
	const haloColor = $derived(resolveColorValue(theme, halo?.color, '#14110e'));
	const haloMetal = $derived(resolveColorValue(theme, halo?.metal_color, '#e8ebf1'));
	const fadeDuration = $derived(Math.max(0, Number(halo?.fade_duration) || 350));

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

	function startSlideshow() {
		if (!slideshowEnabled || typeof window === 'undefined') return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		if (slideTimer) clearInterval(slideTimer);
		slideIndex = 0;
		slideTimer = setInterval(() => {
			slideIndex = (slideIndex + 1) % gallery.length;
		}, 700);
	}

	function stopSlideshow() {
		if (slideTimer) {
			clearInterval(slideTimer);
			slideTimer = null;
		}
		slideIndex = 0;
	}

	function handlePointerEnter() {
		enter();
		startSlideshow();
	}

	function handlePointerLeave() {
		leave();
		stopSlideshow();
	}

	function handleFocusIn() {
		startSlideshow();
	}

	function handleFocusOut(event) {
		if (event?.currentTarget?.contains?.(event.relatedTarget)) return;
		stopSlideshow();
	}

	$effect(() => {
		const el = rootEl;
		if (!el) return;
		const onOver = (event) => {
			if (el.contains(event.relatedTarget)) return;
			handlePointerEnter();
		};
		const onOut = (event) => {
			if (el.contains(event.relatedTarget)) return;
			handlePointerLeave();
		};
		el.addEventListener('pointerover', onOver);
		el.addEventListener('pointerout', onOut);
		el.addEventListener('focusin', handleFocusIn);
		el.addEventListener('focusout', handleFocusOut);
		return () => {
			el.removeEventListener('pointerover', onOver);
			el.removeEventListener('pointerout', onOut);
			el.removeEventListener('focusin', handleFocusIn);
			el.removeEventListener('focusout', handleFocusOut);
		};
	});

	onDestroy(() => {
		clearDeactivate();
		stopSlideshow();
	});
</script>

<span
	bind:this={rootEl}
	class="cem-holo-image {className}"
	style={haloEnabled ? `--cem-holo-fade:${fadeDuration}ms;` : ''}
>
	{#if slideshowEnabled}
		<span class="cem-holo-slides">
			{#each gallery as url, index (url)}
				<img
					src={url}
					alt={index === 0 ? alt : ''}
					class={imgClass}
					class:is-active={index === slideIndex}
					{style}
					loading={index === 0 ? loading : 'lazy'}
					{decoding}
				/>
			{/each}
		</span>
	{:else}
		<img
			src={gallery[0] || src}
			{alt}
			class={imgClass}
			{style}
			{loading}
			{decoding}
		/>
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
