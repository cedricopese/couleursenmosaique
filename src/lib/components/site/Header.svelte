<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import gsap from 'gsap';
	import { onRollyChange } from '$lib/scroll/rolly-store.js';
	import {
		editor,
		resolveDynamic,
		computePageEntrySchedule,
		HEADER_INTRO_SELECTOR
	} from '$lib/edit/editor.svelte.js';
	import {
		HARMONY_OFFSETS,
		harmonyBaseHsla,
		linksAmplitudeDivisor,
		linksAnimationEnabled,
		randomHarmonyColor,
		randomHarmonyColorForTheme
	} from '$lib/edit/harmony.js';
	import EditableText from './EditableText.svelte';

	let { site, user = null } = $props();

	let headerEl = $state(null);
	let logoEl = $state(null);
	let headerTween = null;
	const currentSite = $derived(editor.active && editor.site ? editor.site : site);
	const currentTheme = $derived((editor.active && editor.site?.theme) || site?.theme || {});
	const editable = $derived(Boolean(editor.active && !editor.settingsOpen));
	const identity = $derived(currentSite.identity || {});
	const navigation = $derived(currentSite.navigation || []);

	const logoLines = $derived([identity.logo_line1 || '', identity.logo_line2 || '']);
	function tokenizeLabel(text, startIndex = 0) {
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
	// Les lettres sont découpées pour l'animation GSAP, mais regroupées par mot
	// dans des blocs insécables pour conserver les retours à la ligne d'origine.
	const logoLinesTokens = $derived.by(() => {
		let index = 0;
		return logoLines.map((line) => {
			const result = tokenizeLabel(line, index);
			index = result.nextIndex;
			return result.tokens;
		});
	});
	const menuTokens = $derived.by(() => {
		let index = 0;
		return navigation.map((item) => {
			const result = tokenizeLabel(item.label || '', index);
			index = result.nextIndex;
			return result.tokens;
		});
	});

	let autoTimer = null;
	let hoverActive = false;
	let hoveredMenuLink = null;
	let destroyed = false;
	let lastLogoSignature = null;
	let lastEditorContext = null;
	const activeRuns = new Map();

	function getAnimLetters(rootEl) {
		if (!rootEl) return [];
		return Array.from(rootEl.querySelectorAll('.cem-anim-letter:not(.is-space)'));
	}

	function resetAnimLetters(rootEl, animate = false) {
		const letters = getAnimLetters(rootEl);
		if (!letters.length) return;
		gsap.killTweensOf(letters);
		if (animate) {
			gsap.to(letters, {
				color: '',
				rotation: 0,
				y: 0,
				duration: 0.35,
				ease: 'power2.out',
				clearProps: 'color,transform'
			});
		} else {
			gsap.set(letters, { clearProps: 'color,transform' });
		}
	}

	function stopRun(rootEl, { reset = true, animate = false } = {}) {
		if (!rootEl) return;
		const run = activeRuns.get(rootEl);
		if (run) {
			run.timelines.forEach((tl) => tl.kill());
			activeRuns.delete(rootEl);
		}
		if (reset) resetAnimLetters(rootEl, animate);
	}

	function clearRandomMenuColor(link) {
		if (!(link instanceof HTMLElement)) return;
		link.style.removeProperty('color');
		link.style.removeProperty('transition');
	}

	function applyRandomMenuColor(link) {
		if (!(link instanceof HTMLElement)) return;
		link.style.setProperty('transition', 'color 0.25s ease', 'important');
		link.style.setProperty('color', randomHarmonyColorForTheme(currentTheme), 'important');
	}

	function stopAllRuns(reset = true) {
		if (hoveredMenuLink) clearRandomMenuColor(hoveredMenuLink);
		for (const rootEl of Array.from(activeRuns.keys())) {
			stopRun(rootEl, { reset, animate: false });
		}
		hoverActive = false;
		hoveredMenuLink = null;
	}

	function runLetterAnimationOn(rootEl, { infinite = false, cycles = 2 } = {}) {
		if (!browser || destroyed || !rootEl) return;
		if (editor.active && !editor.settingsOpen) return;
		const config = currentTheme?.logo_animation || {};
		const dynamic = resolveDynamic(currentTheme, config.dynamic);
		const duration = Math.max(0.05, dynamic.duration / 1000);
		const delay = dynamic.delay / 1000;
		const stagger = dynamic.stagger / 1000;
		// Les liens (menu) utilisent les mêmes réglages que le logo, mais avec des
		// amplitudes divisées par le nombre configuré (2 par défaut).
		const amplitudeDivisor = rootEl === logoEl ? 1 : linksAmplitudeDivisor(currentTheme, config);
		const ampRot = Math.max(0, Number(config.rotation_amplitude) || 0) / amplitudeDivisor;
		const ampY = Math.max(0, Number(config.vertical_amplitude) || 0) / amplitudeDivisor;
		const count = Math.max(2, Math.min(12, Math.round(Number(config.colors_per_letter) || 4)));
		const offsets = HARMONY_OFFSETS[config.harmony] || HARMONY_OFFSETS.analogous;
		const base = harmonyBaseHsla(currentTheme, config);
		const letters = getAnimLetters(rootEl);
		if (!letters.length) return;

		stopRun(rootEl, { reset: false });
		gsap.killTweensOf(letters);

		const timelines = [];
		let remaining = letters.length;

		letters.forEach((el, index) => {
			// Couleur immédiate précédant l'animation : aléatoire dans l'harmonie.
			const initialColor = randomHarmonyColor(base, offsets);
			gsap.set(el, { color: initialColor, rotation: 0, y: 0, transformOrigin: '50% 50%' });
			const colors = Array.from({ length: count }, () => randomHarmonyColor(base, offsets));
			const stepDuration = duration / Math.max(1, colors.length);
			const tl = gsap.timeline({
				repeat: infinite ? -1 : Math.max(0, cycles - 1),
				delay: delay + index * stagger,
				onComplete: infinite
					? null
					: () => {
							gsap.to(el, {
								color: '',
								rotation: 0,
								y: 0,
								duration: 0.35,
								ease: 'power2.out',
								clearProps: 'color,transform'
							});
							remaining -= 1;
							if (remaining <= 0 && activeRuns.get(rootEl)?.timelines === timelines) {
								activeRuns.delete(rootEl);
							}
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
		activeRuns.set(rootEl, { timelines });
	}

	function clearAutoTimer() {
		if (autoTimer) {
			clearTimeout(autoTimer);
			autoTimer = null;
		}
	}

	function scheduleAuto() {
		clearAutoTimer();
		if (!browser || destroyed) return;
		if (editor.active && !editor.settingsOpen) return;
		const config = currentTheme?.logo_animation || {};
		if (!config.auto_enabled) return;
		let seconds = Number(config.auto_interval) || 6;
		if (config.auto_mode === 'irregular') {
			const min = Math.max(1, Number(config.auto_interval_min) || 3);
			const max = Math.max(min, Number(config.auto_interval_max) || 10);
			seconds = min + Math.random() * (max - min);
		}
		autoTimer = setTimeout(() => {
			if (!destroyed && !hoverActive && !(editor.active && !editor.settingsOpen)) {
				runLetterAnimationOn(logoEl, { infinite: false, cycles: 2 });
			}
			scheduleAuto();
		}, Math.max(1000, seconds * 1000));
	}

	function onLogoEnter() {
		if (editor.active && !editor.settingsOpen) return;
		const config = currentTheme?.logo_animation || {};
		if (config.hover_enabled === false) return;
		hoverActive = true;
		runLetterAnimationOn(logoEl, { infinite: true });
	}

	function onLogoLeave() {
		if (!hoverActive) return;
		hoverActive = false;
		stopRun(logoEl, { reset: true, animate: true });
	}

	// Les liens du menu réutilisent exactement les mêmes paramètres que le logo
	// (couleurs, harmonie, mouvement, dynamique) lorsque l'animation de tous les
	// liens est activée. Sinon, au survol, ils prennent une couleur aléatoire
	// issue de l'harmonie choisie dans les paramètres d'animation du logo.
	function onMenuEnter(event) {
		if (editor.active && !editor.settingsOpen) return;
		const link = event.currentTarget;
		if (!(link instanceof HTMLElement)) return;
		if (hoveredMenuLink && hoveredMenuLink !== link) {
			clearRandomMenuColor(hoveredMenuLink);
			stopRun(hoveredMenuLink, { reset: true, animate: true });
		}
		hoveredMenuLink = link;
		if (!linksAnimationEnabled(currentTheme)) {
			stopRun(link, { reset: true, animate: false });
			applyRandomMenuColor(link);
			return;
		}
		clearRandomMenuColor(link);
		runLetterAnimationOn(link, { infinite: true });
	}

	function onMenuLeave(event) {
		const link = event.currentTarget;
		if (!(link instanceof HTMLElement) || hoveredMenuLink !== link) return;
		hoveredMenuLink = null;
		clearRandomMenuColor(link);
		stopRun(link, { reset: true, animate: true });
	}

	function updateHeaderOffset(state = null) {
		if (!headerEl || !browser) return;
		const desktop = window.matchMedia('(min-width: 1024px) and (min-height: 768px)').matches;
		if (desktop && state) {
			headerEl.style.transform = `translate3d(0, ${Number(state.current || 0)}px, 0)`;
		} else if (desktop) {
			headerEl.style.transform = 'translate3d(0, 0, 0)';
		} else {
			headerEl.style.transform = '';
		}
	}

	function playHeaderIntro(force = false) {
		if (!browser || !headerEl) return;
		if (editor.active && !force) return;
		headerTween?.kill();
		headerTween = null;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const schedule = computePageEntrySchedule(currentTheme || {});
		if (reduce || !schedule) {
			const items = headerEl.querySelectorAll(HEADER_INTRO_SELECTOR);
			gsap.killTweensOf(items);
			gsap.set(items, { clearProps: 'transform,opacity' });
			return;
		}
		const items = headerEl.querySelectorAll(HEADER_INTRO_SELECTOR);
		if (!items.length) return;
		// Désactive les transitions CSS de survol pendant l'entrée GSAP.
		document.documentElement.classList.add('cem-intro-running');
		gsap.killTweensOf(items);
		headerTween = gsap.fromTo(
			items,
			{ y: 24, opacity: 0 },
			{
				y: 0,
				opacity: 1,
				duration: schedule.headerDuration,
				stagger: schedule.headerStagger,
				delay: schedule.dynamic.delay / 1000,
				ease: schedule.dynamic.gsapEase,
				clearProps: 'transform,opacity'
			}
		);
	}

	onMount(() => {
		const unsub = onRollyChange((state) => updateHeaderOffset(state));
		const onResize = () => updateHeaderOffset(null);
		window.addEventListener('resize', onResize);
		const onPreviewEntry = () => {
			if (editor.active && editor.settingsOpen) playHeaderIntro(true);
		};
		window.addEventListener('cem:preview-page-entry', onPreviewEntry);

		playHeaderIntro();
		scheduleAuto();

		return () => {
			headerTween?.kill();
			headerTween = null;
			unsub?.();
			window.removeEventListener('resize', onResize);
			window.removeEventListener('cem:preview-page-entry', onPreviewEntry);
		};
	});

	$effect(() => {
		if (!browser) return;
		// Toute modification des paramètres d'animation du logo (ou l'ouverture
		// du panneau de réglages) est reflétée immédiatement, y compris en édition.
		const config = currentTheme?.logo_animation || {};
		const dynamic = resolveDynamic(currentTheme || {}, config.dynamic);
		const signature = JSON.stringify([
			config.hover_enabled !== false,
			config.links_enabled !== false,
			config.links_amplitude_divisor,
			config.dynamic || '',
			config.colors_per_letter,
			config.harmony,
			config.rotation_amplitude,
			config.vertical_amplitude,
			config.base_color,
			config.auto_enabled,
			config.auto_mode,
			config.auto_interval,
			config.auto_interval_min,
			config.auto_interval_max,
			dynamic.duration,
			dynamic.delay,
			dynamic.stagger,
			dynamic.easing
		]);
		const configChanged = lastLogoSignature !== null && signature !== lastLogoSignature;
		lastLogoSignature = signature;

		const contextKey = `${editor.active ? 1 : 0}-${editor.settingsOpen ? 1 : 0}`;
		if (lastEditorContext !== null && contextKey !== lastEditorContext) {
			stopAllRuns(true);
		}
		lastEditorContext = contextKey;

		if (editor.active && !editor.settingsOpen) {
			clearAutoTimer();
			stopAllRuns(true);
			return;
		}
		// Animation du logo (survol / lancement automatique).
		if (config.hover_enabled === false) {
			if (hoverActive) {
				hoverActive = false;
				stopRun(logoEl, { reset: true, animate: true });
			}
		} else {
			if (hoverActive && logoEl) {
				// Paramètres modifiés pendant un survol : aperçu mis à jour aussitôt.
				runLetterAnimationOn(logoEl, { infinite: true });
			}
			if (
				configChanged &&
				editor.active &&
				editor.settingsOpen &&
				!hoverActive &&
				logoEl
			) {
				// Modification en direct dans le panneau : un cycle d'aperçu est joué
				// immédiatement, sans attendre un nouveau survol.
				runLetterAnimationOn(logoEl, { infinite: false, cycles: 1 });
			}
		}

		// Liens du menu : animation des lettres ou couleur aléatoire selon l'option.
		if (hoveredMenuLink) {
			if (hoveredMenuLink.isConnected) {
				if (linksAnimationEnabled(currentTheme)) {
					clearRandomMenuColor(hoveredMenuLink);
					runLetterAnimationOn(hoveredMenuLink, { infinite: true });
				} else {
					stopRun(hoveredMenuLink, { reset: true, animate: false });
					applyRandomMenuColor(hoveredMenuLink);
				}
			} else {
				hoveredMenuLink = null;
			}
		}
		scheduleAuto();
	});

	onDestroy(() => {
		destroyed = true;
		clearAutoTimer();
		if (hoveredMenuLink) clearRandomMenuColor(hoveredMenuLink);
		for (const rootEl of Array.from(activeRuns.keys())) {
			stopRun(rootEl, { reset: false });
		}
		activeRuns.clear();
		headerTween?.kill();
		headerTween = null;
	});

	function updateIdentity(key, value) {
		if (editor.active && editor.site) editor.site.identity[key] = value;
	}

	function updateNavLabel(index, value) {
		if (editor.active && editor.site) editor.site.navigation[index].label = value;
	}
</script>

<header
	bind:this={headerEl}
	data-header-layout={currentTheme.header_layout || 'grid'}
	data-header-justify={currentTheme.header_justify || 'auto'}
	data-header-editable={editable ? 'true' : 'false'}
>
	<div class="site-branding">
		<div class="site-logo">
			{#if editable}
				<EditableText
					as="span"
					value={identity.logo_line1}
					placeholder="Ligne 1"
					oninput={(v) => updateIdentity('logo_line1', v)}
				/><br />
				<EditableText
					as="span"
					value={identity.logo_line2}
					placeholder="Ligne 2"
					oninput={(v) => updateIdentity('logo_line2', v)}
				/>
			{:else}
				<a
					class="site-logo-link"
					href="/"
					aria-label={`${logoLines[0]} ${logoLines[1]} — Accueil`}
					onpointerenter={onLogoEnter}
					onpointerleave={onLogoLeave}
				>
					<span class="cem-logo-text" bind:this={logoEl} aria-hidden="true">
						{#each logoLinesTokens as line, lineIndex}
							{#if lineIndex > 0}<br />{/if}
							{#each line as token, tokenIndex (tokenIndex)}
								{#if token.type === 'word'}
									<span class="cem-logo-word">
										{#each token.letters as item (item.index)}
											<span class="cem-logo-letter cem-anim-letter" aria-hidden="true">{item.char}</span>
										{/each}
									</span>
								{:else}
									<span class="cem-logo-letter cem-anim-letter is-space" aria-hidden="true">&#160;</span>
								{/if}
							{/each}
						{/each}
					</span>
				</a>
			{/if}
		</div>
		<div class="site-infos">
			<p class="site-description">
				<span>
					{#if editable}
						<EditableText
							as="span"
							value={identity.tagline}
							placeholder="Accroche"
							oninput={(v) => updateIdentity('tagline', v)}
						/>
					{:else}
						{identity.tagline}
					{/if}
				</span>
				<span class="site-author">
					{#if editable}
						<EditableText
							as="span"
							value={identity.author_prefix}
							placeholder="par"
							oninput={(v) => updateIdentity('author_prefix', v)}
						/>
					{:else}
						{identity.author_prefix}
					{/if}
					{' '}
					<a href={identity.author_href || '/florence-sagnard'}>
						{#if editable}
							<EditableText
								as="span"
								value={identity.author_name}
								placeholder="Nom"
								oninput={(v) => updateIdentity('author_name', v)}
							/>
						{:else}
							{identity.author_name}
						{/if}
					</a>
				</span>
			</p>
			<p class="site-address">
				{#if editable}
					<EditableText
						as="span"
						value={identity.address_line1}
						placeholder="Adresse"
						oninput={(v) => updateIdentity('address_line1', v)}
					/><br />
					<EditableText
						as="span"
						value={identity.address_line2}
						placeholder="Code postal, ville"
						oninput={(v) => updateIdentity('address_line2', v)}
					/>
				{:else}
					{identity.address_line1}<br />{identity.address_line2}
				{/if}
			</p>
			<p class="site-phone">
				{#if editable}
					<EditableText
						as="span"
						value={identity.phone_label}
						placeholder="Libellé"
						oninput={(v) => updateIdentity('phone_label', v)}
					/><br />
					<EditableText
						as="span"
						value={identity.phone}
						placeholder="Téléphone"
						oninput={(v) => updateIdentity('phone', v)}
					/>
				{:else}
					{identity.phone_label}<br />{identity.phone}
				{/if}
			</p>
		</div>
	</div>
	<ul class="site-menu" data-menu-layout={currentTheme.menu_layout || 'list'}>
		{#each navigation as item, index (index)}
			<li style={`--cem-menu-item-index:${index}`}>
				{#if editable}
					<a
						href={item.href}
						onclick={(event) => {
							if (editor.active) event.preventDefault();
						}}
					>
						<EditableText
							as="span"
							value={item.label}
							placeholder="Lien"
							oninput={(v) => updateNavLabel(index, v)}
						/>
					</a>
				{:else}
					<a
						href={item.href}
						aria-label={item.label}
						onpointerenter={onMenuEnter}
						onpointerleave={onMenuLeave}
					>
						{#each menuTokens[index] || [] as token, tokenIndex (tokenIndex)}
							{#if token.type === 'word'}
								<span class="cem-menu-word">
									{#each token.letters as letter (letter.index)}
										<span class="cem-menu-letter cem-anim-letter" aria-hidden="true">{letter.char}</span>
									{/each}
								</span>
							{:else}
								<span class="cem-menu-letter cem-anim-letter is-space" aria-hidden="true">&#160;</span>
							{/if}
						{/each}
					</a>
				{/if}
			</li>
		{/each}
	</ul>
</header>
