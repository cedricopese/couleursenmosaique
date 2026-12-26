import { json } from '@sveltejs/kit';
import { pbList } from '$server/pb.js';
import { clientIp, rateLimit } from '$server/auth.js';
import { apiError } from '$server/api.js';
import {
	createCheckoutSession,
	isStripeConfigured,
	paymentTokenMatches
} from '$server/payments.js';

function escapeFilter(value) {
	return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export async function POST({ request, getClientAddress }) {
	try {
		const ip = clientIp(request, getClientAddress);
		const limit = rateLimit(`payment-checkout:${ip}`, 30, 10 * 60 * 1000);
		if (!limit.allowed) {
			return json(
				{ message: 'Trop de tentatives de paiement. Merci de réessayer plus tard.' },
				{ status: 429 }
			);
		}

		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });
		const reference = String(body.reference || '').trim();
		const token = String(body.token || '').trim();
		if (!reference || !token) {
			return json({ message: 'Lien de paiement invalide.' }, { status: 400 });
		}
		if (!isStripeConfigured()) {
			return json(
				{ message: 'Le paiement en ligne n’est pas disponible pour le moment.' },
				{ status: 503 }
			);
		}

		const list = await pbList('appointments', {
			perPage: 1,
			filter: `reference = "${escapeFilter(reference)}"`
		});
		const appointment = list.items?.[0];
		if (!appointment || !paymentTokenMatches(appointment, token)) {
			return json({ message: 'Lien de paiement invalide.' }, { status: 404 });
		}
		if (appointment.payment_status === 'paid') {
			return json({ message: 'Cette réservation est déjà payée.', alreadyPaid: true }, { status: 409 });
		}
		if (appointment.status === 'cancelled') {
			return json({ message: 'Cette réservation a été annulée.' }, { status: 409 });
		}
		if (appointment.status === 'completed') {
			return json({ message: 'Cette réservation est déjà terminée.' }, { status: 409 });
		}
		if (appointment.status === 'pending') {
			return json(
				{ message: 'Votre demande n’est pas encore confirmée par l’atelier.' },
				{ status: 409 }
			);
		}
		if (appointment.status !== 'awaiting_payment') {
			return json({ message: 'Cette réservation ne peut pas être payée actuellement.' }, { status: 409 });
		}

		const { session } = await createCheckoutSession(appointment);
		return json({ ok: true, url: session.url, sessionId: session.id });
	} catch (error) {
		console.error('[paiement] création de session Stripe impossible :', error?.message || error);
		return apiError(error);
	}
}
