import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { getRolePermissions, saveRolePermissions } from '$server/role-permissions.js';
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
		return json({ ok: true, permissions: await getRolePermissions() });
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
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const permissions = await saveRolePermissions(body.permissions ?? body);
		return json({ ok: true, permissions });
	} catch (error) {
		return apiError(error);
	}
}

export const PUT = PATCH;
