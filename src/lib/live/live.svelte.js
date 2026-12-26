import { browser } from '$app/environment';
import { invalidateAll } from '$app/navigation';

/**
 * État temps réel côté navigateur.
 * Alimenté par le flux SSE `/api/live` (lui-même branché sur PocketBase Realtime) :
 * chaque visiteur reçoit les modifications du site sans recharger la page.
 */
export const live = $state({
	connected: false,
	site: null,
	pages: {},
	pagesVersion: 0,
	themesVersion: 0,
	mediaVersion: 0,
	appointmentsVersion: 0,
	messagesVersion: 0,
	lastEventAt: 0,
	resyncCount: 0
});

let source = null;
let started = false;
let everConnected = false;

function injectFontStylesheets(urls) {
	if (typeof document === 'undefined') return;
	for (const url of urls || []) {
		if (!url || document.querySelector(`link[data-cem-font="${url}"]`)) continue;
		const link = document.createElement('link');
		link.rel = 'stylesheet';
		link.href = url;
		link.dataset.cemFont = url;
		document.head.appendChild(link);
	}
}

function handleLiveEvent(event) {
	if (!event || typeof event !== 'object') return;
	live.lastEventAt = Date.now();

	if (event.type === 'site') {
		const base = live.site && typeof live.site === 'object' ? live.site : {};
		live.site = {
			...base,
			[event.key]: event.value === undefined ? null : structuredClone(event.value)
		};
		return;
	}

	if (event.type === 'site-fonts') {
		injectFontStylesheets(event.cssUrls);
		return;
	}

	if (event.type === 'page') {
		if (!event.slug) return;
		const doc = structuredClone(event.doc || {});
		live.pages = {
			...live.pages,
			[event.slug]: {
				title: event.title || doc.title || event.slug,
				doc,
				at: Date.now()
			}
		};
		live.pagesVersion += 1;
		return;
	}

	if (event.type === 'page-delete') {
		if (!event.slug) return;
		const next = { ...live.pages };
		delete next[event.slug];
		live.pages = next;
		live.pagesVersion += 1;
		return;
	}

	if (event.type === 'themes') {
		live.themesVersion += 1;
		return;
	}

	if (event.type === 'media') {
		live.mediaVersion += 1;
		return;
	}

	if (event.type === 'appointments') {
		live.appointmentsVersion += 1;
		return;
	}

	if (event.type === 'messages') {
		live.messagesVersion += 1;
		return;
	}

	if (event.type === 'resync') {
		live.resyncCount += 1;
		invalidateAll().catch(() => {});
	}
}

function connect() {
	if (source) {
		try {
			source.close();
		} catch {
			// ignore
		}
		source = null;
	}
	source = new EventSource('/api/live');
	const markConnected = () => {
		const wasConnected = live.connected;
		live.connected = true;
		if (everConnected && !wasConnected) {
			live.resyncCount += 1;
			// Rattrapage après une coupure du flux : recharge les données serveur.
			invalidateAll().catch(() => {});
		}
		everConnected = true;
	};
	source.addEventListener('ready', markConnected);
	source.onopen = () => {
		live.connected = true;
	};
	source.onerror = () => {
		live.connected = false;
	};
	source.addEventListener('live', (event) => {
		try {
			handleLiveEvent(JSON.parse(event.data));
		} catch (error) {
			console.warn('[live]', error?.message || error);
		}
	});
}

/** Démarre la connexion temps réel (une seule par onglet). */
export function startLive() {
	if (!browser || started) return;
	started = true;
	connect();
}

/** Synchronise l'état live avec les données SSR/chargées par SvelteKit. */
export function syncLiveSite(site) {
	if (!site) return;
	live.site = structuredClone(site);
}
