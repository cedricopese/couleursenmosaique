import { toast } from '$lib/ui/toast.svelte.js';
import { fontByName, normalizeFontId } from '$lib/edit/fonts.js';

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

const COLOR_VARS = {
	text_color: '--cem-text',
	background_color: '--cem-bg',
	heading_color: '--cem-heading-color',
	paragraph_color: '--cem-paragraph-color',
	link_color: '--cem-link-color',
	link_hover_color: '--cem-link-hover-color',
	link_underline: '--cem-link-underline',
	header_bg: '--cem-header-bg',
	header_text_color: '--cem-header-text-color',
	menu_color: '--cem-menu-color',
	menu_hover_color: '--cem-menu-hover-color',
	menu_hover_bg: '--cem-menu-hover-bg',
	menu_item_bg: '--cem-menu-item-bg',
	footer_bg: '--cem-footer-bg',
	footer_color: '--cem-footer-color',
	button_bg: '--cem-button-bg',
	button_color: '--cem-button-color',
	button_hover_bg: '--cem-button-hover-bg',
	button_hover_color: '--cem-button-hover-color',
	button_border_color: '--cem-button-border-color',
	button_hover_border_color: '--cem-button-hover-border-color',
	logo_hover_color: '--cem-logo-hover',
	input_bg: '--cem-input-bg',
	input_border_color: '--cem-input-border-color',
	input_text_color: '--cem-input-text-color',
	form_bg: '--cem-form-bg',
	scrollbar_color: '--cem-scrollbar-color'
};

const AUTO_PX_VARS = {
	site_padding_x: '--cem-site-padding-x',
	site_padding_x_mobile: '--cem-site-padding-x-mobile',
	site_padding_top: '--cem-site-padding-top',
	site_padding_bottom: '--cem-site-padding-bottom',
	main_gap: '--cem-main-gap',
	header_padding_x: '--cem-header-padding-x',
	header_padding_y: '--cem-header-padding-y',
	logo_font_size: '--cem-logo-font-size',
	menu_width: '--cem-menu-width',
	menu_gap: '--cem-menu-gap',
	menu_font_size: '--cem-menu-font-size',
	menu_item_padding_x: '--cem-menu-item-padding-x',
	menu_item_padding_y: '--cem-menu-item-padding-y',
	menu_item_radius: '--cem-menu-item-radius',
	body_font_size: '--cem-body-font-size',
	paragraph_font_size: '--cem-paragraph-font-size',
	h1_font_size: '--cem-h1-font-size',
	h2_font_size: '--cem-h2-font-size',
	h3_font_size: '--cem-h3-font-size',
	footer_font_size: '--cem-footer-font-size',
	button_font_size: '--cem-button-font-size',
	button_padding_x: '--cem-button-padding-x',
	button_padding_y: '--cem-button-padding-y',
	image_radius: '--cem-image-radius',
	scrollbar_width: '--cem-scrollbar-width',
	scrollbar_hover_width: '--cem-scrollbar-hover-width'
};

const ALL_THEME_VARS = [
	...Object.values(COLOR_VARS),
	...Object.values(AUTO_PX_VARS),
	'--cem-radius',
	'--cem-site-max-width',
	'--cem-header-col-width',
	'--cem-header-width',
	'--cem-body-line-height',
	'--cem-body-font-weight',
	'--cem-heading-weight',
	'--cem-heading-letter-spacing',
	'--cem-heading-transform',
	'--cem-paragraph-line-height',
	'--cem-paragraph-weight',
	'--cem-menu-font-weight',
	'--cem-menu-letter-spacing',
	'--cem-menu-align',
	'--cem-menu-text-align',
	'--cem-menu-align-mobile',
	'--cem-menu-text-align-mobile',
	'--cem-logo-weight',
	'--cem-objects-opacity',
	'--cem-objects-scale',
	'--cem-font-display',
	'--cem-font-body',
	'--cem-font-accent',
	'--cem-button-border-width',
	'--cem-button-transition',
	'--cem-button-transition-easing'
];

function fontFamilyName(value, fallback = 'Poppins') {
	const raw = String(value || '').trim();
	if (!raw) return fallback;
	try {
		const font = fontByName(normalizeFontId(raw));
		return font?.name || fallback;
	} catch {
		return fallback;
	}
}

function alignValue(value, fallback = 'flex-start') {
	if (value === 'center') return 'center';
	if (value === 'right') return 'flex-end';
	if (value === 'left') return 'flex-start';
	if (value === 'flex-end') return 'flex-end';
	if (value === 'flex-start') return 'flex-start';
	return fallback;
}

function textAlignValue(value, fallback = 'left') {
	if (value === 'center' || value === 'right' || value === 'left') return value;
	return fallback;
}

export function buildThemeVars(theme = {}) {
	const vars = {};
	const set = (name, value) => {
		if (value !== undefined && value !== null && value !== '') vars[name] = String(value);
	};

	for (const [key, cssVar] of Object.entries(COLOR_VARS)) {
		const value = String(theme[key] ?? '').trim();
		if (value) set(cssVar, value);
	}

	for (const [key, cssVar] of Object.entries(AUTO_PX_VARS)) {
		const value = Number(theme[key]);
		if (Number.isFinite(value) && value > 0) set(cssVar, `${value}px`);
	}

	const radius = String(theme.radius ?? '').trim();
	if (radius) set('--cem-radius', radius);

	// Largeur du contenu du site
	const siteWidthMode = theme.site_width_mode === 'fixed' ? 'fixed' : 'full';
	const siteFixedWidth = Math.max(320, Math.min(2400, Number(theme.site_fixed_width) || 800));
	set('--cem-site-max-width', siteWidthMode === 'fixed' ? `${siteFixedWidth}px` : '100%');

	// Largeur de l'en-tête / colonne de gauche
	if (theme.header_width_mode === 'fixed') {
		const headerWidth = Math.max(180, Math.min(900, Number(theme.header_fixed_width) || 360));
		set('--cem-header-col-width', `${headerWidth}px`);
		set('--cem-header-width', `${headerWidth}px`);
	}

	const lineHeight = Number(theme.body_line_height);
	if (Number.isFinite(lineHeight) && lineHeight > 0) set('--cem-body-line-height', lineHeight);
	const paragraphLineHeight = Number(theme.paragraph_line_height);
	if (Number.isFinite(paragraphLineHeight) && paragraphLineHeight > 0) {
		set('--cem-paragraph-line-height', paragraphLineHeight);
	}

	const bodyWeight = Number(theme.body_font_weight);
	if (Number.isFinite(bodyWeight) && bodyWeight > 0) set('--cem-body-font-weight', bodyWeight);
	const headingWeight = Number(theme.heading_weight);
	if (Number.isFinite(headingWeight) && headingWeight > 0) set('--cem-heading-weight', headingWeight);
	const paragraphWeight = Number(theme.paragraph_weight);
	if (Number.isFinite(paragraphWeight) && paragraphWeight > 0) set('--cem-paragraph-weight', paragraphWeight);
	const menuWeight = Number(theme.menu_font_weight);
	if (Number.isFinite(menuWeight) && menuWeight > 0) set('--cem-menu-font-weight', menuWeight);
	const logoWeight = Number(theme.logo_weight);
	if (Number.isFinite(logoWeight) && logoWeight > 0) set('--cem-logo-weight', logoWeight);

	const headingLetterSpacing = Number(theme.heading_letter_spacing);
	if (Number.isFinite(headingLetterSpacing) && headingLetterSpacing !== 0) {
		set('--cem-heading-letter-spacing', `${headingLetterSpacing}px`);
	}
	set('--cem-heading-transform', theme.heading_transform || 'none');

	const menuLetterSpacing = Number(theme.menu_letter_spacing);
	if (Number.isFinite(menuLetterSpacing) && menuLetterSpacing !== 0) {
		set('--cem-menu-letter-spacing', `${menuLetterSpacing}px`);
	}

	set('--cem-menu-align', alignValue(theme.menu_align, 'flex-start'));
	set('--cem-menu-text-align', textAlignValue(theme.menu_align, 'left'));
	set('--cem-menu-align-mobile', alignValue(theme.menu_align_mobile, 'center'));
	set('--cem-menu-text-align-mobile', textAlignValue(theme.menu_align_mobile, 'center'));

	const opacity = Number(theme.objects_opacity);
	if (Number.isFinite(opacity)) set('--cem-objects-opacity', Math.max(0, Math.min(1, opacity)));
	const scale = Number(theme.objects_scale);
	if (Number.isFinite(scale) && scale > 0) set('--cem-objects-scale', Math.max(0.1, Math.min(3, scale)));
	const scrollbarWidth = Number(theme.scrollbar_width);
	if (Number.isFinite(scrollbarWidth) && scrollbarWidth > 0) set('--cem-scrollbar-width', `${scrollbarWidth}px`);

	const displayFont = fontFamilyName(theme.font_display);
	const bodyFont = fontFamilyName(theme.font_body);
	const accentFont = fontFamilyName(theme.font_accent);
	set('--cem-font-display', `'${displayFont}', Poppins, sans-serif`);
	set('--cem-font-body', `'${bodyFont}', Poppins, sans-serif`);
	set('--cem-font-accent', `'${accentFont}', Poppins, sans-serif`);

	const buttonBorderWidth = Number(theme.button_border_width);
	if (Number.isFinite(buttonBorderWidth) && buttonBorderWidth > 0) {
		set('--cem-button-border-width', `${buttonBorderWidth}px`);
	}
	const buttonTransition = Number(theme.button_transition);
	if (Number.isFinite(buttonTransition) && buttonTransition >= 0) {
		set('--cem-button-transition', `${buttonTransition}ms`);
	}
	set('--cem-button-transition-easing', theme.button_transition_easing || 'ease');

	return vars;
}

export function applyThemeVars(theme, root = null) {
	if (typeof document === 'undefined' && !root) return;
	const target = root || document.documentElement;
	if (!theme) return;
	const next = buildThemeVars(theme);
	for (const cssVar of ALL_THEME_VARS) {
		if (next[cssVar] !== undefined) target.style.setProperty(cssVar, next[cssVar]);
		else target.style.removeProperty(cssVar);
	}
}

export function themeStyleText(theme) {
	const vars = buildThemeVars(theme || {});
	const lines = Object.entries(vars).map(([name, value]) => `${name}:${value};`);
	// Spécificité supérieure à :root pour primer sur les valeurs par défaut de app.css.
	return `html:root{${lines.join('')}}`;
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
		ensureThemeFonts(editor.site.theme).catch(() => {});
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

function injectFontStylesheet(url) {
	if (typeof document === 'undefined' || !url) return;
	if (document.querySelector(`link[data-cem-font="${url}"]`)) return;
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = url;
	link.dataset.cemFont = url;
	document.head.appendChild(link);
}

export async function ensureThemeFonts(theme, roleFilter = null) {
	if (typeof document === 'undefined' || !theme) return { ok: false };
	const ids = roleFilter
		? [theme[roleFilter]].filter(Boolean)
		: [theme.font_display, theme.font_body, theme.font_accent].filter(Boolean);
	const unique = [...new Set(ids)];
	if (!unique.length) return { ok: true, fonts: [] };
	const res = await fetch('/api/edit/fonts', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ fonts: unique })
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) throw new Error(data?.message || 'Téléchargement de la typo impossible.');
	for (const url of data.cssUrls || []) injectFontStylesheet(url);
	return data;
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
