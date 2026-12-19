<script>
	import { afterNavigate } from '$app/navigation';
	import { browser } from '$app/environment';
	import Header from '$lib/components/site/Header.svelte';
	import Footer from '$lib/components/site/Footer.svelte';
	import BackgroundObjects from '$lib/components/site/BackgroundObjects.svelte';
	import EditorLayer from '$lib/components/site/EditorLayer.svelte';
	import { rollyScene } from '$lib/actions/rolly.js';
	import { refreshRolly, resetRollyScroll, updateRollySettings } from '$lib/scroll/rolly-store.js';
	import { refreshMotion } from '$lib/scroll/motion.js';
	import { themeStyleText } from '$lib/edit/editor.svelte.js';

	let { data, children } = $props();

	const themeCss = $derived(themeStyleText(data.site?.theme || {}));
	const rollyParams = $derived({
		ease: Number(data.site?.theme?.rolly_ease) > 0 ? Number(data.site.theme.rolly_ease) : 0.12,
		virtualScroll: {
			mouseMultiplier:
				Number(data.site?.theme?.rolly_mouse_multiplier) > 0
					? Number(data.site.theme.rolly_mouse_multiplier)
					: 1,
			touchMultiplier:
				Number(data.site?.theme?.rolly_touch_multiplier) > 0
					? Number(data.site.theme.rolly_touch_multiplier)
					: 1.7
		}
	});

	$effect(() => {
		if (!browser) return;
		updateRollySettings({
			ease: rollyParams.ease,
			mouseMultiplier: rollyParams.virtualScroll.mouseMultiplier,
			touchMultiplier: rollyParams.virtualScroll.touchMultiplier
		});
	});

	afterNavigate(() => {
		resetRollyScroll();
		requestAnimationFrame(() => {
			refreshRolly();
			refreshMotion();
		});
	});
</script>

<svelte:head>
	{@html `<style id="cem-theme-vars">${themeCss}</style>`}
	{#each data.themeFonts?.preloads || [] as preload (preload.href)}
		<link rel="preload" as="font" type={preload.type} href={preload.href} crossorigin="anonymous" />
	{/each}
	{#each data.themeFonts?.cssUrls || [] as url (url)}
		<link rel="stylesheet" href={url} data-cem-font={url} />
	{/each}
</svelte:head>

<BackgroundObjects theme={data.site?.theme || {}} />

<div class="site-shell" use:rollyScene={rollyParams}>
	<div class="cem-site" data-rolly-scene>
		<Header site={data.site} user={data.user} />
		<main id="contenu">
			{@render children()}
		</main>
		<Footer site={data.site} />
	</div>
</div>

<EditorLayer user={data.user} site={data.site} />
