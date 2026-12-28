import { pbCreate, pbList, pbUpdate } from './pb.js';
import { normalizeRolePermissions } from '$lib/role-permissions.js';

const KEY = 'role_permissions';
const CACHE_TTL_MS = 5000;
let cache = null;
let cachedAt = 0;

export async function getRolePermissions() {
	if (cache && Date.now() - cachedAt < CACHE_TTL_MS) return cache;
	try {
		const rows = await pbList('site_data', {
			perPage: 1,
			filter: `key = "${KEY}"`
		});
		const row = rows?.items?.[0] || null;
		cache = normalizeRolePermissions(row?.published);
	} catch (error) {
		console.warn('[rôles] permissions API indisponibles, valeurs par défaut utilisées :', error?.message || error);
		cache = normalizeRolePermissions(null);
	}
	cachedAt = Date.now();
	return cache;
}

export async function saveRolePermissions(input) {
	const normalized = normalizeRolePermissions(input);
	const rows = await pbList('site_data', {
		perPage: 1,
		filter: `key = "${KEY}"`
	});
	const row = rows?.items?.[0] || null;
	if (row) {
		await pbUpdate('site_data', row.id, { key: KEY, published: normalized });
	} else {
		await pbCreate('site_data', { key: KEY, published: normalized });
	}
	cache = normalized;
	cachedAt = Date.now();
	return normalized;
}

export function invalidateRolePermissionsCache() {
	cache = null;
	cachedAt = 0;
}
