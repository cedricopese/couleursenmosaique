import { json } from '@sveltejs/kit';
import {
	clientIp,
	hitRateLimit,
	rateLimit,
	resetRateLimit,
	setSession,
	verifyAdminCredentials
} from '$server/auth.js';

export async function POST({ request, cookies, getClientAddress }) {
	const body = await request.json().catch(() => null);
	if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });

	const identity = String(body.email || body.identity || '').trim();
	const password = String(body.password || '');
	if (!identity || !password) {
		return json({ message: 'E-mail et mot de passe requis.' }, { status: 400 });
	}

	const ip = clientIp(request, getClientAddress);
	const key = `login:${ip}`;
	const limit = rateLimit(key, 8, 10 * 60 * 1000);
	if (!limit.allowed) {
		return json(
			{ message: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfter / 60)} minute(s).` },
			{ status: 429 }
		);
	}

	if (!verifyAdminCredentials(identity, password)) {
		hitRateLimit(key);
		return json({ message: 'Identifiants incorrects.' }, { status: 401 });
	}

	resetRateLimit(key);
	const displayName = String(body.name || 'Administrateur');
	setSession(
		cookies,
		{ id: 'admin', email: identity.toLowerCase(), name: displayName },
		{ secure: process.env.NODE_ENV === 'production' }
	);

	let next = String(body.next || '/admin');
	if (!next.startsWith('/') || next.startsWith('//')) next = '/admin';
	return json({ ok: true, next });
}
