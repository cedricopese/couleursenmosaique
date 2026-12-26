import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { getSiteSettings } from './content.js';
import { getSessionUser } from './auth.js';

function normalizePath(value) {
	let path = String(value || '/').split('#')[0].split('?')[0];
	try {
		path = decodeURIComponent(path);
	} catch {
		// chemin déjà décodé ou mal formé : on le garde tel quel
	}
	const trimmed = path.replace(/\/+$/, '');
	return trimmed || '/';
}

function internalNavPath(href) {
	const raw = String(href || '').trim();
	if (!raw || raw.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(raw)) return '';
	const path = raw.split('#')[0].split('?')[0];
	if (!path.startsWith('/')) return '';
	return normalizePath(path);
}

export function isDisabledNavRoute(navigation, pathname) {
	const current = normalizePath(pathname);
	const disabledPaths = (Array.isArray(navigation) ? navigation : [])
		.filter((item) => item && item.disabled)
		.map((item) => internalNavPath(item.href))
		.filter(Boolean);
	return disabledPaths.some((disabled) => {
		if (disabled === '/') return current === '/';
		return current === disabled || current.startsWith(`${disabled}/`);
	});
}

function appPath(pathname) {
	let path = String(pathname || '/');
	const basePath = String(env.BASE_PATH || env.PUBLIC_BASE_PATH || '')
		.trim()
		.replace(/\/+$/, '');
	if (basePath && (path === basePath || path.startsWith(`${basePath}/`))) {
		path = path.slice(basePath.length) || '/';
	}
	return path;
}

/**
 * Bloque l'accès public à la route d'un lien de menu grisé (disabled).
 * Les administrateurs connectés conservent l'accès pour prévisualiser/éditer.
 * À appeler dans les load des pages du site afin que la page 404 soit rendue
 * dans le layout du site (en-tête, pied de page, thème).
 */
export async function assertNavRouteAllowed({ url, cookies }) {
	if (getSessionUser(cookies)) return;
	const site = await getSiteSettings();
	if (isDisabledNavRoute(site?.navigation, appPath(url?.pathname))) {
		throw error(404, 'Page introuvable');
	}
}
