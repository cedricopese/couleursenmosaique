<script>
	import { onMount, onDestroy, tick } from 'svelte';
	import { browser } from '$app/environment';
	import { page as pageState } from '$app/state';
	import gsap from 'gsap';
	import { onRollyChange, setRollyPaused } from '$lib/scroll/rolly-store.js';
	import {
		editor,
		resolveDynamic,
		resolveColorValue,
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
	import { whenInitialPageImagesReady } from '$lib/navigation/image-preload.js';
	import { siteIntro } from '$lib/intro/site-intro.svelte.js';
	import { cart, cartCount } from '$lib/shop/cart.svelte.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import EditableText from './EditableText.svelte';

	let { site, user = null, isHome = false } = $props();

	let headerEl = $state(null);
	let barEl = $state(null);
	let logoEl = $state(null);
	let barLogoEl = $state(null);
	let mobileHeaderOpen = $state(false);
	let mobileBarHidden = $state(false);
	const cartItemsCount = $derived(cartCount(cart.items));
	let isMobileViewport = $state(false);
	let headerTween = null;
	let mobileContinuousActive = false;
	let lastHeaderPathname = null;
	let lastBarScrollY = 0;
	const MOBILE_MEDIA = '(max-width: 1023px), (max-height: 767px)';
	const currentSite = $derived(editor.active && editor.site ? editor.site : site);
	const currentTheme = $derived((editor.active && editor.site?.theme) || site?.theme || {});
	const editable = $derived(Boolean(editor.active && !editor.settingsOpen));
	const identity = $derived(currentSite.identity || {});
	const allNavigation = $derived(currentSite.navigation || []);
	// Un lien caché reste dans les réglages de navigation mais n'est pas rendu
	// dans le menu (on conserve son index d'origine pour l'édition en place).
	const navigation = $derived(
		allNavigation
			.map((item, sourceIndex) => ({ item, sourceIndex }))
			.filter(({ item }) => !item.hidden)
	);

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
		return navigation.map(({ item }) => {
			const result = tokenizeLabel(item.label || '', index);
			index = result.nextIndex;
			return result.tokens;
		});
	});
	const cartLabelTokens = tokenizeLabel('Mon panier', 0).tokens;

	let autoTimer = null;
	let hoverActive = false;
	let hoveredMenuLink = null;
	let destroyed = false;
	let lastLogoSignature = null;
	let lastEditorContext = null;
	const activeRuns = new Map();
	const activeMenuColors = new Map();
	let activeMenuSuppressed = $state(false);

	function getAnimLetters(rootEl) {
		if (!rootEl) return [];
		return Array.from(rootEl.querySelectorAll('.cem-anim-letter:not(.is-space)'));
	}

	function normalizeMenuPath(value) {
		const v = String(value || '/').replace(/\/+$/, '');
		return v || '/';
	}

	function menuPathPart(href) {
		const raw = String(href || '').trim();
		if (!raw || raw.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(raw)) return '';
		const pathPart = raw.split('#')[0].split('?')[0];
		return pathPart.startsWith('/') ? pathPart : '';
	}

	function isActiveNav(href) {
		const pathPart = menuPathPart(href);
		if (!pathPart) return false;
		const targetPath = normalizeMenuPath(pathPart);
		const currentPath = normalizeMenuPath(browser ? pageState.url?.pathname : '/');
		if (targetPath === currentPath) return true;
		// La page d'accueil "/" est la page Atelier : le lien Atelier reste actif
		// à l'arrivée sur le site, uniquement en vue bureau.
		if (currentPath === '/' && !isMobileViewport && targetPath === '/atelier') return true;
		return false;
	}

	function activeMenuStyle(href) {
		if (!isActiveNav(href)) return '';
		const config = currentTheme?.logo_animation || {};
		const rawColor = config.active_color || config.base_color || 'palette:logo-hover';
		const color = resolveColorValue(currentTheme, rawColor, '#96f021') || '#96f021';
		const x = Number(config.active_x) || 0;
		const y = Number(config.active_y) || 0;
		const rotation = Number(config.active_rotation) || 0;
		return `--cem-menu-active-color:${color};--cem-menu-active-x:${x}px;--cem-menu-active-y:${y}px;--cem-menu-active-rotate:${rotation}deg;`;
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

	function getActiveMenuLink() {
		if (!browser) return null;
		const navLink = document.querySelector('.cem-site > header .site-menu a.is-active-page');
		if (navLink) return navLink;
		const cartLinks = Array.from(document.querySelectorAll('.cem-site .cem-cart-link.is-active-page'));
		if (!cartLinks.length) return null;
		// Le panier existe en version bureau (coin) et mobile (barre compacte) :
		// on privilégie celui qui est réellement visible.
		return cartLinks.find((link) => link.getClientRects().length > 0) || cartLinks[0];
	}

	function saveActiveMenuColors(link) {
		if (!(link instanceof HTMLElement)) return;
		const letters = getAnimLetters(link);
		if (!letters.length) return;
		activeMenuColors.set(
			link,
			letters.map((el) => el.style.color || getComputedStyle(el).color)
		);
	}

	// Couleurs aléatoires par lettre issues de l'harmonie de l'animation du logo
	// et des liens : utilisées pour que le menu actif garde toujours ses couleurs
	// (même sans survol, après chargement, navigation ou réduction des animations).
	function generateMenuLetterColors(link) {
		const letters = getAnimLetters(link);
		if (!letters.length) return [];
		const config = currentTheme?.logo_animation || {};
		const offsets = HARMONY_OFFSETS[config.harmony] || HARMONY_OFFSETS.analogous;
		const base = harmonyBaseHsla(currentTheme, config);
		return letters.map(() => randomHarmonyColor(base, offsets));
	}

	function applyMenuLetterColors(link, colors) {
		if (!(link instanceof HTMLElement)) return;
		const letters = getAnimLetters(link);
		if (!letters.length || !colors || colors.length !== letters.length) return;
		gsap.killTweensOf(letters);
		letters.forEach((el, index) => {
			gsap.set(el, { rotation: 0, y: 0, clearProps: 'transform' });
			el.style.color = colors[index];
		});
		activeMenuColors.set(link, [...colors]);
	}

	function applyActiveMenuColors(link) {
		if (!(link instanceof HTMLElement)) return;
		const letters = getAnimLetters(link);
		if (!letters.length) return;
		let saved = activeMenuColors.get(link);
		if (!saved || saved.length !== letters.length) {
			saved = generateMenuLetterColors(link);
		}
		applyMenuLetterColors(link, saved);
	}

	// Applique les couleurs aléatoires au menu actif dès qu'il est affiché et,
	// si son animation est disponible, la joue une fois pour que ses couleurs
	// proviennent bien de son animation puis restent en place.
	function primeActiveMenuColors() {
		if (!browser || destroyed) return;
		const link = getActiveMenuLink();
		if (!(link instanceof HTMLElement)) return;
		const letters = getAnimLetters(link);
		if (!letters.length) return;
		const saved = activeMenuColors.get(link);
		const hasSaved = Boolean(saved && saved.length === letters.length);
		const hasInline = letters.every((el) => Boolean(el.style.color));
		if (activeRuns.has(link)) return;
		if (hasSaved) {
			if (!hasInline) applyActiveMenuColors(link);
			return;
		}
		if (hasInline) {
			saveActiveMenuColors(link);
			return;
		}
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		activeMenuColors.set(link, generateMenuLetterColors(link));
		if (linksAnimationEnabled(currentTheme) && !reduce) {
			runLetterAnimationOn(link, { infinite: false, cycles: 1, keepActiveColors: true });
		} else {
			applyActiveMenuColors(link);
		}
	}

	// Le menu actif s'efface temporairement (rendu par défaut) quand un autre
	// menu est survolé, puis retrouve ses couleurs personnelles par lettre.
	function setActiveMenuSuppressed(next) {
		const shouldSuppress = Boolean(next);
		if (activeMenuSuppressed === shouldSuppress) return;
		activeMenuSuppressed = shouldSuppress;
		const activeLink = getActiveMenuLink();
		if (!activeLink) return;
		const letters = getAnimLetters(activeLink);
		if (shouldSuppress) {
			if (activeRuns.has(activeLink)) {
				stopRun(activeLink, { reset: true, animate: false });
			} else {
				gsap.killTweensOf(letters);
				gsap.set(letters, { clearProps: 'color,transform' });
			}
		} else {
			applyActiveMenuColors(activeLink);
		}
	}

	function resetMenuActiveState() {
		if (!browser) return;
		for (const link of Array.from(
			document.querySelectorAll('.cem-site > header .site-menu a, .cem-site .cem-cart-link')
		)) {
			if (activeRuns.has(link)) stopRun(link, { reset: true, animate: false });
			activeMenuColors.delete(link);
			resetAnimLetters(link, false);
		}
		activeMenuSuppressed = false;
		hoveredMenuLink = null;
	}

	// Capture les couleurs par lettre du lien de menu avant que la navigation ne
	// réinitialise les animations du header, puis les réapplique au lien devenu
	// actif sur la nouvelle page. Un lien simplement survolé (sans animation ni
	// couleur propre) n'est pas capturé : il garde le rendu actif par défaut.
	function snapshotAnimatedMenuColors(pathname) {
		if (!browser) return null;
		const path = normalizeMenuPath(pathname);
		const link = Array.from(
			document.querySelectorAll('.cem-site > header .site-menu a')
		).find((item) => normalizeMenuPath(menuPathPart(item.getAttribute('href'))) === path);
		if (!(link instanceof HTMLElement)) return null;
		const letters = getAnimLetters(link);
		if (!letters.length) return null;
		const hasOwnColors =
			activeRuns.has(link) ||
			Boolean(link.style.color) ||
			letters.some((el) => Boolean(el.style.color));
		if (!hasOwnColors) return null;
		return {
			path,
			colors: letters.map((el) => el.style.color || getComputedStyle(el).color)
		};
	}

	function restoreAnimatedMenuColors(snapshot) {
		if (!browser || !snapshot) return;
		const link = Array.from(
			document.querySelectorAll('.cem-site > header .site-menu a')
		).find((item) => normalizeMenuPath(menuPathPart(item.getAttribute('href'))) === snapshot.path);
		if (!(link instanceof HTMLElement)) return;
		const letters = getAnimLetters(link);
		if (!letters.length || letters.length !== snapshot.colors.length) return;
		gsap.killTweensOf(letters);
		letters.forEach((el, index) => {
			gsap.set(el, { rotation: 0, y: 0, clearProps: 'transform' });
			el.style.color = snapshot.colors[index];
		});
		activeMenuColors.set(link, [...snapshot.colors]);
	}

	function runLetterAnimationOn(
		rootEl,
		{ infinite = false, cycles = 2, keepActiveColors = false } = {}
	) {
		if (!browser || destroyed || !rootEl) return;
		const config = currentTheme?.logo_animation || {};
		const dynamic = resolveDynamic(currentTheme, config.dynamic);
		const duration = Math.max(0.05, dynamic.duration / 1000);
		const delay = dynamic.delay / 1000;
		const stagger = dynamic.stagger / 1000;
		// Les liens (menu) utilisent les mêmes réglages que le logo, mais avec des
		// amplitudes divisées par le nombre configuré (2 par défaut). Le petit logo
		// de la barre mobile est un logo (amplitude pleine).
		const isLogoRoot = rootEl === logoEl || rootEl === barLogoEl;
		const amplitudeDivisor = isLogoRoot ? 1 : linksAmplitudeDivisor(currentTheme, config);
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
							if (keepActiveColors) {
								// Conserve la dernière couleur propre à chaque lettre ; seules
								// les amplitudes de mouvement reviennent au repos.
								gsap.to(el, {
									rotation: 0,
									y: 0,
									duration: 0.35,
									ease: 'power2.out',
									clearProps: 'transform'
								});
							} else {
								gsap.to(el, {
									color: '',
									rotation: 0,
									y: 0,
									duration: 0.35,
									ease: 'power2.out',
									clearProps: 'color,transform'
								});
							}
							remaining -= 1;
							if (remaining <= 0 && activeRuns.get(rootEl)?.timelines === timelines) {
								if (keepActiveColors) saveActiveMenuColors(rootEl);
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

	function shouldRunMobileContinuous() {
		if (!browser || destroyed || !isMobileViewport) return false;
		if (siteIntro.active) return false;
		const config = currentTheme?.logo_animation || {};
		if (config.mobile_continuous === false) return false;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
		return true;
	}

	function startContinuousLogos() {
		mobileContinuousActive = true;
		hoverActive = false;
		for (const root of [logoEl, barLogoEl]) {
			if (root) runLetterAnimationOn(root, { infinite: true });
		}
	}

	function stopContinuousLogos() {
		if (!mobileContinuousActive) return;
		mobileContinuousActive = false;
		for (const root of [logoEl, barLogoEl]) {
			if (root) stopRun(root, { reset: true, animate: true });
		}
	}

	function scheduleAuto() {
		clearAutoTimer();
		if (!browser || destroyed) return;
		if (siteIntro.active) return;
		if (mobileContinuousActive) return;
		const config = currentTheme?.logo_animation || {};
		const mobile = Boolean(isMobileViewport);
		// Sur mobile : lancement automatique et intervalles dédiés (mobile_auto_*) ;
		// sur desktop : réglages auto_* habituels.
		const enabled = mobile ? config.mobile_auto_enabled !== false : Boolean(config.auto_enabled);
		if (!enabled) return;
		const mode = mobile
			? config.mobile_auto_mode === 'regular'
				? 'regular'
				: 'irregular'
			: config.auto_mode === 'irregular'
				? 'irregular'
				: 'regular';
		let seconds = mobile
			? Number(config.mobile_auto_interval) || 6
			: Number(config.auto_interval) || 6;
		if (mode === 'irregular') {
			const rawMin = mobile
				? Number(config.mobile_auto_interval_min) || 3
				: Number(config.auto_interval_min) || 3;
			const rawMax = mobile
				? Number(config.mobile_auto_interval_max) || 10
				: Number(config.auto_interval_max) || 10;
			const min = Math.max(1, rawMin);
			const max = Math.max(min, rawMax);
			seconds = min + Math.random() * (max - min);
		}
		autoTimer = setTimeout(() => {
			if (!destroyed && !hoverActive) {
				runLetterAnimationOn(logoEl, { infinite: false, cycles: 2 });
				if (mobile && barLogoEl) {
					runLetterAnimationOn(barLogoEl, { infinite: false, cycles: 2 });
				}
			}
			scheduleAuto();
		}, Math.max(1000, seconds * 1000));
	}

	function onLogoEnter() {
		if (mobileContinuousActive) return;
		const config = currentTheme?.logo_animation || {};
		if (config.hover_enabled === false) return;
		hoverActive = true;
		runLetterAnimationOn(logoEl, { infinite: true });
	}

	function onLogoLeave() {
		if (mobileContinuousActive) return;
		if (!hoverActive) return;
		hoverActive = false;
		stopRun(logoEl, { reset: true, animate: true });
	}

	// Les liens du menu réutilisent exactement les mêmes paramètres que le logo
	// (couleurs, harmonie, mouvement, dynamique) lorsque l'animation de tous les
	// liens est activée. Sinon, au survol, ils prennent une couleur aléatoire
	// issue de l'harmonie choisie dans les paramètres d'animation du logo.
	function onMenuEnter(event) {
		const link = event.currentTarget;
		if (!(link instanceof HTMLElement)) return;
		if (hoveredMenuLink && hoveredMenuLink !== link) {
			clearRandomMenuColor(hoveredMenuLink);
			if (isActiveNav(hoveredMenuLink.getAttribute('href'))) {
				stopRun(hoveredMenuLink, { reset: false });
			} else {
				stopRun(hoveredMenuLink, { reset: true, animate: true });
			}
		}
		hoveredMenuLink = link;
		const activeLink = isActiveNav(link.getAttribute('href'));
		// Un autre menu est survolé : le menu actif reprend le rendu par défaut.
		setActiveMenuSuppressed(!activeLink);
		if (!linksAnimationEnabled(currentTheme)) {
			stopRun(link, { reset: true, animate: false });
			if (!activeLink) {
				applyRandomMenuColor(link);
			} else {
				clearRandomMenuColor(link);
				applyActiveMenuColors(link);
			}
			return;
		}
		clearRandomMenuColor(link);
		// Lien de la page active : joue son animation une fois puis termine en
		// conservant la couleur propre de chaque lettre (position/rotation actives).
		runLetterAnimationOn(
			link,
			activeLink
				? { infinite: false, cycles: 1, keepActiveColors: true }
				: { infinite: true }
		);
	}

	function onMenuLeave(event) {
		const link = event.currentTarget;
		if (!(link instanceof HTMLElement) || hoveredMenuLink !== link) return;
		hoveredMenuLink = null;
		clearRandomMenuColor(link);
		const activeLink = isActiveNav(link.getAttribute('href'));
		if (activeLink) {
			const wasRunning = activeRuns.has(link);
			if (wasRunning) stopRun(link, { reset: true, animate: false });
			if (activeMenuSuppressed) setActiveMenuSuppressed(false);
			else if (wasRunning) applyActiveMenuColors(link);
		} else {
			stopRun(link, { reset: true, animate: true });
			if (activeMenuSuppressed) setActiveMenuSuppressed(false);
		}
	}

	// Position de scroll Rolly exposée en variable CSS : la barre compacte et le
	// header en superposition (enfants de la scène transformée par Rolly) restent
	// ainsi collés au haut du viewport pendant le défilement.
	function updateSceneScrollVar(state = null) {
		if (!browser) return;
		const root = document.querySelector('.cem-site');
		if (!root) return;
		const current = state ? Number(state.current || 0) : 0;
		root.style.setProperty('--cem-rolly-current', `${Number.isFinite(current) ? current : 0}px`);
	}

	// À chaque réapparition de la barre mobile, l'animation du logo est relancée.
	function triggerBarRevealLogoAnimation() {
		if (!browser || destroyed || !barLogoEl) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		if (mobileContinuousActive) {
			runLetterAnimationOn(barLogoEl, { infinite: true });
		} else {
			runLetterAnimationOn(barLogoEl, { infinite: false, cycles: 2 });
		}
	}

	function setMobileBarHidden(next) {
		const hidden = Boolean(next);
		if (mobileBarHidden === hidden) return;
		if (barEl) {
			if (hidden) {
				barEl.dataset.barDirection = 'hide';
			} else {
				// Positionne l'état de départ de la réapparition (slide/fade) sans
				// transition, puis libère la transition CSS vers l'état visible.
				barEl.style.transition = 'none';
				barEl.dataset.barDirection = 'show';
				void barEl.offsetWidth;
				barEl.style.transition = '';
			}
		}
		mobileBarHidden = hidden;
		if (!hidden) triggerBarRevealLogoAnimation();
	}

	// Barre mobile (logo + hamburger) : toujours en haut, elle se masque quand on
	// descend dans la page et réapparaît dès qu'on remonte (ou en haut de page).
	function updateMobileBarVisibility(state = null) {
		if (!browser) return;
		const y = state ? Number(state.current || 0) : lastBarScrollY;
		const delta = y - lastBarScrollY;
		lastBarScrollY = y;
		if (!isMobileViewport || isHome || mobileHeaderOpen) {
			if (mobileBarHidden) mobileBarHidden = false;
			return;
		}
		if (y <= 16) {
			setMobileBarHidden(false);
			return;
		}
		if (delta > 1.2) {
			setMobileBarHidden(true);
		} else if (delta < -1.2) {
			setMobileBarHidden(false);
		}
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

	function headerIntroItems(force = false) {
		if (!headerEl) return [];
		const all = Array.from(headerEl.querySelectorAll(HEADER_INTRO_SELECTOR));
		// Sur l'accueil mobile, les lettres du logo ont déjà volé jusqu'au header
		// pendant l'intro du site : on ne rejoue pas l'entrée du logo, seulement
		// le reste. Les pages de contenu mobiles gardent l'entrée normale.
		if (!force && siteIntro.mobilePlayed) {
			return all.filter((item) => !item.matches('.site-logo'));
		}
		return all;
	}

	function playHeaderIntro(force = false) {
		if (!browser || !headerEl) return;
		if (editor.active && !force) return;
		headerTween?.kill();
		headerTween = null;
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const schedule = computePageEntrySchedule(currentTheme || {});
		if (reduce || !schedule) {
			const items = headerIntroItems(force);
			gsap.killTweensOf(items);
			gsap.set(items, { clearProps: 'transform,opacity' });
			// Le logo mobile ayant atterri doit rester visible même sans mouvement.
			if (!force && siteIntro.mobilePlayed) {
				const logo = headerEl.querySelector('.site-logo');
				if (logo) gsap.set(logo, { clearProps: 'transform,opacity' });
			}
			return;
		}
		const items = headerIntroItems(force);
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

	// Joue l'entrée du header seul (ouverture du header en superposition sur
	// mobile, retour sur la page d'accueil) sans laisser la classe d'intro active.
	function playStandaloneHeaderIntro() {
		playHeaderIntro(true);
		const tween = headerTween;
		if (!tween) return;
		tween.eventCallback('onComplete', () => {
			if (!document.documentElement._cemIntroOwner) {
				document.documentElement.classList.remove('cem-intro-running');
			}
		});
	}

	async function openMobileHeader() {
		if (!headerEl) return;
		// Si une fermeture (fondu) est en cours, on l'interrompt proprement.
		if (headerTween) {
			headerTween.kill();
			headerTween = null;
			const itemsNow = headerEl.querySelectorAll(HEADER_INTRO_SELECTOR);
			gsap.set(itemsNow, { clearProps: 'transform,opacity' });
			gsap.set(headerEl, { clearProps: 'opacity' });
			headerEl.style.pointerEvents = '';
			document.documentElement.classList.remove('cem-intro-running');
		}
		if (mobileHeaderOpen) return;
		mobileHeaderOpen = true;
		await tick();
		playStandaloneHeaderIntro();
	}

	function closeMobileHeader() {
		if (!mobileHeaderOpen) return;
		if (!headerEl) {
			mobileHeaderOpen = false;
			return;
		}
		headerTween?.kill();
		headerTween = null;
		const items = headerEl.querySelectorAll(HEADER_INTRO_SELECTOR);
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce) {
			if (items.length) gsap.set(items, { clearProps: 'transform,opacity' });
			gsap.set(headerEl, { clearProps: 'opacity' });
			mobileHeaderOpen = false;
			return;
		}
		// Fermeture fluide : les éléments sortent, puis le fond du header en
		// superposition (blanc) s'efface en fondu pour révéler le contenu.
		headerEl.style.pointerEvents = 'none';
		const tl = gsap.timeline({
			onComplete: () => {
				gsap.set(items, { clearProps: 'transform,opacity' });
				gsap.set(headerEl, { clearProps: 'opacity' });
				headerEl.style.pointerEvents = '';
				mobileHeaderOpen = false;
				headerTween = null;
			}
		});
		if (items.length) {
			tl.to(
				items,
				{ y: -18, opacity: 0, duration: 0.24, stagger: 0.025, ease: 'power2.in' },
				0
			);
		}
		tl.to(headerEl, { opacity: 0, duration: 0.5, ease: 'power2.inOut' }, 0.1);
		headerTween = tl;
	}

	function toggleMobileHeader() {
		if (mobileHeaderOpen) closeMobileHeader();
		else openMobileHeader();
	}

	function onMobileMenuClick() {
		// Si la sortie de page a intercepté le clic (navigation), ce gestionnaire
		// n'est pas appelé ; sinon (même page ou ancre) on referme le header.
		if (mobileHeaderOpen && !isHome && isMobileViewport) closeMobileHeader();
	}

	onMount(() => {
		const unsub = onRollyChange((state) => {
			updateSceneScrollVar(state);
			updateHeaderOffset(state);
			updateMobileBarVisibility(state);
		});
		const onResize = () => {
			updateHeaderOffset(null);
			updateMobileBarVisibility(null);
		};
		window.addEventListener('resize', onResize);
		const onPreviewEntry = () => {
			if (editor.active && editor.settingsOpen) playHeaderIntro(true);
		};
		window.addEventListener('cem:preview-page-entry', onPreviewEntry);

		const mq = window.matchMedia(MOBILE_MEDIA);
		const updateMobileViewport = () => {
			isMobileViewport = mq.matches;
		};
		updateMobileViewport();
		if (mq.addEventListener) mq.addEventListener('change', updateMobileViewport);
		else mq.addListener?.(updateMobileViewport);

		// Au premier chargement, l'entrée du header attend que les images de la page
		// soient préchargées (promesse partagée avec PageView) pour démarrer en même
		// temps que l'animation du contenu.
		requestAnimationFrame(() => {
			const onReady = () => {
				if (destroyed) return;
				playHeaderIntro();
				tick().then(() => {
					if (!destroyed) primeActiveMenuColors();
				});
			};
			whenInitialPageImagesReady().then(onReady, onReady);
		});
		scheduleAuto();

		return () => {
			headerTween?.kill();
			headerTween = null;
			unsub?.();
			window.removeEventListener('resize', onResize);
			window.removeEventListener('cem:preview-page-entry', onPreviewEntry);
			if (mq.removeEventListener) mq.removeEventListener('change', updateMobileViewport);
			else mq.removeListener?.(updateMobileViewport);
			setRollyPaused(false, 'mobile-header');
			document.documentElement.classList.remove('cem-mobile-header-open');
		};
	});

	// Changement de page : referme le header en superposition ; en arrivant sur
	// la page d'accueil en mobile, le header (en flux) rejoue son entrée.
	$effect(() => {
		if (!browser) return;
		const pathname = pageState.url?.pathname || '/';
		if (lastHeaderPathname === null) {
			lastHeaderPathname = pathname;
			return;
		}
		if (pathname === lastHeaderPathname) return;
		lastHeaderPathname = pathname;
		const preservedMenuColors = snapshotAnimatedMenuColors(pathname);
		resetMenuActiveState();
		// Le lien de la nouvelle page est devenu actif : restaure les couleurs
		// par lettre qu'il avait avant la navigation, sinon les génère/joue son
		// animation pour que le menu actif soit toujours coloré après le chargement.
		tick().then(() => {
			if (destroyed) return;
			if (preservedMenuColors) restoreAnimatedMenuColors(preservedMenuColors);
			primeActiveMenuColors();
		});
		mobileHeaderOpen = false;
		setMobileBarHidden(false);
		lastBarScrollY = 0;
		updateSceneScrollVar(null);
		if (isHome && isMobileViewport) {
			tick().then(() => {
				if (isHome) playStandaloneHeaderIntro();
			});
		}
	});

	// Le lien « Mon panier » n'est rendu qu'une fois le panier local chargé :
	// on applique ses couleurs de menu actif dès qu'il apparaît sur /panier.
	$effect(() => {
		if (!browser) return;
		const count = cartItemsCount;
		if (!isActiveNav('/panier') || count <= 0) return;
		tick().then(() => {
			if (!destroyed) primeActiveMenuColors();
		});
	});

	// Header en superposition ouvert sur mobile : le scroll de la page sous-jacente
	// (Rolly) est mis en pause et la poignée de scroll est masquée.
	$effect(() => {
		if (!browser) return;
		const overlayOpen = Boolean(mobileHeaderOpen && !isHome && isMobileViewport);
		setRollyPaused(overlayOpen, 'mobile-header');
		document.documentElement.classList.toggle('cem-mobile-header-open', overlayOpen);
	});

	// La barre compacte reste toujours visible sur l'accueil, en desktop, ou
	// lorsque le header en superposition est ouvert.
	$effect(() => {
		if (!browser) return;
		if (!isMobileViewport || isHome || mobileHeaderOpen) mobileBarHidden = false;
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
			config.mobile_auto_enabled !== false,
			config.mobile_auto_mode || '',
			config.mobile_auto_interval,
			config.mobile_auto_interval_min,
			config.mobile_auto_interval_max,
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
			tick().then(() => {
				if (!destroyed) primeActiveMenuColors();
			});
		}
		lastEditorContext = contextKey;

		// Pendant l'intro du site (logo plein écran), aucune animation de logo
		// dans le header : elle démarre à la fin de l'intro.
		if (siteIntro.active) {
			clearAutoTimer();
			mobileContinuousActive = false;
			return;
		}
		// Sur mobile, le logo (et le petit logo de la barre) peut être animé en
		// continu, sans attendre le survol ni le lancement automatique.
		if (shouldRunMobileContinuous()) {
			startContinuousLogos();
		} else {
			if (mobileContinuousActive) stopContinuousLogos();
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
		}

		// Liens du menu : animation des lettres ou couleur aléatoire selon l'option.
		if (hoveredMenuLink) {
			if (hoveredMenuLink.isConnected) {
				const activeHover = isActiveNav(hoveredMenuLink.getAttribute('href'));
				if (linksAnimationEnabled(currentTheme)) {
					clearRandomMenuColor(hoveredMenuLink);
					runLetterAnimationOn(
						hoveredMenuLink,
						activeHover
							? { infinite: false, cycles: 1, keepActiveColors: true }
							: { infinite: true }
					);
				} else {
					stopRun(hoveredMenuLink, { reset: true, animate: false });
					if (!activeHover) applyRandomMenuColor(hoveredMenuLink);
					else {
						clearRandomMenuColor(hoveredMenuLink);
						applyActiveMenuColors(hoveredMenuLink);
					}
				}
			} else {
				hoveredMenuLink = null;
			}
		}
		scheduleAuto();
	});

	onDestroy(() => {
		destroyed = true;
		mobileContinuousActive = false;
		clearAutoTimer();
		if (browser) {
			setRollyPaused(false, 'mobile-header');
			document.documentElement.classList.remove('cem-mobile-header-open');
		}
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

<div
	bind:this={barEl}
	class="cem-mobile-bar"
	class:is-bar-hidden={mobileBarHidden}
	class:is-menu-open={mobileHeaderOpen}
	data-bar-direction="show"
	data-no-link-fx
>
	<a class="cem-mobile-bar-logo" href="/" aria-label={`${logoLines[0]} ${logoLines[1]} — Accueil`}>
		<span class="cem-logo-text cem-mobile-logo-text" bind:this={barLogoEl} aria-hidden="true">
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
	<div class="cem-mobile-bar-actions">
		{#if cartItemsCount > 0 && !editable}
			<a
				href="/panier"
				class="cem-cart-link cem-cart-link-bar"
				class:is-active-page={isActiveNav('/panier')}
				class:is-active-suppressed={activeMenuSuppressed && isActiveNav('/panier')}
				aria-current={isActiveNav('/panier') ? 'page' : undefined}
				style={isActiveNav('/panier') ? activeMenuStyle('/panier') : undefined}
				aria-label={`Mon panier : ${cartItemsCount} article${cartItemsCount > 1 ? 's' : ''}`}
				onpointerenter={onMenuEnter}
				onpointerleave={onMenuLeave}
			>
				<span class="cem-cart-link-icon cem-anim-letter"><Icon name="cart" size={22} stroke={1.7} /></span>
				<span class="cem-cart-badge">{cartItemsCount > 99 ? '99+' : cartItemsCount}</span>
			</a>
		{/if}
		<button
			type="button"
			class="cem-mobile-burger"
			class:is-open={mobileHeaderOpen}
			aria-label={mobileHeaderOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
			aria-expanded={mobileHeaderOpen}
			aria-controls="cem-site-header"
			onclick={toggleMobileHeader}
		>
			<span></span>
			<span></span>
			<span></span>
		</button>
	</div>
</div>

<header
	bind:this={headerEl}
	id="cem-site-header"
	class:is-mobile-open={mobileHeaderOpen}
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
		{#each navigation as { item, sourceIndex }, index (sourceIndex)}
			<li style={`--cem-menu-item-index:${index}`} class:is-disabled={Boolean(item.disabled)}>
				{#if editable}
					<a
						href={item.href}
						class:is-disabled={Boolean(item.disabled)}
						aria-disabled={item.disabled ? 'true' : undefined}
						onclick={(event) => {
							if (editor.active) event.preventDefault();
						}}
					>
						<EditableText
							as="span"
							value={item.label}
							placeholder="Lien"
							oninput={(v) => updateNavLabel(sourceIndex, v)}
						/>
					</a>
				{:else}
					<a
						href={item.href}
						aria-label={item.label}
						aria-disabled={item.disabled ? 'true' : undefined}
						tabindex={item.disabled ? -1 : undefined}
						aria-current={!item.disabled && isActiveNav(item.href) ? 'page' : undefined}
						class:is-active-page={!item.disabled && isActiveNav(item.href)}
						class:is-active-suppressed={activeMenuSuppressed && isActiveNav(item.href)}
						class:is-disabled={Boolean(item.disabled)}
						style={item.disabled ? undefined : activeMenuStyle(item.href)}
						onpointerenter={item.disabled ? undefined : onMenuEnter}
						onpointerleave={item.disabled ? undefined : onMenuLeave}
						onclick={(event) => {
							if (item.disabled) {
								event.preventDefault();
								return;
							}
							onMobileMenuClick(event);
						}}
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
{#if cartItemsCount > 0 && !editable}
	<a
		href="/panier"
		class="cem-cart-link cem-cart-link-corner"
		class:is-active-page={isActiveNav('/panier')}
		class:is-active-suppressed={activeMenuSuppressed && isActiveNav('/panier')}
		aria-current={isActiveNav('/panier') ? 'page' : undefined}
		style={isActiveNav('/panier') ? activeMenuStyle('/panier') : undefined}
		aria-label={`Mon panier : ${cartItemsCount} article${cartItemsCount > 1 ? 's' : ''}`}
		onpointerenter={onMenuEnter}
		onpointerleave={onMenuLeave}
	>
		<span class="cem-cart-link-icon cem-anim-letter"><Icon name="cart" size={22} stroke={1.7} /></span>
		<span class="cem-cart-link-label">
			{#each cartLabelTokens as token, tokenIndex (tokenIndex)}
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
		</span>
		<span class="cem-cart-badge">{cartItemsCount > 99 ? '99+' : cartItemsCount}</span>
	</a>
{/if}
