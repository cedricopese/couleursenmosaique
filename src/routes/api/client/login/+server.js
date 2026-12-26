import { json } from '@sveltejs/kit';
import { pbList } from '$server/pb.js';
import { ensureMember } from '$server/member-accounts.js';
import {
	clientIp,
	hitRateLimit,
	rateLimit,
	resetRateLimit,
	setClientSession
} from '$server/auth.js';

function isEmail(value) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

export async function POST({ request, cookies, getClientAddress }) {
	try {
		const ip = clientIp(request, getClientAddress);
		const key = `client-login:${ip}`;
		const limit = rateLimit(key, 12, 10 * 60 * 1000);
		if (!limit.allowed) {
			return json(
				{ message: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfter / 60)} minute(s).` },
				{ status: 429 }
			);
		}

		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });

		const email = String(body.email || '').trim().toLowerCase();
		const reference = String(body.reference || '').trim().toUpperCase();
		if (!isEmail(email) || !reference) {
			return json({ message: 'E-mail et référence de rendez-vous requis.' }, { status: 400 });
		}

		const list = await pbList('appointments', { perPage: 500, sort: '-date' });
		const match = (list.items || []).find(
			(item) =>
				String(item.email || '').trim().toLowerCase() === email &&
				String(item.reference || '').trim().toUpperCase() === reference &&
				['awaiting_payment', 'confirmed', 'completed'].includes(item.status)
		);
		if (!match) {
			hitRateLimit(key);
			return json(
				{ message: 'Aucun rendez-vous confirmé ne correspond à cet e-mail et cette référence.' },
				{ status: 401 }
			);
		}

		resetRateLimit(key);
		const member = await ensureMember(email).catch(() => null);
		setClientSession(cookies, {
			email,
			roles: member?.roles || ['client'],
			name: [member?.first_name, member?.last_name].filter(Boolean).join(' ')
		});
		return json({ ok: true });
	} catch (error) {
		console.error('[client] connexion impossible :', error?.message || error);
		return json({ message: 'Connexion impossible pour le moment.' }, { status: 500 });
	}
}
