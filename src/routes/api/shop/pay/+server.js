import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbList } from '$server/pb.js';
import { clientIp, rateLimit } from '$server/auth.js';
import { isStripeConfigured, paymentTokenMatches } from '$server/payments.js';
import { createShopCheckoutSessionForOrder } from '$server/shop.js';

function escapeFilter(value) {
	return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export async function POST({ request, getClientAddress }) {
	try {
		const ip = clientIp(request, getClientAddress);
		const limit = rateLimit(`shop-pay:${ip}`, 30, 10 * 60 * 1000);
		if (!limit.allowed) {
			return json(
				{ message: 'Trop de tentatives de paiement. Merci de réessayer plus tard.' },
				{ status: 429 }
			);
		}
		if (!isStripeConfigured()) {
			return json(
				{ message: 'Le paiement en ligne n’est pas disponible pour le moment.' },
				{ status: 503 }
			);
		}
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });
		const reference = String(body.reference || '').trim();
		const token = String(body.token || '').trim();
		if (!reference || !token) {
			return json({ message: 'Lien de paiement invalide.' }, { status: 400 });
		}
		const rows = await pbList('shop_orders', {
			perPage: 1,
			filter: `reference = "${escapeFilter(reference)}"`
		});
		const order = rows.items?.[0] || null;
		if (!order || !paymentTokenMatches(order, token)) {
			return json({ message: 'Lien de paiement invalide.' }, { status: 404 });
		}
		if (order.status === 'paid') {
			return json({ message: 'Cette commande est déjà payée.', alreadyPaid: true }, { status: 409 });
		}
		if (order.status === 'cancelled' || order.status === 'refunded') {
			return json({ message: 'Cette commande ne peut pas être payée actuellement.' }, { status: 409 });
		}
		const { session } = await createShopCheckoutSessionForOrder(order);
		return json({ ok: true, url: session.url, sessionId: session.id, reference: order.reference });
	} catch (error) {
		const status = Number(error?.status) || 500;
		if (status >= 500) {
			console.error('[boutique] création de session Stripe impossible :', error?.message || error);
		}
		return apiError(error);
	}
}
