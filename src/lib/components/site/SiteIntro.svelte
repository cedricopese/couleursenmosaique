<script>
	import { onMount, onDestroy, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import gsap from 'gsap';
	import { resolveDynamic, resolveColorValue } from '$lib/edit/editor.svelte.js';
	import {
		HARMONY_OFFSETS,
		harmonyBaseHsla,
		randomHarmonyColor
	} from '$lib/edit/harmony.js';
	import { resolveIntroConfig } from '$lib/intro/intro-config.js';
	import {
		siteIntro,
		resolveSiteIntro,
		completeSiteIntro,
		abortSiteIntro,
		registerSiteIntroPreview
	} from '$lib/intro/site-intro.svelte.js';

	let { site = null } = $props();

	let rootEl = $state(null);
	let logoEl = $state(null);
	let cancelled = false;
	let timeline = null;
	let runSeq = 0;
	let lastRunVersion = -1;
	let lastLiveSignature = null;
	let headerDelayTimer = 0;

	function clearHeaderDelayTimer() {
		if (!headerDelayTimer) return;
		clearTimeout(headerDelayTimer);
		headerDelayTimer = 0;
	}

	const INTRO_FALLBACK_LOGO_SIZE = { desktop: 140, mobile: 54 };

	const identity = $derived(site?.identity || {});
	const logoLines = $derived([identity.logo_line1 || '', identity.logo_line2 || '']);

	const livePreviewSignature = $derived.by(() => {
		if (!siteIntro.livePreview) return '';
		const theme = site?.theme || {};
		const cfg = resolveIntroConfig(theme);
		const dyn = resolveDynamic(theme, cfg.dynamic);
		return JSON.stringify({
			mobile: siteIntro.mobile,
			lines: logoLines,
			bg: resolveColorValue(theme, cfg.background_color, '#ffffff') || '#ffffff',
			base: resolveColorValue(theme, cfg.base_color, '#96f021') || '#96f021',
			cfg,
			dyn: [dyn.duration, dyn.delay, dyn.stagger, dyn.easing]
		});
	});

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

	// Retourne le décalage (en secondes) d'une lettre pour un stagger GSAP
	// « from: 'center' » avec `each` par lettre : les lettres centrales partent
	// en premier, les extérieures en dernier, sur une étendue totale de
	// (nombre - 1) × each.
	function centerStaggerDelay(index, count, each) {
		if (!each || count <= 1) return 0;
		const center = (count - 1) / 2;
		const distance = Math.abs(index - center);
		const even = count % 2 === 0;
		const min = even ? 0.5 : 0;
		const max = even ? count / 2 - 0.5 : (count - 1) / 2;
		if (max <= min) return 0;
		return ((distance - min) / (max - min)) * each * (count - 1);
	}

	// Cible de l'envol mobile : uniquement le logo du header complet sur
	// l'accueil (/). Les pages de contenu mobiles utilisent la sortie normale.
	function measureMobileTargets(sourceLetters) {
		if (!siteIntro.home) return null;
		const targetLogo = document.querySelector('.cem-site > header .site-logo .cem-logo-text');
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

	function clearIntroElements() {
		clearHeaderDelayTimer();
		if (rootEl) {
			gsap.killTweensOf(rootEl);
			gsap.set(rootEl, { clearProps: 'opacity' });
		}
		if (!logoEl) return;
		const letters = Array.from(logoEl.querySelectorAll('.cem-intro-letter'));
		const glyphs = Array.from(logoEl.querySelectorAll('.cem-intro-letter-glyph'));
		gsap.killTweensOf([logoEl, ...letters, ...glyphs]);
		gsap.set(logoEl, { clearProps: 'opacity,color' });
		gsap.set(letters, { clearProps: 'all' });
		gsap.set(glyphs, { clearProps: 'all' });
	}

	async function runIntro() {
		const seq = ++runSeq;
		if (!browser || !rootEl || !logoEl) {
			if (seq === runSeq) abortSiteIntro();
			return;
		}
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			abortSiteIntro();
			return;
		}

		const startState = untrack(() => ({
			live: Boolean(siteIntro.livePreview),
			time: Math.max(0, Number(siteIntro.previewTime) || 0),
			playing: siteIntro.previewPlaying !== false
		}));
		const liveMode = startState.live;
		const previousPreviewTime = startState.time;
		const previousPreviewPlaying = startState.playing;

		clearHeaderDelayTimer();
		timeline?.kill();
		timeline = null;

		const theme = site?.theme || {};
		const config = resolveIntroConfig(theme);
		const mobile = Boolean(siteIntro.mobile);
		const core = mobile ? config.mobile : config;
		const background =
			resolveColorValue(theme, config.background_color, '#ffffff') || '#ffffff';
		const logoSize = Math.max(
			0,
			Number(core.logo_size) || Number(INTRO_FALLBACK_LOGO_SIZE[mobile ? 'mobile' : 'desktop'])
		);

		// Applique immédiatement le fond et la taille du logo configurés pour
		// éviter tout flash pendant l'attente des polices.
		rootEl.style.setProperty('--cem-intro-bg', background);
		rootEl.style.setProperty('--cem-intro-logo-size', `${logoSize}px`);

		try {
			await waitFonts();
			if (cancelled || seq !== runSeq) return;
			await nextFrame();
			if (cancelled || seq !== runSeq) return;

			const live = Boolean(siteIntro.livePreview);
			const allLetters = Array.from(logoEl.querySelectorAll('.cem-intro-letter'));
			const sourceLetters = allLetters.filter((el) => !el.classList.contains('is-space'));
			if (!sourceLetters.length) {
				abortSiteIntro();
				return;
			}
			const glyphs = sourceLetters.map(
				(el) => el.querySelector('.cem-intro-letter-glyph') || el
			);

			// Repart d'un état propre (rejeu depuis le panneau de réglages).
			timeline?.kill();
			timeline = null;
			gsap.killTweensOf([rootEl, logoEl, ...allLetters, ...glyphs]);
			gsap.set(rootEl, { clearProps: 'opacity' });
			gsap.set(logoEl, { clearProps: 'opacity,color' });
			gsap.set(allLetters, { clearProps: 'all' });
			gsap.set(glyphs, { clearProps: 'all' });

			// Envol mobile mesuré avant toute transformation, uniquement sur
			// l'accueil ; si la cible n'est pas mesurable, repli sur la sortie
			// normale et le header rejoue son entrée de logo.
			const targets = mobile && siteIntro.home ? measureMobileTargets(sourceLetters) : null;
			siteIntro.mobilePlayed = Boolean(mobile && siteIntro.home && targets);

			const dynamic = resolveDynamic(theme, config.dynamic);
			const offsets = HARMONY_OFFSETS[config.harmony] || HARMONY_OFFSETS.analogous;
			const base = harmonyBaseHsla(theme, { base_color: config.base_color });
			const colorsCount = Math.max(
				2,
				Math.min(12, Math.round(Number(core.colors_per_letter) || 4))
			);
			// Les deux amplitudes du rendu du logo : rotation et déplacement vertical.
			const ampRot = Math.max(0, Number(core.rotation_amplitude) || 0);
			const ampY = Math.max(0, Number(core.vertical_amplitude) || 0);

			const appearDuration = Math.max(0.05, (Number(core.appear_duration) || 420) / 1000);
			const appearStagger = Math.max(0, (Number(core.appear_stagger) || 0) / 1000);
			const colorDuration = Math.max(0.05, (Number(core.color_duration) || 420) / 1000);
			const settleDuration = Math.max(0, (Number(core.settle_duration) || 0) / 1000);
			const startScale = Math.max(0.01, Number(core.appear_start_scale) || 0.55);
			const startY = Math.max(0, Number(core.appear_start_y) || 0);
			const appearEase = config.appear_ease || 'back.out(2.2)';
			const startDelay = Math.max(0, (Number(core.start_delay) || 0) / 1000);
			// Le délai est intégré à la chronologie (sans `delay` GSAP) pour que le
			// curseur de temps de l'aperçu live couvre toute la durée, délai inclus.
			const t0 = startDelay;

			gsap.set(rootEl, { opacity: 1 });
			// Apparition sur la lettre englobante (opacité / échelle / décalage),
			// tandis que le glyphe interne porte les couleurs, la rotation et le
			// déplacement vertical du rendu du logo, sans conflit de transformation.
			gsap.set(allLetters, {
				opacity: 0,
				scale: startScale,
				y: startY,
				x: 0,
				rotation: 0,
				transformOrigin: '50% 50%'
			});
			gsap.set(glyphs, { rotation: 0, y: 0, transformOrigin: '50% 50%' });

			timeline = gsap.timeline({
				paused: true,
				onUpdate: () => {
					if (!siteIntro.livePreview || !timeline) return;
					const durationMs = Math.max(0, timeline.duration() * 1000);
					siteIntro.previewTime = Math.min(
						durationMs,
						Math.max(0, timeline.time() * 1000)
					);
				},
				onComplete: () => {
					if (!siteIntro.livePreview || !timeline) return;
					if (siteIntro.previewLoop) {
						timeline.restart();
						siteIntro.previewPlaying = true;
					} else {
						siteIntro.previewPlaying = false;
						siteIntro.previewTime = Math.max(0, timeline.duration() * 1000);
					}
				}
			});
			const colorStep = colorDuration / colorsCount;

			sourceLetters.forEach((letter, index) => {
				const glyph = glyphs[index];
				const start = t0 + index * appearStagger;
				gsap.set(letter, { color: randomHarmonyColor(base, offsets) });
				timeline.to(
					letter,
					{ opacity: 1, scale: 1, y: 0, duration: appearDuration, ease: appearEase },
					start
				);
				for (let c = 0; c < colorsCount; c += 1) {
					const color = randomHarmonyColor(base, offsets);
					const stepAt = start + c * colorStep;
					timeline.to(
						letter,
						{ color, duration: colorStep, ease: dynamic.gsapEase },
						stepAt
					);
					timeline.to(
						glyph,
						{
							rotation: (Math.random() * 2 - 1) * ampRot,
							y: (Math.random() * 2 - 1) * ampY,
							duration: colorStep,
							ease: dynamic.gsapEase
						},
						stepAt
					);
				}
				// Retour au repos des amplitudes avant la sortie / l'envol.
				timeline.to(
					glyph,
					{
						rotation: 0,
						y: 0,
						duration: settleDuration,
						ease: 'power2.out'
					},
					start + Math.max(appearDuration, colorDuration)
				);
			});

			const lastStart = Math.max(0, sourceLetters.length - 1) * appearStagger;
			const coreEnd =
				t0 + lastStart + Math.max(appearDuration, colorDuration) + settleDuration;

			if (mobile && siteIntro.home && targets) {
				// Mobile, accueil uniquement : chaque lettre s'envole vers sa
				// position exacte dans le logo du header avec un élan élastique,
				// puis l'overlay s'efface sur le vrai logo déjà en place.
				const flightDelay = Math.max(0, (Number(config.mobile_flight_delay) || 0) / 1000);
				const flightDuration = Math.max(
					0.08,
					(Number(config.mobile_flight_duration) || 840) / 1000
				);
				const flightStagger = Math.max(
					0,
					(Number(config.mobile_flight_stagger) || 0) / 1000
				);
				const flightEase = config.mobile_flight_ease || 'elastic.out(1, 0.62)';
				const overlayFade = Math.max(
					0,
					(Number(config.mobile_overlay_fade) || 0) / 1000
				);
				const headerDelay = Math.max(
					0,
					(Number(config.mobile_flight_header_delay) || 0) / 1000
				);
				const flightStart = coreEnd + flightDelay;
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
							ease: flightEase
						},
						flightStart + index * flightStagger
					);
				});
				const flightEnd =
					flightStart +
					Math.max(0, sourceLetters.length - 1) * flightStagger +
					flightDuration;
				if (live) {
					// Aperçu live : le fondu reste dans la chronologie pour être
					// contrôlable au curseur de temps et rejouable en boucle. Le délai
					// avant l'animation du header est inclus pour être visualisé.
					timeline.to(
						rootEl,
						{ opacity: 0, duration: overlayFade, ease: 'power1.out' },
						flightEnd + headerDelay
					);
				} else {
					timeline.call(
						() => {
							if (cancelled || seq !== runSeq) return;
							const startHeaderAndFade = () => {
								headerDelayTimer = 0;
								if (cancelled || seq !== runSeq) return;
								resolveSiteIntro();
								requestAnimationFrame(() =>
									requestAnimationFrame(() => {
										if (cancelled || seq !== runSeq) {
											completeSiteIntro();
											return;
										}
										gsap.to(rootEl, {
											opacity: 0,
											duration: overlayFade,
											ease: 'power1.out',
											onComplete: () => {
												if (seq !== runSeq) return;
												completeSiteIntro();
												gsap.set(rootEl, { clearProps: 'opacity' });
											}
										});
									})
								);
							};
							// L'overlay reste posé sur le logo pendant le délai
							// configuré, puis l'animation du header et le fondu
							// de l'overlay démarrent ensemble.
							if (headerDelay > 0) {
								clearHeaderDelayTimer();
								headerDelayTimer = window.setTimeout(
									startHeaderAndFade,
									headerDelay * 1000
								);
							} else {
								startHeaderAndFade();
							}
						},
						null,
						flightEnd
					);
				}
			} else {
				// Sortie normale sur bureau et sur les pages de contenu mobiles :
				// petit agrandissement cartoon (éventuellement décalé du centre
				// vers les extrémités), puis réduction lettre par lettre et fondu
				// de l'overlay avant l'animation d'entrée de la page.
				const holdDelay = Math.max(0, (Number(config.desktop_hold_delay) || 0) / 1000);
				const popScale = Math.max(1.01, Number(config.desktop_pop_scale) || 1.14);
				const popDuration = Math.max(
					0.04,
					(Number(config.desktop_pop_duration) || 200) / 1000
				);
				const popStagger = Math.max(
					0,
					(Number(config.desktop_pop_stagger) || 0) / 1000
				);
				const popEase = config.desktop_pop_ease || 'back.out(2.6)';
				const shrinkDuration = Math.max(
					0.08,
					(Number(config.desktop_shrink_duration) || 600) / 1000
				);
				const shrinkStagger = Math.max(
					0,
					(Number(config.desktop_shrink_stagger) || 0) / 1000
				);
				const shrinkEase = config.desktop_shrink_ease || 'back.in(1.7)';
				const shrinkDelay = Math.max(
					0,
					(Number(config.desktop_shrink_delay) || 0) / 1000
				);
				const overlayFade = Math.max(
					0,
					(Number(config.desktop_overlay_fade) || 0) / 1000
				);
				const exitStart = coreEnd + holdDelay;
				// Agrandissement décalé du centre vers les extrémités, puis
				// réduction lettre par lettre : chacune commence dès que son
				// propre agrandissement est terminé, augmenté du délai configuré
				// (`desktop_shrink_delay`). Le décalage de réduction reste au
				// moins aussi étalé que celui de l'agrandissement s'il est réglé
				// plus grand, sans jamais retarder une lettre déjà agrandie.
				const letterCount = Math.max(1, sourceLetters.length);
				const shrinkStaggerSpan = Math.max(popStagger, shrinkStagger);
				let exitEnd = exitStart;
				sourceLetters.forEach((letter, index) => {
					const popStart =
						exitStart + centerStaggerDelay(index, letterCount, popStagger);
					timeline.to(
						letter,
						{ scale: popScale, duration: popDuration, ease: popEase },
						popStart
					);
					const shrinkStart =
						exitStart +
						popDuration +
						shrinkDelay +
						centerStaggerDelay(index, letterCount, shrinkStaggerSpan);
					timeline.to(
						letter,
						{
							scale: 0,
							opacity: 0,
							duration: shrinkDuration,
							ease: shrinkEase
						},
						shrinkStart
					);
					exitEnd = Math.max(exitEnd, shrinkStart + shrinkDuration);
				});
				const fadeAt = exitEnd + 0.04;
				const fadeVars = {
					opacity: 0,
					duration: overlayFade,
					ease: 'power1.out'
				};
				if (!live) {
					fadeVars.onComplete = () => {
						if (seq !== runSeq) return;
						resolveSiteIntro();
						completeSiteIntro();
						gsap.set(rootEl, { clearProps: 'opacity' });
					};
				}
				timeline.to(rootEl, fadeVars, fadeAt);
			}

			if (live) {
				const durationMs = Math.max(0, timeline.duration() * 1000);
				const clampedTime = Math.min(durationMs, previousPreviewTime);
				siteIntro.previewDuration = durationMs;
				siteIntro.previewTime = clampedTime;
				timeline.time(clampedTime / 1000, true);
				if (previousPreviewPlaying) {
					siteIntro.previewPlaying = true;
					if (clampedTime >= durationMs - 1) timeline.restart();
					else timeline.play();
				} else {
					siteIntro.previewPlaying = false;
					timeline.pause();
				}
			} else {
				timeline.play(0);
			}
		} catch {
			if (seq === runSeq) abortSiteIntro();
		}
	}

	// Démarre à l'activation initiale et à chaque rejeu depuis le panneau.
	$effect(() => {
		const version = siteIntro.version;
		const active = siteIntro.active;
		if (!browser || !active) return;
		if (!rootEl || !logoEl) return;
		if (lastRunVersion === version) return;
		lastRunVersion = version;
		cancelled = false;
		void runIntro();
	});

	// Reconstruit l'aperçu live dès qu'un réglage de l'intro change (en conservant
	// le temps courant et l'état lecture/pause).
	$effect(() => {
		const live = siteIntro.livePreview;
		const signature = livePreviewSignature;
		if (!browser || !live) {
			lastLiveSignature = null;
			return;
		}
		if (!rootEl || !logoEl) return;
		if (lastLiveSignature === null) {
			lastLiveSignature = signature;
			return;
		}
		if (lastLiveSignature === signature) return;
		lastLiveSignature = signature;
		cancelled = false;
		void runIntro();
	});

	onMount(() => {
		cancelled = false;
		const unregister = registerSiteIntroPreview({
			play() {
				if (!siteIntro.livePreview || !timeline) return;
				const duration = timeline.duration();
				if (timeline.time() >= duration - 0.002) timeline.restart();
				else timeline.play();
				siteIntro.previewPlaying = true;
			},
			pause() {
				timeline?.pause();
				siteIntro.previewPlaying = false;
			},
			seek(ms) {
				if (!siteIntro.livePreview || !timeline) return;
				const durationMs = Math.max(0, timeline.duration() * 1000);
				const next = Math.max(0, Math.min(durationMs, Number(ms) || 0));
				timeline.pause();
				timeline.time(next / 1000, true);
				siteIntro.previewTime = next;
				siteIntro.previewPlaying = false;
			},
			stop() {
				runSeq += 1;
				timeline?.kill();
				timeline = null;
				lastLiveSignature = null;
				clearIntroElements();
				siteIntro.previewPlaying = false;
			}
		});
		return () => unregister?.();
	});

	onDestroy(() => {
		cancelled = true;
		runSeq += 1;
		clearHeaderDelayTimer();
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
								<span
									class="cem-logo-letter cem-anim-letter cem-intro-letter"
									aria-hidden="true"
								><span class="cem-intro-letter-glyph">{item.char}</span></span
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
