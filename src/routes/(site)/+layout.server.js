import { getSiteSettings } from '$server/content.js';
import { getSessionUser, getClientSession } from '$server/auth.js';
import { getRolePermissions } from '$server/role-permissions.js';
import { getThemeFontAssets } from '$server/fonts.js';
import { hasStaffRole, primaryStaffRole } from '$lib/member-roles.js';
import { roleHasPermission } from '$lib/role-permissions.js';

export async function load({ cookies }) {
	const site = await getSiteSettings();
	const session = getSessionUser(cookies);
	const client = session ? null : getClientSession(cookies);
	let user = null;
	let canEditSite = false;
	let canUseEditorAi = false;

	if (session) {
		user = { email: session.email, name: session.name, role: session.role };
		canEditSite = true;
		canUseEditorAi = true;
	} else if (client && hasStaffRole(client.roles)) {
		const permissions = await getRolePermissions();
		canEditSite = roleHasPermission(client.roles, 'edit_site', permissions);
		canUseEditorAi = roleHasPermission(client.roles, 'edit_ai', permissions);
		if (canEditSite) {
			user = {
				email: client.email,
				name: client.name,
				role: primaryStaffRole(client.roles) || 'staff'
			};
		}
	}

	const themeFonts = await getThemeFontAssets(site.theme).catch((err) => {
		console.warn('[fonts] typographies indisponibles :', err?.message || err);
		return { cssUrls: [], preloads: [], local: false };
	});
	return {
		site,
		themeFonts,
		user,
		canEditSite,
		canUseEditorAi
	};
}
