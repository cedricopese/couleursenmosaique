<script>
	import '../app.css';
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import ToastHost from '$lib/components/ui/ToastHost.svelte';
	import { startLive } from '$lib/live/live.svelte.js';

	let { children } = $props();

	onMount(() => {
		if (browser) startLive();
	});
</script>

{@render children()}
<ToastHost />
