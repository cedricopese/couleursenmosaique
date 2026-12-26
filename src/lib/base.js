import { base } from '$app/paths';

export const BASE_PATH = String(base || '').replace(/\/+$/, '');

/** Prefixe un chemin interne avec la base de l'application (ex. /cem). */
export function withBase(path = '/') {
	const raw = String(path || '/');
	if (!BASE_PATH) return raw;
	if (raw === BASE_PATH || raw.startsWith(`${BASE_PATH}/`)) return raw;
	if (!raw.startsWith('/')) return raw;
	return `${BASE_PATH}${raw === '/' ? '/' : raw}`;
}
