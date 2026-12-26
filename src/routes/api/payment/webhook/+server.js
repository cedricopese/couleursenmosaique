import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { pbGetOne, pbList } from '$server/pb.js';
import { markAppointmentPaid, verifyStripeWebhookSignature } from '$server/payments.js';
import { markShopOrderPaid } from '$server/shop.js';

function escapeFilter(value) {
	return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export async function POST({ request }) {
	const payload = await request.text();
	const secret = String(env.STRIPE_WEBHOOK_SECRET || '').trim();
	if (!secret) {
		console.error('[stripe] webhook reçu mais STRIPE_WEBHOOK_SECRET n’est pas configuré.');
		return json({ message: 'Webhook non configuré.' }, { status: 503 });
	}
	const signature = request.headers.get('stripe-signature') || '';
	if (!verifyStripeWebhookSignature(payload, signature, secret)) {
		return json({ message: 'Signature invalide.' }, { status: 400 });
	}

	let event;
	try {
		event = JSON.parse(payload);
	} catch {
		return json({ message: 'Payload invalide.' }, { status: 400 });
	}

	try {
		const type = String(event?.type || '');
		if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
			const session = event.data?.object || {};
			if (session.payment_status === 'paid') {
				if (session.metadata?.kind === 'shop' || session.metadata?.order_id) {
					let order = null;
					if (session.metadata?.order_id) {
						order = await pbGetOne('shop_orders', session.metadata.order_id).catch(() => null);
					}
					if (!order && session.id) {
						const rows = await pbList('shop_orders', {
							perPage: 1,
							filter: `stripe_session_id = "${escapeFilter(session.id)}"`
						});
						order = rows.items?.[0] || null;
					}
					if (order) {
						await markShopOrderPaid(order, session);
						return json({ received: true });
					}
				}
				const appointmentId = session.metadata?.appointment_id || '';
				const reference = session.client_reference_id || session.metadata?.reference || '';
				let appointment = null;
				if (appointmentId) {
					appointment = await pbGetOne('appointments', appointmentId).catch(() => null);
				}
				if (!appointment && reference) {
					const list = await pbList('appointments', {
						perPage: 1,
						filter: `reference = "${escapeFilter(reference)}"`
					});
					appointment = list.items?.[0] || null;
				}
				if (appointment) {
					await markAppointmentPaid(appointment, session);
				} else {
					console.warn('[stripe] webhook : rendez-vous introuvable', { appointmentId, reference });
				}
			}
		}
		return json({ received: true });
	} catch (error) {
		console.error('[stripe] webhook :', error?.message || error);
		return json({ message: 'Erreur webhook.' }, { status: 500 });
	}
}
