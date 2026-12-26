import { env } from '$env/dynamic/private';

const BASE = (env.PB_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
const EMAIL = env.PB_ADMIN_EMAIL || '';
const PASSWORD = env.PB_ADMIN_PASSWORD_PB || env.PB_ADMIN_PASSWORD || '';

export class PbError extends Error {
	constructor(message, status = 500, data = null) {
		super(message);
		this.name = 'PbError';
		this.status = status;
		this.data = data;
	}
}

function state() {
	if (!globalThis.__cem_pb_state__) {
		globalThis.__cem_pb_state__ = { token: null, expires: 0, pending: null };
	}
	return globalThis.__cem_pb_state__;
}

function tokenExpiry(token) {
	try {
		const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
		return Number(payload.exp || 0) * 1000;
	} catch {
		return Date.now() + 30 * 60 * 1000;
	}
}

export async function adminToken(force = false) {
	const s = state();
	if (!force && s.token && s.expires > Date.now() + 20_000) return s.token;
	if (!s.pending) {
		s.pending = (async () => {
			const proxyKey = env.PB_PROXY_KEY ? String(env.PB_PROXY_KEY).trim() : '';
			const res = await fetch(`${BASE}/api/collections/_superusers/auth-with-password`, {
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					...(proxyKey ? { 'x-cem-pb-key': proxyKey } : {})
				},
				body: JSON.stringify({ identity: EMAIL, password: PASSWORD })
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok || !data.token) {
				throw new PbError(
					'Connexion administrateur PocketBase impossible. Vérifiez PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD.',
					503,
					data
				);
			}
			s.token = data.token;
			s.expires = tokenExpiry(data.token);
			return s.token;
		})().finally(() => {
			s.pending = null;
		});
	}
	return s.pending;
}

/**
 * Vérifie les identifiants d'un superutilisateur PocketBase (compte
 * administrateur secondaire). Retourne le compte ou null si les identifiants
 * sont refusés. Le mot de passe n'est jamais conservé ni journalisé.
 */
export async function authenticateSuperuser(identity, password) {
	const email = String(identity || '').trim().toLowerCase();
	const secret = String(password || '');
	if (!email || !secret) return null;
	const proxyKey = env.PB_PROXY_KEY ? String(env.PB_PROXY_KEY).trim() : '';
	let res;
	try {
		res = await fetch(`${BASE}/api/collections/_superusers/auth-with-password`, {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				...(proxyKey ? { 'x-cem-pb-key': proxyKey } : {})
			},
			body: JSON.stringify({ identity: email, password: secret })
		});
	} catch (error) {
		throw new PbError('Service de connexion momentanément indisponible.', 503);
	}
	if (res.status === 400 || res.status === 401 || res.status === 403) return null;
	const data = await res.json().catch(() => null);
	if (!res.ok) {
		throw new PbError('Service de connexion momentanément indisponible.', 503, data);
	}
	const record = data?.record;
	if (!record?.id || !record?.email) return null;
	return {
		id: String(record.id),
		email: String(record.email).trim().toLowerCase(),
		name: typeof record.name === 'string' ? record.name : ''
	};
}

export async function pbRequest(path, options = {}) {
	const {
		method = 'GET',
		body,
		query,
		headers = {},
		auth = true,
		raw = false,
		formData = null,
		retry = true
	} = options;

	const url = new URL(`${BASE}${path.startsWith('/') ? path : `/${path}`}`);
	if (query) {
		for (const [key, value] of Object.entries(query)) {
			if (value === undefined || value === null || value === '') continue;
			url.searchParams.set(key, String(value));
		}
	}

	const finalHeaders = { ...headers };
	const proxyKey = env.PB_PROXY_KEY ? String(env.PB_PROXY_KEY).trim() : '';
	if (proxyKey) finalHeaders['x-cem-pb-key'] = proxyKey;
	if (auth) finalHeaders.authorization = await adminToken();
	if (body !== undefined && !formData) finalHeaders['content-type'] = 'application/json';

	const res = await fetch(url, {
		method,
		headers: finalHeaders,
		body: formData || (body !== undefined ? JSON.stringify(body) : undefined)
	});

	if (res.status === 401 && auth && retry) {
		await adminToken(true);
		return pbRequest(path, { ...options, retry: false });
	}

	if (raw) return res;
	if (res.status === 204) return null;

	const data = await res.json().catch(() => null);
	if (!res.ok) {
		const message =
			data?.message ||
			(data?.data && Object.values(data.data)[0]?.message) ||
			`Erreur PocketBase (${res.status})`;
		throw new PbError(message, res.status, data);
	}
	return data;
}

export async function pbList(collection, query = {}) {
	return pbRequest(`/api/collections/${collection}/records`, { query });
}

export async function pbGetOne(collection, id, query = {}) {
	return pbRequest(`/api/collections/${collection}/records/${id}`, { query });
}

export async function pbCreate(collection, data, query = {}) {
	return pbRequest(`/api/collections/${collection}/records`, {
		method: 'POST',
		body: data,
		query
	});
}

export async function pbUpdate(collection, id, data, query = {}) {
	return pbRequest(`/api/collections/${collection}/records/${id}`, {
		method: 'PATCH',
		body: data,
		query
	});
}

export async function pbDelete(collection, id) {
	return pbRequest(`/api/collections/${collection}/records/${id}`, { method: 'DELETE' });
}

export async function pbHealth() {
	try {
		const res = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(2500) });
		return res.ok;
	} catch {
		return false;
	}
}

export { PbError as Error, BASE as PB_BASE };
