<script>
	import { onDestroy } from 'svelte';
	import { page } from '$app/state';
	import { editor, openMedia, touch, resolveColorValue } from '$lib/edit/editor.svelte.js';
	import HoloMosaic from './HoloMosaic.svelte';

	let {
		image = $bindable(),
		class: className = '',
		imgClass = '',
		style = '',
		loading = 'lazy',
		width = null,
		height = null
	} = $props();

	let hovered = $state(false);
	let activated = $state(false);
	let deactivateTimer = null;

	const theme = $derived((editor.active && editor.site?.theme) || page.data?.site?.theme || {});
	const halo = $derived(theme.image_halo || null);
	// Aperçu en direct possible dès que le panneau de réglages est ouvert
	// (les guides d'édition sont masqués dans ce mode).
	const haloEnabled = $derived(Boolean(halo?.enabled) && (!editor.active || editor.settingsOpen));
	const haloColor = $derived(resolveColorValue(theme, halo?.color, '#14110e'));
	const haloMetal = $derived(resolveColorValue(theme, halo?.metal_color, '#e8ebf1'));
	const fadeDuration = $derived(Math.max(0, Number(halo?.fade_duration) || 350));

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
			<button type="button" class="cem-image-replace" onclick={replace}>Remplacer l’image</button>
		</span>
	{:else}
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
