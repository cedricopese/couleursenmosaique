<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import gsap from 'gsap';
	import { resolveDynamic } from '$lib/edit/editor.svelte.js';
	import {
		HARMONY_OFFSETS,
		harmonyBaseHsla,
		randomHarmonyColor
	} from '$lib/edit/harmony.js';
	import {
		siteIntro,
		resolveSiteIntro,
		completeSiteIntro,
		abortSiteIntro
	} from '$lib/intro/site-intro.svelte.js';

	let { site = null } = $props();

	let rootEl = $state(null);
	let logoEl = $state(null);
	let cancelled = false;
	let timeline = null;

	const identity = $derived(site?.identity || {});
	const logoLines = $derived([identity.logo_line1 || '', identity.logo_line2 || '']);

	function tokenizeLine(text, startIndex = 0) {
		let index = startIndex;
		const tokens = [];
		let word = [];
		const flush = () => {
			if (word.length) {
				tokens.push({ type: 'word', letters: word });
				word = [];
			}
		};
		for (const char of Array.from(String(text ?? ''))) {
			if (char === ' ') {
				flush();
				tokens.push({ type: 'space' });
			} else {
				word.push({ char, index, space: false });
				index += 1;
			}
		}
		flush();
		return { tokens, nextIndex: index };
	}

	const logoLinesTokens = $derived.by(() => {
		let index = 0;
		return logoLines.map((line) => {
			const result = tokenizeLine(line, index);
			index = result.nextIndex;
			return result.tokens;
		});
	});

	function waitFonts() {
		const ready = document.fonts?.ready || Promise.resolve();
		return Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 1200))]);
	}

	function nextFrame() {
		return new Promise((resolve) => requestAnimationFrame(() => resolve()));
	}

	function measureMobileTargets(sourceLetters) {
		const selector = siteIntro.home
			? '.cem-site > header .site-logo .cem-logo-text'
			: '.cem-site .cem-mobile-bar-logo .cem-logo-text';
		const targetLogo =
			document.querySelector(selector) ||
			document.querySelector('.cem-site > header .site-logo .cem-logo-text');
		if (!targetLogo) return null;
		const targetLetters = Array.from(
			targetLogo.querySelectorAll('.cem-logo-letter.cem-anim-letter:not(.is-space)')
		);
		if (targetLetters.length !== sourceLetters.length) return null;
		const sourceRects = sourceLetters.map((el) => el.getBoundingClientRect());
		const targets = [];
		for (let i = 0; i < sourceLetters.length; i += 1) {
			const s = sourceRects[i];
			const t = targetLetters[i].getBoundingClientRect();
			if (!s.width || !s.height || !t.width || !t.height) return null;
			targets.push({
				dx: t.left + t.width / 2 - (s.left + s.width / 2),
				dy: t.top + t.height / 2 - (s.top + s.height / 2),
				scaleX: t.width / s.width,
				scaleY: t.height / s.height,
				color: getComputedStyle(targetLetters[i]).color || getComputedStyle(targetLogo).color
			});
		}
		return targets;
	}

	async function runIntro() {
		if (!browser || !rootEl || !logoEl) {
			abortSiteIntro();
			return;
		}
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			abortSiteIntro();
			return;
		}
		try {
			await waitFonts();
			if (cancelled) {
				abortSiteIntro();
				return;
			}
			await nextFrame();
			if (cancelled) {
				abortSiteIntro();
				return;
			}

			const sourceLetters = Array.from(
				logoEl.querySelectorAll('.cem-intro-letter:not(.is-space)')
			);
			if (!sourceLetters.length) {
				abortSiteIntro();
				return;
			}

			const theme = site?.theme || {};
			const config = theme.logo_animation || {};
			const dynamic = resolveDynamic(theme, config.dynamic);
			const offsets = HARMONY_OFFSETS[config.harmony] || HARMONY_OFFSETS.analogous;
			const base = harmonyBaseHsla(theme, config);
			const colorsCount = Math.max(2, Math.min(8, Math.round(Number(config.colors_per_letter) || 4)));

			const mobile = Boolean(siteIntro.mobile);
			const targets = mobile ? measureMobileTargets(sourceLetters) : null;
			// Si la cible mobile n'est pas mesurable, le repli est l'animation desktop
			// (le Header ne doit alors pas sauter l'entrée de son logo).
			siteIntro.mobilePlayed = Boolean(mobile && targets);

			gsap.set(rootEl, { opacity: 1 });
			gsap.set(sourceLetters, {
				opacity: 0,
				scale: 0.55,
				y: 18,
				rotation: 0,
				transformOrigin: '50% 50%'
			});

			timeline = gsap.timeline();
			const appearStagger =
				Math.min(0.07, Math.max(0.032, (dynamic.stagger / 1000) * 0.6)) * (mobile ? 0.84 : 1);
			const appearDuration = 0.42;
			const colorDuration = Math.min(0.46, Math.max(0.26, (dynamic.duration / 1000) * 0.55));
			const colorStep = colorDuration / colorsCount;

			sourceLetters.forEach((letter, index) => {
				const start = index * appearStagger;
				gsap.set(letter, { color: randomHarmonyColor(base, offsets) });
				timeline.to(
					letter,
					{ opacity: 1, scale: 1, y: 0, duration: appearDuration, ease: 'back.out(2.2)' },
					start
				);
				for (let c = 0; c < colorsCount; c += 1) {
					const color = randomHarmonyColor(base, offsets);
					timeline.to(
						letter,
						{ color, duration: colorStep, ease: dynamic.gsapEase },
						start + c * colorStep
					);
				}
			});

			const appearEnd =
				(sourceLetters.length - 1) * appearStagger + Math.max(appearDuration, colorDuration);

			if (mobile && targets) {
				// Mobile : chaque lettre remonte une par une vers sa position exacte
				// dans le header (ou la barre compacte) avec un élan élastique, puis
				// l'overlay s'efface sur le vrai logo déjà en place.
				const flightStart = appearEnd + 0.1;
				const flightStagger = Math.min(0.06, Math.max(0.032, appearStagger * 0.85));
				const flightDuration = 0.84;
				sourceLetters.forEach((letter, index) => {
					const target = targets[index];
					timeline.to(
						letter,
						{
							x: target.dx,
							y: target.dy,
							scaleX: target.scaleX,
							scaleY: target.scaleY,
							color: target.color,
							duration: flightDuration,
							ease: 'elastic.out(1, 0.62)'
						},
						flightStart + index * flightStagger
					);
				});
				const flightEnd =
					flightStart + (sourceLetters.length - 1) * flightStagger + flightDuration;
				timeline.call(
					() => {
						resolveSiteIntro();
						requestAnimationFrame(() =>
							requestAnimationFrame(() => {
								if (cancelled) {
									completeSiteIntro();
									return;
								}
								gsap.to(rootEl, {
									opacity: 0,
									duration: 0.22,
									ease: 'power1.out',
									onComplete: () => {
										completeSiteIntro();
										gsap.set(rootEl, { clearProps: 'opacity' });
									}
								});
							})
						);
					},
					null,
					flightEnd
				);
			} else {
				// Desktop : petit agrandissement cartoon, puis réduction et disparition,
				// avant de lancer l'animation d'entrée de la page.
				const shrinkStart = appearEnd + 0.14;
				const popDuration = 0.2;
				const shrinkDuration = 0.6;
				timeline.to(
					sourceLetters,
					{ scale: 1.14, duration: popDuration, ease: 'back.out(2.6)' },
					shrinkStart
				);
				timeline.to(
					sourceLetters,
					{
						scale: 0,
						opacity: 0,
						duration: shrinkDuration,
						ease: 'back.in(1.7)',
						stagger: { each: 0.012, from: 'center' }
					},
					shrinkStart + popDuration
				);
				const shrinkEnd = shrinkStart + popDuration + shrinkDuration + 0.14;
				timeline.to(
					rootEl,
					{
						opacity: 0,
						duration: 0.16,
						ease: 'power1.out',
						onComplete: () => {
							resolveSiteIntro();
							completeSiteIntro();
							gsap.set(rootEl, { clearProps: 'opacity' });
						}
					},
					shrinkEnd
				);
			}
		} catch {
			abortSiteIntro();
		}
	}

	onMount(() => {
		cancelled = false;
		if (!siteIntro.active) return;
		void runIntro();
	});

	onDestroy(() => {
		cancelled = true;
		timeline?.kill();
		timeline = null;
		if (siteIntro.active && !siteIntro.resolved) abortSiteIntro();
	});
</script>

<div
	class="cem-site-intro"
	class:is-active={siteIntro.active}
	class:is-mobile={siteIntro.mobile}
	bind:this={rootEl}
	aria-hidden="true"
>
	<span class="cem-logo-text cem-intro-logo" bind:this={logoEl} aria-hidden="true">
		{#each logoLinesTokens as line, lineIndex}
			<span class="cem-intro-line">
				{#each line as token, tokenIndex}
					{#if token.type === 'word'}
						<span class="cem-logo-word">
							{#each token.letters as item (item.index)}
								<span class="cem-logo-letter cem-anim-letter cem-intro-letter" aria-hidden="true"
									>{item.char}</span
								>
							{/each}
						</span>
					{:else}
						<span
							class="cem-logo-letter cem-anim-letter cem-intro-letter is-space"
							aria-hidden="true">&#160;</span
						>
					{/if}
				{/each}
			</span>
		{/each}
	</span>
</div>
