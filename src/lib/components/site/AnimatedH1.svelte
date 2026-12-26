<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import gsap from 'gsap';
	import { resolveDynamic } from '$lib/edit/editor.svelte.js';
	import { resolveTitleAnimation } from '$lib/edit/title-animation.js';
	import {
		HARMONY_OFFSETS,
		harmonyBaseHsla,
		randomHarmonyColor
	} from '$lib/edit/harmony.js';

	let { value = '', theme = {}, class: className = '', as = 'h1' } = $props();

	let titleEl = $state(null);
	let timelines = [];
	let destroyed = false;
	let loadAnimated = false;

	function tokenizeTitle(text) {
		const tokens = [];
		let word = null;
		let index = 0;
		for (const char of Array.from(String(text ?? ''))) {
			if (char === '\n') {
				word = null;
				tokens.push({ type: 'break' });
			} else if (/\s/.test(char)) {
				word = null;
				tokens.push({ type: 'space' });
			} else {
				if (!word) {
					word = { type: 'word', letters: [] };
					tokens.push(word);
				}
				word.letters.push({ char, index });
				index += 1;
			}
		}
		return tokens;
	}

	const tokens = $derived(tokenizeTitle(value));

	function stopAnimation({ reset = true } = {}) {
		for (const tl of timelines) tl.kill();
		timelines = [];
		if (!titleEl) return;
		const letters = Array.from(titleEl.querySelectorAll('.cem-h1-letter'));
		if (!letters.length) return;
		gsap.killTweensOf(letters);
		if (reset) gsap.set(letters, { clearProps: 'color,transform' });
	}

	// Animation identique au logo : couleurs harmoniques, dynamique, et les
	// deux amplitudes (rotation + déplacement vertical) issues de logo_animation.
	function runLetterAnimation() {
		if (!browser || destroyed || !titleEl) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const currentTheme = theme || {};
		const config = resolveTitleAnimation(currentTheme);
		const dynamic = resolveDynamic(currentTheme, config.dynamic);
		const duration = Math.max(0.05, dynamic.duration / 1000);
		const delay = dynamic.delay / 1000;
		const stagger = dynamic.stagger / 1000;
		const ampRot = Math.max(0, Number(config.rotation_amplitude) || 0);
		const ampY = Math.max(0, Number(config.vertical_amplitude) || 0);
		const count = Math.max(2, Math.min(12, Math.round(Number(config.colors_per_letter) || 4)));
		const offsets = HARMONY_OFFSETS[config.harmony] || HARMONY_OFFSETS.analogous;
		const base = harmonyBaseHsla(currentTheme, config);
		const letters = Array.from(titleEl.querySelectorAll('.cem-h1-letter'));
		if (!letters.length) return;

		stopAnimation({ reset: false });
		gsap.killTweensOf(letters);

		let remaining = letters.length;
		letters.forEach((el, index) => {
			const initialColor = randomHarmonyColor(base, offsets);
			gsap.set(el, {
				color: initialColor,
				rotation: 0,
				y: 0,
				transformOrigin: '50% 50%'
			});
			const colors = Array.from({ length: count }, () => randomHarmonyColor(base, offsets));
			const stepDuration = duration / Math.max(1, colors.length);
			const tl = gsap.timeline({
				delay: delay + index * stagger,
				onComplete: () => {
					gsap.to(el, {
						color: '',
						rotation: 0,
						y: 0,
						duration: 0.35,
						ease: 'power2.out',
						clearProps: 'color,transform'
					});
					remaining -= 1;
					if (remaining <= 0) timelines = timelines.filter((item) => item !== tl);
				}
			});
			colors.forEach((color, colorIndex) => {
				tl.to(
					el,
					{
						color,
						rotation: (Math.random() * 2 - 1) * ampRot,
						y: (Math.random() * 2 - 1) * ampY,
						duration: stepDuration,
						ease: dynamic.gsapEase
					},
					colorIndex * stepDuration
				);
			});
			timelines.push(tl);
		});
	}

	function onPageH1Animate() {
		if (loadAnimated) return;
		const config = resolveTitleAnimation(theme || {});
		if (config.load_enabled === false) return;
		loadAnimated = true;
		runLetterAnimation();
	}

	function onHover() {
		if (destroyed) return;
		const config = resolveTitleAnimation(theme || {});
		if (config.hover_enabled === false) return;
		runLetterAnimation();
	}

	onMount(() => {
		destroyed = false;
		if (!browser) return;
		window.addEventListener('cem:page-h1-animate', onPageH1Animate);
		return () => {
			window.removeEventListener('cem:page-h1-animate', onPageH1Animate);
		};
	});

	onDestroy(() => {
		destroyed = true;
		stopAnimation({ reset: false });
	});
</script>

<svelte:element this={as} class={className} bind:this={titleEl} aria-label={value} onpointerenter={onHover}>
	{#each tokens as token, tokenIndex (tokenIndex)}
		{#if token.type === 'word'}
			<span class="cem-h1-word"
				>{#each token.letters as item (item.index)}<span
						class="cem-h1-letter cem-anim-letter"
						aria-hidden="true">{item.char}</span
					>{/each}</span
			>
		{:else if token.type === 'space'}
			{' '}
		{:else}
			<br />
		{/if}
	{/each}
</svelte:element>
