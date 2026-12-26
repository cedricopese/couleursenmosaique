import { json } from '@sveltejs/kit';
import {
	clientIp,
	createMfaChallenge,
	hitRateLimit,
	rateLimit,
	resetRateLimit,
	setSession,
	verifyAdminAccount
} from '$server/auth.js';
import { getMfaConfig } from '$server/mfa.js';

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

	let account;
	try {
		account = await verifyAdminAccount(identity, password);
	} catch (error) {
		console.warn('[auth] vérification du compte impossible :', error?.message || error);
		return json(
			{ message: 'Service de connexion momentanément indisponible. Réessayez dans un instant.' },
			{ status: 503 }
		);
	}
	if (!account) {
		hitRateLimit(key);
		return json({ message: 'Identifiants incorrects.' }, { status: 401 });
	}

	resetRateLimit(key);
	let next = String(body.next || '/admin');
	if (!next.startsWith('/') || next.startsWith('//')) next = '/admin';

	const mfa = await getMfaConfig(account.email);
	if (mfa.enabled) {
		const challenge = createMfaChallenge(account, next, 'login');
		return json({ ok: true, mfaRequired: true, challenge, next });
	}

	// La MFA est facultative par compte : un administrateur qui ne l'a pas
	// activée se connecte directement, puis peut l'activer dans l'onglet Sécurité.
	setSession(cookies, account, { secure: process.env.NODE_ENV === 'production' });

	return json({ ok: true, next });
}
