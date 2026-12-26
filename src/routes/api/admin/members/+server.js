import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { listMemberAccounts, updateMemberRoles } from '$server/member-accounts.js';
import { isAdminMember, normalizeMemberRoles } from '$lib/member-roles.js';

function actorRoles(locals) {
	const user = locals?.user;
	if (!user) return [];
	if (Array.isArray(user.roles) && user.roles.length) return normalizeMemberRoles(user.roles, []);
	return normalizeMemberRoles([user.role || 'client'], []);
}

export async function GET({ locals }) {
	try {
		if (!isAdminMember(actorRoles(locals))) {
			return json({ message: 'Accès réservé aux administrateurs.' }, { status: 403 });
		}
		const members = await listMemberAccounts();
		return json({ ok: true, members });
	} catch (error) {
		return apiError(error);
	}
}

export async function PATCH({ request, locals }) {
	try {
		if (!isAdminMember(actorRoles(locals))) {
			return json({ message: 'Accès réservé aux administrateurs.' }, { status: 403 });
		}
		const body = await request.json().catch(() => null);
		if (!body || !body.id) return json({ message: 'Compte introuvable.' }, { status: 400 });
		const roles = normalizeMemberRoles(body.roles, ['client']);
		const member = await updateMemberRoles(body.id, roles);
		return json({ ok: true, member });
	} catch (error) {
		return apiError(error);
	}
}
