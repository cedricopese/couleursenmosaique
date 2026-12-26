<script>
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import ToastHost from '$lib/components/ui/ToastHost.svelte';
	import { startLive } from '$lib/live/live.svelte.js';

	let { children } = $props();

	// Chemin réellement chargé au démarrage de l'application (avant toute
	// navigation interne) : sert à distinguer une arrivée directe sur une page.
	if (browser && !window.__cemBootPath) {
		window.__cemBootPath = window.location.pathname || '/';
	}

	onMount(() => {
		if (browser && !page.url.pathname.startsWith('/demo-access')) startLive();
	});
</script>

{@render children()}
<ToastHost />
