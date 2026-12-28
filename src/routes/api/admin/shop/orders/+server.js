import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { listShopOrders, updateShopOrderFulfillment } from '$server/shop.js';
import { normalizeMemberRoles } from '$lib/member-roles.js';
import { roleHasPermission } from '$lib/role-permissions.js';
import { getRolePermissions } from '$server/role-permissions.js';

function actorRoles(locals) {
	const user = locals?.user;
	if (!user) return [];
	if (Array.isArray(user.roles) && user.roles.length) return normalizeMemberRoles(user.roles, []);
	return normalizeMemberRoles([user.role || 'client'], []);
}

export async function GET() {
	try {
		const orders = await listShopOrders();
		return json({ ok: true, orders });
	} catch (error) {
		return apiError(error);
	}
}

export async function PATCH({ request, locals }) {
	try {
		const roles = actorRoles(locals);
		if (!roleHasPermission(roles, 'shop', await getRolePermissions())) {
			return json({ message: 'Accès non autorisé pour votre rôle.' }, { status: 403 });
		}
		const body = await request.json().catch(() => null);
		if (!body?.id) return json({ message: 'Commande introuvable.' }, { status: 400 });
		const updated = await updateShopOrderFulfillment(body.id, {
			fulfillment_status: body.fulfillment_status,
			tracking_number: body.tracking_number,
			tracking_url: body.tracking_url
		});
		const orders = await listShopOrders();
		const order = orders.find((item) => item.id === updated.id) || null;
		return json({ ok: true, order });
	} catch (error) {
		return apiError(error);
	}
}
