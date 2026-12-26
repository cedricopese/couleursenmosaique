import { error } from '@sveltejs/kit';
import { pbGetOne, pbList } from '$server/pb.js';
import { getSiteSettings } from '$server/content.js';
import { appointmentSlotId, getSlotLabel } from '$lib/catalog.js';
import {
	computeRefundDeadline,
	getPaymentConfig,
	isStripeConfigured,
	parisTodayIso,
	paymentTokenMatches,
	resolveAppointmentAmount,
	syncCheckoutSession
} from '$server/payments.js';
import { syncShopCheckoutSession } from '$server/shop.js';
import { assertNavRouteAllowed } from '$server/nav-guard.js';

function escapeFilter(value) {
	return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function paidDayFrom(value) {
	if (!value) return '';
	const d = new Date(String(value));
	if (Number.isNaN(d.getTime())) return '';
	return parisTodayIso(d);
}

export async function load({ params, url, cookies }) {
	await assertNavRouteAllowed({ url, cookies });
	const reference = decodeURIComponent(String(params.reference || '')).trim();
	const token = String(url.searchParams.get('token') || '').trim();
	if (!reference || !token) throw error(404, 'Lien de paiement introuvable.');

	const sessionId = String(url.searchParams.get('session_id') || '').trim();
	const canceled = url.searchParams.get('canceled') === '1';
	const stripeReady = isStripeConfigured();
	const filterRef = `reference = "${escapeFilter(reference)}"`;

	let appointmentRow = null;
	try {
		const list = await pbList('appointments', { perPage: 1, filter: filterRef });
		appointmentRow = list.items?.[0] || null;
	} catch (err) {
		console.error('[paiement] chargement rendez-vous impossible :', err?.message || err);
		throw error(500, 'Service de paiement indisponible.');
	}
	const appointmentValid = Boolean(appointmentRow && paymentTokenMatches(appointmentRow, token));

	let orderRow = null;
	if (!appointmentValid) {
		try {
			const list = await pbList('shop_orders', { perPage: 1, filter: filterRef });
			orderRow = list.items?.[0] || null;
		} catch (err) {
			console.warn('[paiement] chargement commande boutique impossible :', err?.message || err);
		}
	}
	const orderValid = Boolean(orderRow && paymentTokenMatches(orderRow, token));
	if (!appointmentValid && !orderValid) {
		throw error(404, 'Lien de paiement invalide.');
	}

	if (orderValid) {
		let order = orderRow;
		if (sessionId && order.status !== 'paid') {
			try {
				const result = await syncShopCheckoutSession(sessionId);
				if (result?.id === order.id) {
					order = result;
				} else {
					order = (await pbGetOne('shop_orders', order.id).catch(() => null)) || order;
				}
			} catch (err) {
				console.warn('[paiement] synchronisation commande Stripe impossible :', err?.message || err);
			}
		}
		const items = (Array.isArray(order.items) ? order.items : []).map((item) => ({
			product_id: item?.product_id || '',
			title: item?.title || 'Article',
			slug: item?.slug || '',
			price_cents: Math.max(0, Math.round(Number(item?.price_cents) || 0)),
			currency: item?.currency || order.currency || 'eur',
			image_url: item?.image_url || '',
			quantity: Math.max(1, Math.floor(Number(item?.quantity) || 1))
		}));
		const amountCents =
			Math.round(Number(order.amount_cents)) ||
			items.reduce((sum, item) => sum + item.price_cents * item.quantity, 0);
		const status = order.status || 'pending';
		return {
			kind: 'order',
			token,
			canceled,
			justPaid: Boolean(sessionId && status === 'paid'),
			stripeReady,
			canPay: status === 'pending' && stripeReady,
			payment: { currency: order.currency || 'eur' },
			order: {
				id: order.id,
				reference: order.reference || reference,
				status,
				email: order.email || '',
				customer_name: order.customer_name || '',
				items,
				amount_cents: amountCents,
				currency: order.currency || 'eur',
				paid_at: order.paid_at || '',
				created: order.created || ''
			}
		};
	}

	let row = appointmentRow;
	if (sessionId && row.payment_status !== 'paid') {
		try {
			const result = await syncCheckoutSession(sessionId);
			if (result?.record && result.record.id === row.id) {
				row = result.record;
			} else {
				row = (await pbGetOne('appointments', row.id).catch(() => null)) || row;
			}
		} catch (err) {
			console.warn('[paiement] synchronisation retour Stripe impossible :', err?.message || err);
		}
	}

	const settings = await getSiteSettings();
	const slotId = appointmentSlotId(row);
	const config = getPaymentConfig(settings);
	const resolved = resolveAppointmentAmount(row, config, settings.catalog);
	const participants = resolved.participants;
	const basePriceCents = resolved.basePriceCents;
	const slotSurchargeCents = resolved.slotSurchargeCents;
	const unitPriceCents = resolved.unitPriceCents;
	const amountCents = Math.round(Number(row.amount_cents) || resolved.amountCents);
	const paidDay = paidDayFrom(row.paid_at);
	const refundDeadline =
		String(row.refund_deadline || '').slice(0, 10) ||
		computeRefundDeadline(row, config, { paidAt: paidDay });
	const paymentStatus =
		row.payment_status || (row.status === 'confirmed' ? 'not_required' : 'unpaid');

	return {
		kind: 'appointment',
		token,
		canceled,
		justPaid: Boolean(sessionId && paymentStatus === 'paid'),
		stripeReady,
		canPay: row.status === 'awaiting_payment' && paymentStatus !== 'paid' && stripeReady,
		payment: {
			refund_days: config.refund_days,
			gift_refund_days: config.gift_refund_days,
			currency: config.currency
		},
		appointment: {
			id: row.id,
			reference: row.reference || '',
			status: row.status || 'pending',
			payment_status: paymentStatus,
			gift: Boolean(row.gift),
			name: row.name || '',
			firstname: row.firstname || '',
			email: row.email || '',
			phone: row.phone || '',
			course: row.course || '',
			participants,
			date: row.date || '',
			slot: slotId,
			slot_label: slotId ? getSlotLabel(settings.catalog, slotId) : '',
			recipient_name: row.recipient_name || '',
			recipient_firstname: row.recipient_firstname || '',
			recipient_email: row.recipient_email || '',
			recipient_phone: row.recipient_phone || '',
			notify_recipient: Boolean(row.notify_recipient),
			recipient_notify_date: row.recipient_notify_date || '',
			recipient_notified_at: row.recipient_notified_at || '',
			base_price_cents: basePriceCents,
			slot_surcharge_cents: slotSurchargeCents,
			unit_price_cents: unitPriceCents,
			amount_cents: amountCents,
			currency: row.currency || config.currency,
			refund_deadline: refundDeadline,
			paid_at: row.paid_at || '',
			created: row.created || ''
		}
	};
}
