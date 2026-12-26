import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { getMemberByEmail, saveMemberProfile } from '$server/member-accounts.js';
import { missingDeliveryFields, normalizeDeliveryProfile } from '$lib/member-profile.js';
import { setClientSession, clientIp, rateLimit } from '$server/auth.js';

export async function GET({ locals }) {
	try {
		const email = String(locals.client?.email || '').trim().toLowerCase();
		if (!email) return json({ message: 'Authentification requise.' }, { status: 401 });
		const member = await getMemberByEmail(email);
		return json({ ok: true, member });
	} catch (error) {
		return apiError(error);
	}
}

export async function PATCH({ request, locals, cookies, getClientAddress }) {
	try {
		const email = String(locals.client?.email || '').trim().toLowerCase();
		if (!email) return json({ message: 'Authentification requise.' }, { status: 401 });
		const ip = clientIp(request, getClientAddress);
		const limit = rateLimit(`client-profile:${email}:${ip}`, 25, 60 * 60 * 1000);
		if (!limit.allowed) {
			return json({ message: 'Trop de modifications. Réessayez plus tard.' }, { status: 429 });
		}
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const profile = normalizeDeliveryProfile(body);
		const missing = missingDeliveryFields(profile);
		if (missing.length) {
			return json(
				{ message: 'Certaines informations de livraison sont obligatoires.', missingFields: missing },
				{ status: 400 }
			);
		}
		const member = await saveMemberProfile(email, profile);
		setClientSession(cookies, {
			email: member.email,
			roles: member.roles,
			name: [member.first_name, member.last_name].filter(Boolean).join(' ')
		});
		return json({ ok: true, member });
	} catch (error) {
		return apiError(error);
	}
}
