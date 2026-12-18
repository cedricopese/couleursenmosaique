import { toast } from '$lib/ui/toast.svelte.js';

export const editor = $state({
	active: false,
	loading: false,
	saving: false,
	publishing: false,
	dirty: false,
	slug: '',
	page: null,
	site: null,
	mediaOpen: false,
	settingsOpen: false,
	media: [],
	mediaLoading: false,
	status: ''
});

let mediaCallback = null;

const THEME_VAR_MAP = {
	text_color: '--cem-text',
	background_color: '--cem-bg',
	button_bg: '--cem-button-bg',
	button_color: '--cem-button-color',
	button_hover_bg: '--cem-button-hover-bg',
	logo_hover_color: '--cem-logo-hover',
	link_underline: '--cem-link-underline',
	radius: '--cem-radius'
};

export function applyThemeVars(theme, root = null) {
	if (typeof document === 'undefined' && !root) return;
	const target = root || document.documentElement;
	if (!theme) return;
	for (const [key, cssVar] of Object.entries(THEME_VAR_MAP)) {
		if (theme[key] !== undefined && theme[key] !== null && theme[key] !== '') {
			target.style.setProperty(cssVar, String(theme[key]));
		}
	}
}

function themeVarsText(theme) {
	if (!theme) return '';
	const lines = [];
	for (const [key, cssVar] of Object.entries(THEME_VAR_MAP)) {
		if (theme[key] !== undefined && theme[key] !== null && theme[key] !== '') {
			lines.push(`${cssVar}:${theme[key]};`);
		}
	}
	return `:root{${lines.join('')}}`;
}

export function themeStyleText(theme) {
	return themeVarsText(theme);
}

function mergeSite(published, drafts) {
	const out = structuredClone(published || {});
	for (const [key, value] of Object.entries(drafts || {})) {
		if (value === null || value === undefined) continue;
		if (Array.isArray(value)) {
			out[key] = structuredClone(value);
		} else if (typeof value === 'object') {
			out[key] = { ...(out[key] && typeof out[key] === 'object' ? out[key] : {}), ...structuredClone(value) };
		} else {
			out[key] = value;
		}
	}
	return out;
}

export async function startEditing(slug, publishedSite) {
	editor.loading = true;
	try {
		const res = await fetch(`/api/edit/state?slug=${encodeURIComponent(slug)}`);
		if (!res.ok) throw new Error('Impossible de charger les brouillons.');
		const state = await res.json();
		const record = state.page;
		const doc = record?.draft || record?.published || null;
		if (!doc) throw new Error('Page introuvable pour l’édition.');
		editor.slug = slug;
		editor.page = {
			slug,
			title: record.title || doc.title || slug,
			doc: structuredClone(doc)
		};
		editor.site = mergeSite(publishedSite, state.site);
		editor.dirty = false;
		editor.status = record?.draft ? 'Brouillon chargé' : 'Aucun brouillon';
		editor.active = true;
		applyThemeVars(editor.site.theme);
	} catch (error) {
		toast(error.message || 'Erreur lors du chargement de l’éditeur.', 'error');
	} finally {
		editor.loading = false;
	}
}

export function stopEditing() {
	editor.active = false;
	editor.settingsOpen = false;
	editor.mediaOpen = false;
	editor.dirty = false;
	editor.page = null;
	editor.site = null;
	if (typeof document !== 'undefined') {
		const styleEl = document.getElementById('cem-theme-vars');
		if (styleEl) {
			// Re-apply the published theme by reloading the server stylesheet state.
			document.documentElement.removeAttribute('style');
		}
	}
}

export function touch(status = 'Modifications non enregistrées') {
	editor.dirty = true;
	editor.status = status;
}

export async function saveDraft() {
	if (!editor.page) return false;
	editor.saving = true;
	editor.status = 'Enregistrement…';
	try {
		const res = await fetch('/api/edit/draft', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				slug: editor.slug,
				doc: editor.page.doc,
				site: editor.site,
				title: editor.page.doc.title
			})
		});
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message || 'Enregistrement impossible.');
		editor.dirty = false;
		editor.status = 'Brouillon enregistré';
		toast('Brouillon enregistré.', 'success');
		return true;
	} catch (error) {
		editor.status = 'Erreur';
		toast(error.message, 'error');
		return false;
	} finally {
		editor.saving = false;
	}
}

export async function publishAll() {
	if (!editor.page) return false;
	editor.publishing = true;
	editor.status = 'Publication…';
	try {
		const res = await fetch('/api/edit/publish', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				slug: editor.slug,
				doc: editor.page.doc,
				site: editor.site,
				title: editor.page.doc.title
			})
		});
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message || 'Publication impossible.');
		editor.dirty = false;
		editor.status = 'Publié';
		toast('Modifications publiées.', 'success');
		return true;
	} catch (error) {
		editor.status = 'Erreur';
		toast(error.message, 'error');
		return false;
	} finally {
		editor.publishing = false;
	}
}

export async function loadMedia() {
	editor.mediaLoading = true;
	try {
		const res = await fetch('/api/edit/media');
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message || 'Médiathèque indisponible.');
		editor.media = data.items || [];
	} catch (error) {
		toast(error.message, 'error');
	} finally {
		editor.mediaLoading = false;
	}
}

export function openMedia(callback) {
	mediaCallback = callback;
	editor.mediaOpen = true;
	loadMedia();
}

export function chooseMedia(item) {
	if (mediaCallback) mediaCallback(item);
	editor.mediaOpen = false;
	mediaCallback = null;
}

export function closeMedia() {
	editor.mediaOpen = false;
	mediaCallback = null;
}

export async function uploadMedia(file, alt = '') {
	const data = new FormData();
	data.append('file', file);
	data.append('alt', alt || file.name);
	const res = await fetch('/api/edit/media', { method: 'POST', body: data });
	const payload = await res.json().catch(() => null);
	if (!res.ok) throw new Error(payload?.message || 'Téléversement impossible.');
	editor.media = [payload.record, ...editor.media];
	return payload.record;
}
