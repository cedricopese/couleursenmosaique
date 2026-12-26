import { json } from '@sveltejs/kit';
import {
	clientIp,
	hitRateLimit,
	markMfaChallengeUsed,
	rateLimit,
	resetRateLimit,
	setSession,
	verifyMfaChallenge
} from '$server/auth.js';
import { consumeMfaCode, getMfaConfig, saveMfaConfig } from '$server/mfa.js';

export async function POST({ request, cookies, getClientAddress }) {
	const body = await request.json().catch(() => null);
	if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });

	const challengeToken = String(body.challenge || '');
	const code = String(body.code || '').trim();
	if (!challengeToken || !code) {
		return json({ message: 'Code de vérification requis.' }, { status: 400 });
	}

	const ip = clientIp(request, getClientAddress);
	const key = `mfa:${ip}`;
	const limit = rateLimit(key, 8, 10 * 60 * 1000);
	if (!limit.allowed) {
		return json(
			{ message: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfter / 60)} minute(s).` },
			{ status: 429 }
		);
	}

	const challenge = verifyMfaChallenge(challengeToken);
	if (!challenge) {
		return json(
			{ message: 'Session de vérification expirée. Merci de vous reconnecter.' },
			{ status: 401 }
		);
	}

	const config = await getMfaConfig(challenge.email);

	if (!config.enabled) {
		return json(
			{ message: "La double authentification n'est plus active. Merci de vous reconnecter." },
			{ status: 409 }
		);
	}

	const result = consumeMfaCode(config, code);
	if (!result.ok) {
		hitRateLimit(key);
		return json({ message: 'Code de vérification invalide.' }, { status: 401 });
	}

	resetRateLimit(key);
	if (result.usedRecovery) {
		await saveMfaConfig(challenge.email, {
			...config,
			recovery_codes: result.remainingRecoveryHashes || []
		});
	}
	markMfaChallengeUsed(challenge.jti);
	setSession(
		cookies,
		{
			id: challenge.uid,
			email: challenge.email,
			name: challenge.name
		},
		{ secure: process.env.NODE_ENV === 'production' }
	);
	return json({ ok: true, next: challenge.next });
}
