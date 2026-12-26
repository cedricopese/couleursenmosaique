import { syncShopCheckoutSession } from '$server/shop.js';
import { assertNavRouteAllowed } from '$server/nav-guard.js';

export async function load({ url, cookies }) {
	await assertNavRouteAllowed({ url, cookies });
	const sessionId = String(url.searchParams.get('session_id') || '').trim();
	let order = null;
	if (sessionId) {
		try {
			order = await syncShopCheckoutSession(sessionId);
		} catch (error) {
			console.warn('[boutique] synchronisation du paiement impossible :', error?.message || error);
		}
	}
	return {
		order: order
			? {
					reference: order.reference || '',
					email: order.email || '',
					amount_cents: Number(order.amount_cents) || 0,
					currency: order.currency || 'eur',
					status: order.status || 'pending'
				}
			: null
	};
}
