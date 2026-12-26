import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { clientIp, rateLimit } from '$server/auth.js';
import { isStripeConfigured } from '$server/payments.js';
import { createShopCheckoutSessionForOrder, createShopOrder } from '$server/shop.js';
import { saveMemberProfile } from '$server/member-accounts.js';
import { missingDeliveryFields, normalizeDeliveryProfile } from '$lib/member-profile.js';

export async function POST({ request, getClientAddress, locals }) {
	try {
		const ip = clientIp(request, getClientAddress);
		const limit = rateLimit(`shop-checkout:${ip}`, 25, 10 * 60 * 1000);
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
		const email = String(locals?.client?.email || '').trim().toLowerCase();
		if (!email) {
			return json(
				{ message: 'Connectez-vous ou créez votre compte pour finaliser votre commande.' },
				{ status: 401 }
			);
		}
		const body = await request.json().catch(() => null);
		if (!body || !Array.isArray(body.items)) {
			return json({ message: 'Panier invalide.' }, { status: 400 });
		}
		const profile = normalizeDeliveryProfile(body.delivery || {});
		const missing = missingDeliveryFields(profile);
		if (missing.length) {
			return json(
				{
					message: 'Complétez vos informations de livraison avant de payer.',
					missingFields: missing
				},
				{ status: 400 }
			);
		}
		const member = await saveMemberProfile(email, profile);
		const order = await createShopOrder({
			items: body.items,
			customer: { email, member_id: member.id, profile }
		});
		const { session, order: updatedOrder } = await createShopCheckoutSessionForOrder(order);
		if (!session?.url) {
			return json({ message: 'Lien de paiement Stripe indisponible.' }, { status: 502 });
		}
		return json({
			ok: true,
			reference: updatedOrder.reference,
			token: updatedOrder.payment_token,
			sessionId: session.id,
			url: session.url
		});
	} catch (error) {
		const status = Number(error?.status) || 500;
		if (status >= 500) {
			console.error('[boutique] création de session Stripe impossible :', error?.message || error);
		}
		return apiError(error);
	}
}
