import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbDelete, pbGetOne, pbUpdate } from '$server/pb.js';
import { getSiteSettings } from '$server/content.js';
import {
	appointmentSlotId,
	legacySlotValue,
	normalizeCatalog,
	resolveBookingPrice
} from '$lib/catalog.js';
import { buildAppointmentChanges, sendAppointmentEmail } from '$server/email.js';
import {
	buildPaymentRequestUpdates,
	computeRefundDeadline,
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

function notifyAppointmentChange(previous, record) {
	if (!record?.email) return;
	if (record.status === 'confirmed' && previous.status !== 'confirmed') {
		sendAppointmentEmail('confirmed', record).catch(() => {});
		if (record.gift) maybeSendGiftNotification(record).catch(() => {});
		return;
	}
	if (record.status === 'cancelled' && previous.status !== 'cancelled') {
		sendAppointmentEmail('cancelled', record).catch(() => {});
		return;
	}
	if (record.status === 'confirmed') {
		const changes = buildAppointmentChanges(previous, record);
		if (changes.length) sendAppointmentEmail('updated', record, changes).catch(() => {});
	}
}

export async function PATCH({ params, request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });

		const current = await pbGetOne('appointments', params.id);
		if (!current) return json({ message: 'Rendez-vous introuvable.' }, { status: 404 });
		const settings = await getSiteSettings();

		if (body.resend_payment_link) {
			if (current.status !== 'awaiting_payment') {
				return json(
					{ message: 'Le lien de paiement ne peut être renvoyé que pour une demande en attente de paiement.' },
					{ status: 409 }
				);
			}
			const mail = await sendPaymentRequestEmail(current);
			return json({
				ok: true,
				record: mail?.record || current,
				mailSent: Boolean(mail?.sent),
				mailError: mail?.sent ? '' : mail?.error || mail?.reason || ''
			});
		}

		const data = {};
		if (body.name !== undefined) data.name = clean(body.name, 150);
		if (body.firstname !== undefined) data.firstname = clean(body.firstname, 150);
		if (body.email !== undefined) {
			const email = clean(body.email, 200);
			if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
				return json({ message: 'Adresse e-mail invalide.' }, { status: 400 });
			}
			data.email = email;
		}
		if (body.phone !== undefined) data.phone = clean(body.phone, 60);
		if (body.course !== undefined) data.course = clean(body.course, 120);
		if (body.gift !== undefined) data.gift = cleanBool(body.gift);
		if (body.recipient_name !== undefined) data.recipient_name = clean(body.recipient_name, 150);
		if (body.recipient_firstname !== undefined) {
			data.recipient_firstname = clean(body.recipient_firstname, 150);
		}
		if (body.recipient_email !== undefined) data.recipient_email = clean(body.recipient_email, 200);
		if (body.recipient_phone !== undefined) data.recipient_phone = clean(body.recipient_phone, 60);
		if (body.notify_recipient !== undefined) data.notify_recipient = cleanBool(body.notify_recipient);
		if (body.recipient_notify_date !== undefined) {
			data.recipient_notify_date = clean(body.recipient_notify_date, 10);
		}
		if (body.message !== undefined) data.message = clean(body.message, 5000);
		if (body.admin_notes !== undefined) data.admin_notes = clean(body.admin_notes, 5000);

		const gift = data.gift !== undefined ? data.gift : Boolean(current.gift);
		if (body.date !== undefined) {
			if (gift) {
				data.date = '';
			} else {
				const pbDate = dateForPb(body.date);
				if (!pbDate) return json({ message: 'Date invalide.' }, { status: 400 });
				data.date = pbDate;
			}
		} else if (data.gift === true && !current.gift) {
			data.date = '';
		}
		if (body.slot !== undefined) {
			if (gift) {
				data.slot = '';
				data.slot_key = '';
			} else {
				const slotId = clean(body.slot, 80);
				if (!slotId) return json({ message: 'Créneau invalide.' }, { status: 400 });
				data.slot_key = slotId;
				data.slot = legacySlotValue(slotId);
			}
		} else if (data.gift === true && !current.gift) {
			data.slot = '';
			data.slot_key = '';
		}
		if (gift) {
			data.date = '';
			data.slot = '';
			data.slot_key = '';
		}

		if (body.participants !== undefined) {
			data.participants = Math.max(1, Math.min(50, Math.floor(Number(body.participants) || 1)));
		}
		if (body.status !== undefined) {
			if (!STATUSES.includes(body.status)) {
				return json({ message: 'Statut invalide.' }, { status: 400 });
			}
			data.status = body.status;
		}

		if (data.name === '' || data.firstname === '' || data.email === '' || data.phone === '') {
			return json({ message: 'Nom, prénom, e-mail et téléphone sont obligatoires.' }, { status: 400 });
		}

		const next = { ...current, ...data };
		if (next.gift) {
			next.date = '';
			next.slot = '';
			next.slot_key = '';
			if (
				!clean(next.recipient_name, 150) ||
				!clean(next.recipient_firstname, 150) ||
				!clean(next.recipient_email, 200) ||
				!clean(next.recipient_phone, 60)
			) {
				return json(
					{ message: 'Nom, prénom, e-mail et téléphone du destinataire sont obligatoires.' },
					{ status: 400 }
				);
			}
			if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(next.recipient_email || '').trim())) {
				return json({ message: 'Adresse e-mail du destinataire invalide.' }, { status: 400 });
			}
			if (next.notify_recipient) {
				const notifyDate = clean(next.recipient_notify_date, 10);
				if (!isDateString(notifyDate) || notifyDate < parisTodayIso()) {
					return json(
						{ message: "Date d'envoi de l'information au destinataire invalide." },
						{ status: 400 }
					);
				}
				data.recipient_notify_date = notifyDate;
				next.recipient_notify_date = notifyDate;
			} else {
				data.recipient_notify_date = '';
				next.recipient_notify_date = '';
			}
		} else {
			const dateIso = String(next.date || '').slice(0, 10);
			if (!isDateString(dateIso)) {
				return json({ message: 'Date obligatoire pour un cours.' }, { status: 400 });
			}
		}

		const paymentConfig = getPaymentConfig(settings);
		const catalog = normalizeCatalog(settings.catalog);
		const priceFor = (appointment) =>
			resolveBookingPrice(catalog, {
				course: appointment.course,
				slot: appointmentSlotId(appointment),
				gift: Boolean(appointment.gift),
				fallbackCoursePriceCents: paymentConfig.price_cents
			});
		const statusChangedToAwaiting =
			next.status === 'awaiting_payment' && current.status !== 'awaiting_payment';
		const statusChangedToReschedule =
			next.status === 'reschedule' && current.status !== 'reschedule';
		const statusChangedToConfirmed =
			next.status === 'confirmed' && current.status !== 'confirmed';

		if (statusChangedToAwaiting) {
			if (current.payment_status === 'paid') {
				return json({ message: 'Cette réservation est déjà payée.' }, { status: 409 });
			}
			Object.assign(data, buildPaymentRequestUpdates(next, paymentConfig, catalog));
		} else if (statusChangedToConfirmed) {
			if (next.payment_status !== 'paid') {
				data.payment_status = 'paid';
				data.paid_at = current.paid_at || new Date().toISOString();
				const participants = Math.max(1, Math.floor(Number(next.participants) || 1));
				const priced = priceFor({ ...next, ...data });
				const unit =
					Number(next.unit_price_cents) > 0
						? Math.round(Number(next.unit_price_cents))
						: priced.unitPriceCents;
				data.base_price_cents =
					Number(next.base_price_cents) > 0
						? Math.round(Number(next.base_price_cents))
						: unit === priced.unitPriceCents
							? priced.basePriceCents
							: unit;
				data.slot_surcharge_cents =
					Number(next.slot_surcharge_cents) > 0
						? Math.round(Number(next.slot_surcharge_cents))
						: unit === priced.unitPriceCents
							? priced.slotSurchargeCents
							: 0;
				data.unit_price_cents = unit;
				data.amount_cents =
					next.amount_cents && Number(next.amount_cents) > 0
						? Number(next.amount_cents)
						: unit * participants;
			}
			const paidAt = data.paid_at || next.paid_at || new Date().toISOString();
			data.refund_deadline = computeRefundDeadline(
				{ ...next, ...data },
				paymentConfig,
				{ paidAt: parisTodayIso(new Date(paidAt)) }
			);
		} else if (!next.gift) {
			const dateChanged = data.date !== undefined && data.date !== current.date;
			const giftChanged = data.gift !== undefined && Boolean(data.gift) !== Boolean(current.gift);
			if (dateChanged || giftChanged) {
				data.refund_deadline = computeRefundDeadline(
					{ ...next, ...data },
					paymentConfig,
					{ paidAt: next.paid_at ? parisTodayIso(new Date(next.paid_at)) : '' }
				);
			}
		} else if (data.gift === true && !current.gift) {
			data.refund_deadline = current.paid_at
				? computeRefundDeadline(
						{ ...next, ...data, gift: true },
						paymentConfig,
						{ paidAt: parisTodayIso(new Date(current.paid_at)) }
					)
				: '';
		}

		const pricingTouched =
			body.course !== undefined ||
			body.slot !== undefined ||
			body.gift !== undefined ||
			body.participants !== undefined;
		if (
			pricingTouched &&
			!statusChangedToAwaiting &&
			!statusChangedToConfirmed &&
			next.payment_status !== 'paid' &&
			next.status !== 'confirmed'
		) {
			const priced = priceFor({ ...next, ...data });
			const participants = Math.max(1, Math.floor(Number(data.participants ?? next.participants) || 1));
			data.base_price_cents = priced.basePriceCents;
			data.slot_surcharge_cents = priced.slotSurchargeCents;
			data.unit_price_cents = priced.unitPriceCents;
			data.amount_cents = priced.unitPriceCents * participants;
		}

		if (data.date && current.date !== data.date) data.reminder_sent_at = '';
		if (data.gift === true && !current.gift) data.reminder_sent_at = '';

		const record = await pbUpdate('appointments', params.id, data);
		let finalRecord = record;
		if (statusChangedToAwaiting) {
			const mail = await sendPaymentRequestEmail(record);
			if (mail?.record) finalRecord = mail.record;
		} else if (statusChangedToReschedule) {
			const mail = await sendAppointmentEmail('reschedule', record);
			return json({
				ok: true,
				record,
				mailSent: Boolean(mail?.sent),
				mailError: mail?.sent ? '' : mail?.error || mail?.reason || 'envoi impossible'
			});
		} else {
			notifyAppointmentChange(current, record);
		}
		return json({ ok: true, record: finalRecord });
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE({ params }) {
	try {
		await pbDelete('appointments', params.id);
		return json({ ok: true });
	} catch (error) {
		return apiError(error);
	}
}
