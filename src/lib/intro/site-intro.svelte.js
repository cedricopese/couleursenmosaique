import { browser } from '$app/environment';
import { setRollyPaused } from '$lib/scroll/rolly-store.js';

const SEEN_KEY = 'cem_site_intro_seen_v1';
const MOBILE_MEDIA = '(max-width: 1023px), (max-height: 767px)';

/**
 * Introduction de première arrivée sur le site.
 * - Première visite (aucune entrée dans localStorage) : jouée sur n'importe
 *   quelle page publique, en desktop comme en mobile.
 * - Toute arrivée directe sur la page d'accueil (chargement complet de `/`) :
 *   jouée à nouveau, même pour un visiteur déjà venu.
 * - Les navigations internes (retour sur `/` depuis une autre page) ne
 *   remontent pas le layout : l'intro n'est donc jamais rejouée dans ce cas.
 */
export const siteIntro = $state({
	active: false,
	mobile: false,
	mobilePlayed: false,
	home: false,
	resolved: false,
	finished: false,
	preview: false,
	livePreview: false,
	previewLoop: true,
	previewPlaying: false,
	previewDuration: 0,
	previewTime: 0,
	version: 0
});

let initialized = false;
let resolveIntro = null;
let introPromise = Promise.resolve();
let previewController = null;

export function registerSiteIntroPreview(controller) {
	previewController = controller;
	return () => {
		if (previewController === controller) previewController = null;
	};
}

function normalizePath(pathname) {
	const value = String(pathname || '/').trim() || '/';
	if (value.length > 1 && value.endsWith('/')) return value.replace(/\/+$/, '') || '/';
	return value;
}

function readSeen() {
	try {
		return Boolean(window.localStorage.getItem(SEEN_KEY));
	} catch {
		return true;
	}
}

function writeSeen() {
	try {
		window.localStorage.setItem(SEEN_KEY, '1');
	} catch {
		// stockage indisponible : l'intro sera simplement rejouée
	}
}

function startIntroSession(mobile, home, preview = false) {
	siteIntro.mobile = mobile;
	siteIntro.mobilePlayed = false;
	siteIntro.home = home;
	siteIntro.active = true;
	siteIntro.resolved = false;
	siteIntro.finished = false;
	siteIntro.preview = preview;
	siteIntro.version += 1;
	document.documentElement.classList.add('cem-site-intro-active');
	setRollyPaused(true, 'site-intro');
	introPromise = new Promise((resolve) => {
		resolveIntro = resolve;
	});
}

export function initSiteIntro(pathname, theme = null) {
	if (!browser || initialized) return;
	initialized = true;
	const current = normalizePath(pathname || window.location.pathname);
	if (current === '/paiement' || current.startsWith('/paiement/')) return;
	const bootRaw = window.__cemBootPath;
	// Si l'entrée initiale de l'application n'était pas cette page (ex. navigation
	// interne depuis /admin vers le site), ce n'est pas une arrivée directe.
	if (bootRaw && normalizePath(bootRaw) !== current) return;

	const isHome = current === '/';
	const seen = readSeen();
	const shouldPlay = !seen || isHome;
	if (!shouldPlay) return;
	if (theme?.intro_animation?.enabled === false) return;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	writeSeen();

	startIntroSession(window.matchMedia(MOBILE_MEDIA).matches, isHome, false);
}

/** Rejoue l'intro depuis le panneau de réglages (aperçu immédiat). */
export function previewSiteIntro() {
	if (!browser) return;
	const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (reduce) return;
	if (siteIntro.livePreview) stopIntroLivePreview();
	const isHome = normalizePath(window.location.pathname) === '/';
	startIntroSession(window.matchMedia(MOBILE_MEDIA).matches, isHome, true);
}

/** Affiche l'intro en aperçu live (boucle + curseur de temps) par-dessus la page. */
export function startIntroLivePreview() {
	if (!browser) return;
	const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (reduce) return;
	const isHome = normalizePath(window.location.pathname) === '/';
	startIntroSession(window.matchMedia(MOBILE_MEDIA).matches, isHome, true);
	siteIntro.livePreview = true;
	siteIntro.previewPlaying = true;
	siteIntro.previewTime = 0;
	siteIntro.previewDuration = 0;
}

export function stopIntroLivePreview() {
	if (!browser) return;
	if (!siteIntro.livePreview && !siteIntro.active) return;
	siteIntro.livePreview = false;
	siteIntro.previewPlaying = false;
	siteIntro.previewTime = 0;
	siteIntro.previewDuration = 0;
	previewController?.stop?.();
	if (siteIntro.active) {
		resolveSiteIntro();
		completeSiteIntro();
	}
}

export function toggleIntroLivePreview() {
	if (siteIntro.livePreview) stopIntroLivePreview();
	else startIntroLivePreview();
}

export function playIntroPreview() {
	if (!browser || !siteIntro.livePreview) return;
	previewController?.play?.();
}

export function pauseIntroPreview() {
	if (!browser) return;
	previewController?.pause?.();
}

export function toggleIntroPreviewPlayback() {
	if (!siteIntro.livePreview) return;
	if (siteIntro.previewPlaying) pauseIntroPreview();
	else playIntroPreview();
}

export function seekIntroPreview(ms) {
	if (!browser || !siteIntro.livePreview) return;
	previewController?.seek?.(Number(ms) || 0);
}

export function setIntroPreviewLoop(loop) {
	siteIntro.previewLoop = Boolean(loop);
}

/** Promesse résolue quand l'animation d'intro est terminée (ou immédiatement si aucune intro). */
export function whenSiteIntroDone() {
	return introPromise;
}

/**
 * Fin de l'animation d'intro : libère l'animation d'entrée de page (header,
 * contenu, objets de fond) et réactive Rolly. Sur mobile, l'overlay reste
 * affiché le temps de son fondu de sortie au-dessus du logo déjà en place.
 */
export function resolveSiteIntro() {
	if (!browser || siteIntro.resolved) return;
	siteIntro.resolved = true;
	document.documentElement.classList.remove('cem-site-intro-active');
	setRollyPaused(false, 'site-intro');
	const resolve = resolveIntro;
	resolveIntro = null;
	resolve?.();
}

/** Retire définitivement l'overlay d'intro. */
export function completeSiteIntro() {
	siteIntro.active = false;
	siteIntro.finished = true;
}

export function abortSiteIntro() {
	resolveSiteIntro();
	completeSiteIntro();
	if (!siteIntro.livePreview) {
		siteIntro.previewPlaying = false;
	}
}
