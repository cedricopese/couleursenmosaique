import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { clearAuth, clearClientSession, clientIp, rateLimit } from '$server/auth.js';
import { collectMemberData, deleteMemberAccount } from '$server/members.js';

export async function GET({ request, locals, getClientAddress }) {
	try {
		const email = String(locals.client?.email || '').trim().toLowerCase();
		if (!email) return json({ message: 'Authentification requise.' }, { status: 401 });
		const ip = clientIp(request, getClientAddress);
		const limit = rateLimit(`client-data:${email}:${ip}`, 10, 60 * 60 * 1000);
		if (!limit.allowed) {
			return json({ message: 'Trop de demandes. Réessayez plus tard.' }, { status: 429 });
		}
		const data = await collectMemberData(email);
		const exportPayload = {
			exported_at: new Date().toISOString(),
			...data
		};
		const filename = `mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
		return new Response(JSON.stringify(exportPayload, null, 2), {
			status: 200,
			headers: {
				'content-type': 'application/json; charset=utf-8',
				'content-disposition': `attachment; filename="${filename}"`,
				'cache-control': 'no-store',
				pragma: 'no-cache'
			}
		});
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE({ request, locals, cookies, getClientAddress }) {
	try {
		const email = String(locals.client?.email || '').trim().toLowerCase();
		if (!email) return json({ message: 'Authentification requise.' }, { status: 401 });
		const ip = clientIp(request, getClientAddress);
		const limit = rateLimit(`client-delete:${email}:${ip}`, 5, 60 * 60 * 1000);
		if (!limit.allowed) {
			return json({ message: 'Trop de tentatives. Réessayez plus tard.' }, { status: 429 });
		}
		const body = await request.json().catch(() => null);
		if (!body || body.confirm !== true) {
			return json({ message: 'Confirmation de suppression requise.' }, { status: 400 });
		}
		const result = await deleteMemberAccount(email);
		clearAuth(cookies);
		clearClientSession(cookies);
		return json({ ok: true, ...result });
	} catch (error) {
		return apiError(error);
	}
}
