import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	buildOtpAuthUri,
	consumeMfaCode,
	generateRecoveryCodes,
	generateTotpSecret,
	getMfaConfig,
	getMfaStatus,
	isMfaDisabled,
	saveMfaConfig,
	verifyTotp
} from '$server/mfa.js';

export async function GET({ locals }) {
	try {
		const email = String(locals?.user?.email || '').trim().toLowerCase();
		if (!email) return json({ message: 'Authentification requise.' }, { status: 401 });
		return json({ ok: true, ...(await getMfaStatus(email)) });
	} catch (error) {
		return apiError(error);
	}
}

export async function POST({ request, locals }) {
	try {
		const email = String(locals?.user?.email || '').trim().toLowerCase();
		if (!email) return json({ message: 'Authentification requise.' }, { status: 401 });
		if (isMfaDisabled(email)) {
			return json(
				{ message: 'La double authentification est désactivée pour ce compte.' },
				{ status: 403 }
			);
		}
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const action = String(body.action || '').trim();
		const config = await getMfaConfig(email);

		if (action === 'setup') {
			if (config.enabled) {
				return json({ message: 'La double authentification est déjà activée.' }, { status: 409 });
			}
			const secret = generateTotpSecret();
			await saveMfaConfig(email, { ...config, pending_secret: secret });
			return json({
				ok: true,
				secret,
				otpauthUri: buildOtpAuthUri(secret, email),
				status: await getMfaStatus(email)
			});
		}

		if (action === 'cancel_setup') {
			if (config.enabled) return json({ ok: true, status: await getMfaStatus(email) });
			await saveMfaConfig(email, { ...config, pending_secret: '' });
			return json({ ok: true, status: await getMfaStatus(email) });
		}

		if (action === 'enable') {
			if (config.enabled) {
				return json({ message: 'La double authentification est déjà activée.' }, { status: 409 });
			}
			if (!config.pending_secret) {
				return json({ message: 'Commencez par générer un QR code.' }, { status: 400 });
			}
			const code = String(body.code || '').trim();
			if (!verifyTotp(config.pending_secret, code)) {
				return json(
					{ message: 'Code invalide. Vérifiez l’heure de votre téléphone et réessayez.' },
					{ status: 400 }
				);
			}
			const recovery = generateRecoveryCodes();
			await saveMfaConfig(email, {
				...config,
				enabled: true,
				secret: config.pending_secret,
				pending_secret: '',
				recovery_codes: recovery.hashes,
				enabled_at: new Date().toISOString()
			});
			return json({
				ok: true,
				status: await getMfaStatus(email),
				recoveryCodes: recovery.codes
			});
		}

		if (action === 'disable') {
			if (!config.enabled) {
				return json({ message: 'La double authentification n’est pas activée.' }, { status: 400 });
			}
			const result = consumeMfaCode(config, body.code);
			if (!result.ok) {
				return json({ message: 'Code de vérification invalide.' }, { status: 400 });
			}
			await saveMfaConfig(email, {
				...config,
				enabled: false,
				secret: '',
				pending_secret: '',
				recovery_codes: [],
				enabled_at: ''
			});
			return json({ ok: true, status: await getMfaStatus(email) });
		}

		if (action === 'regenerate_codes') {
			if (!config.enabled) {
				return json({ message: 'Activez d’abord la double authentification.' }, { status: 400 });
			}
			const result = consumeMfaCode(config, body.code);
			if (!result.ok) {
				return json({ message: 'Code de vérification invalide.' }, { status: 400 });
			}
			const recovery = generateRecoveryCodes();
			await saveMfaConfig(email, {
				...config,
				recovery_codes: recovery.hashes
			});
			return json({
				ok: true,
				status: await getMfaStatus(email),
				recoveryCodes: recovery.codes
			});
		}

		return json({ message: 'Action invalide.' }, { status: 400 });
	} catch (error) {
		return apiError(error);
	}
}
