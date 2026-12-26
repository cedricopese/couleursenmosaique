import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { listShopOrders } from '$server/shop.js';

export async function GET() {
	try {
		const orders = await listShopOrders();
		return json({ ok: true, orders });
	} catch (error) {
		return apiError(error);
	}
}
