<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import gsap from 'gsap';
	import { onRollyChange } from '$lib/scroll/rolly-store.js';
	import { editor } from '$lib/edit/editor.svelte.js';

	let { theme = {} } = $props();

	let object1 = $state(null);
	let object2 = $state(null);
	let object3 = $state(null);
	let object4 = $state(null);

	const currentTheme = $derived(editor.active && editor.site?.theme ? editor.site.theme : theme);

	let unsubscribe = null;
	let setters = [];

	onMount(() => {
		const items = [
			{ el: object1, key: 'parallax_speed_1', fallback: 0.18 },
			{ el: object2, key: 'parallax_speed_2', fallback: 0.34 },
			{ el: object3, key: 'parallax_speed_3', fallback: 0.1 },
			{ el: object4, key: 'parallax_speed_4', fallback: 0.26 }
		].filter((item) => item.el);

		const speedOf = (key, fallback) => {
			const value = Number(currentTheme?.[key]);
			return Number.isFinite(value) ? Math.max(0, Math.min(0.95, value)) : fallback;
		};

		setters = items.map((item) => gsap.quickSetter(item.el, 'y', 'px'));

		unsubscribe = onRollyChange((state) => {
			const current = Number(state.current || 0);
			items.forEach((item, index) => {
				const speed = speedOf(item.key, item.fallback);
				setters[index](-current * (1 - speed));
			});
		});

		return () => {
			unsubscribe?.();
			unsubscribe = null;
		};
	});

	onDestroy(() => {
		unsubscribe?.();
	});
</script>

{#if browser}
	<div class="background-objects" aria-hidden="true">
		<div id="object-1" class="objects" bind:this={object1}></div>
		<div id="object-2" class="objects" bind:this={object2}></div>
		<div id="object-3" class="objects" bind:this={object3}></div>
		<div id="object-4" class="objects" bind:this={object4}></div>
	</div>
{/if}
