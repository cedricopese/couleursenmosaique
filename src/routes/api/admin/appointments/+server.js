import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbCreate, pbUpdate } from '$server/pb.js';
import { sendAppointmentEmail } from '$server/email.js';
import { getSiteSettings } from '$server/content.js';
import {
	getActiveCourses,
	getCourse,
	getSlotsForCourse,
	legacySlotValue,
	normalizeCatalog,
	resolveBookingPrice
} from '$lib/catalog.js';
import {
	buildPaymentRequestUpdates,
	computeRefundDeadline,
	generatePaymentToken,
	getPaymentConfig,
	maybeSendGiftNotification,
	parisTodayIso,
	sendPaymentRequestEmail
} from '$server/payments.js';

const STATUSES = ['pending', 'awaiting_payment', 'confirmed', 'cancelled', 'completed', 'reschedule'];

function clean(value, max = 500) {
	return String(value ?? '').trim().slice(0, max);
}

function cleanBool(value) {
	return value === true || value === 1 || value === '1' || value === 'true';
}

function dateForPb(value) {
	const str = clean(value, 10);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return '';
	return `${str} 00:00:00.000Z`;
}

function isDateString(value) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const d = new Date(`${value}T12:00:00`);
	return !Number.isNaN(d.getTime());
}

function makeReference(date) {
	const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
	return `RDV-${date.replace(/-/g, '')}-${suffix}`;
}

function makeGiftReference() {
	const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
	return `CAD-${parisTodayIso().replace(/-/g, '')}-${suffix}`;
}

export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });

		const settings = await getSiteSettings();
		const catalog = normalizeCatalog(settings.catalog);
		const activeCourses = getActiveCourses(catalog);
		const name = clean(body.name, 150);
		const firstname = clean(body.firstname, 150);
		const email = clean(body.email, 200);
		const phone = clean(body.phone, 60);
		const requestedCourse = clean(body.course, 120);
		const courseEntry = requestedCourse ? getCourse(catalog, requestedCourse) : null;
		const course =
			courseEntry?.label || requestedCourse || activeCourses[0]?.label || 'Cours adulte';
		const gift = cleanBool(body.gift);
		const date = gift ? '' : clean(body.date, 10);
		const rawSlot = clean(body.slot, 80);
		const slot = gift
			? ''
			: rawSlot ||
				getSlotsForCourse(catalog, course)[0]?.id ||
				catalog.slots[0]?.id ||
				'matin';
		const participants = Math.max(1, Math.min(50, Math.floor(Number(body.participants) || 1)));
		const requestedStatus = STATUSES.includes(body.status) ? body.status : 'pending';
		const message = clean(body.message, 5000);
		const admin_notes = clean(body.admin_notes, 5000);
		const recipientName = clean(body.recipient_name, 150);
		const recipientFirstname = clean(body.recipient_firstname, 150);
		const recipientEmail = clean(body.recipient_email, 200);
		const recipientPhone = clean(body.recipient_phone, 60);
		const notifyRecipient = gift && cleanBool(body.notify_recipient);
		const recipientNotifyDate = notifyRecipient ? clean(body.recipient_notify_date, 10) : '';

		if (!name || !firstname || !email || !phone) {
			return json({ message: 'Nom, prénom, e-mail et téléphone sont obligatoires.' }, { status: 400 });
		}
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
			return json({ message: 'Adresse e-mail invalide.' }, { status: 400 });
		}
		if (gift) {
			if (!recipientName || !recipientFirstname || !recipientEmail || !recipientPhone) {
				return json(
					{ message: 'Nom, prénom, e-mail et téléphone du destinataire sont obligatoires.' },
					{ status: 400 }
				);
			}
			if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipientEmail)) {
				return json({ message: 'Adresse e-mail du destinataire invalide.' }, { status: 400 });
			}
			if (notifyRecipient && (!isDateString(recipientNotifyDate) || recipientNotifyDate < parisTodayIso())) {
				return json(
					{ message: "Date d'envoi de l'information au destinataire invalide." },
					{ status: 400 }
				);
			}
		}

		let pbDate = '';
		if (!gift) {
			pbDate = dateForPb(date);
			if (!pbDate) return json({ message: 'Date invalide.' }, { status: 400 });
		}

		const paymentConfig = getPaymentConfig(settings);
		const priced = resolveBookingPrice(catalog, {
			course,
			slot: gift ? '' : slot,
			gift,
			fallbackCoursePriceCents: paymentConfig.price_cents
		});
		const status = requestedStatus;
		const isAwaitingPayment = status === 'awaiting_payment';
		const isConfirmed = status === 'confirmed';
		const paidAt = isConfirmed ? new Date().toISOString() : '';
		const paidDay = isConfirmed ? parisTodayIso() : '';
		const paymentStatus = isAwaitingPayment ? 'unpaid' : isConfirmed ? 'paid' : 'unpaid';
		const refundDeadline = computeRefundDeadline(
			{ gift, date },
			paymentConfig,
			{ paidAt: isConfirmed ? paidDay : '' }
		);

		const appointmentData = {
			reference: gift ? makeGiftReference() : makeReference(date),
			name,
			firstname,
			email,
			phone,
			course,
			participants,
			message,
			status,
			admin_notes,
			source: 'admin',
			gift,
			recipient_name: gift ? recipientName : '',
			recipient_firstname: gift ? recipientFirstname : '',
			recipient_email: gift ? recipientEmail : '',
			recipient_phone: gift ? recipientPhone : '',
			notify_recipient: notifyRecipient,
			recipient_notify_date: recipientNotifyDate,
			payment_status: paymentStatus,
			base_price_cents: priced.basePriceCents,
			slot_surcharge_cents: priced.slotSurchargeCents,
			unit_price_cents: priced.unitPriceCents,
			amount_cents: priced.unitPriceCents * participants,
			currency: paymentConfig.currency,
			refund_deadline: refundDeadline,
			payment_token: generatePaymentToken(),
			...(paidAt ? { paid_at: paidAt } : {})
		};
		if (!gift) {
			appointmentData.date = pbDate;
			appointmentData.slot_key = slot;
			appointmentData.slot = legacySlotValue(slot);
		}

		const record = await pbCreate('appointments', appointmentData);
		let finalRecord = record;
		if (isAwaitingPayment) {
			const updates = buildPaymentRequestUpdates(record, paymentConfig, catalog);
			finalRecord = await pbUpdate('appointments', record.id, updates);
			const mail = await sendPaymentRequestEmail(finalRecord);
			if (mail?.record) finalRecord = mail.record;
		} else if (isConfirmed) {
			sendAppointmentEmail('confirmed', finalRecord).catch(() => {});
			if (finalRecord.gift) maybeSendGiftNotification(finalRecord).catch(() => {});
		}
		return json({ ok: true, record: finalRecord }, { status: 201 });
	} catch (error) {
		return apiError(error);
	}
}
