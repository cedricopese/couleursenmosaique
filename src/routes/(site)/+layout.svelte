<script>
	import { afterNavigate } from '$app/navigation';
	import Header from '$lib/components/site/Header.svelte';
	import Footer from '$lib/components/site/Footer.svelte';
	import BackgroundObjects from '$lib/components/site/BackgroundObjects.svelte';
	import EditorLayer from '$lib/components/site/EditorLayer.svelte';
	import { rollyScene } from '$lib/actions/rolly.js';
	import { refreshRolly, resetRollyScroll } from '$lib/scroll/rolly-store.js';
	import { refreshMotion } from '$lib/scroll/motion.js';
	import { themeStyleText } from '$lib/edit/editor.svelte.js';

	let { data, children } = $props();

	const themeCss = $derived(themeStyleText(data.site?.theme || {}));
	const rollyParams = {
		ease: 0.12,
		virtualScroll: {
			mouseMultiplier: 1,
			touchMultiplier: 1.7
		}
	};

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
