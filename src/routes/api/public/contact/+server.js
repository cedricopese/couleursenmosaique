import { json } from '@sveltejs/kit';
import { pbCreate, pbList } from '$server/pb.js';
import { clientIp } from '$server/auth.js';
import { apiError } from '$server/api.js';
import {
	checkContactDuplicate,
	checkContactRateLimits,
	verifyContactFormToken,
	verifyTurnstile
} from '$server/contact-guard.js';
import { sendContactNotification } from '$server/email.js';
import { scheduleAppointmentAiReview } from '$server/ai.js';
import { importFormSubmission } from '$server/mail.js';
import { getSiteSettings } from '$server/content.js';
import {
	computeRefundDeadline,
	generatePaymentToken,
	getPaymentConfig,
	parisTodayIso
} from '$server/payments.js';
import {
	appointmentSlotId,
	getActiveCourses,
	getCourse,
	getSlotById,
	isSlotAllowedForCourse,
	legacySlotValue,
	normalizeCatalog,
	resolveBookingPrice
} from '$lib/catalog.js';

function clean(value, max = 500) {
	return String(value ?? '').trim().slice(0, max);
}

function isEmail(value) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function todayIso() {
	const d = new Date();
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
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

export async function POST({ request, getClientAddress }) {
	try {
		const ip = clientIp(request, getClientAddress);
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });
		if (body.website) return json({ ok: true });

		const name = clean(body.name, 150);
		const firstname = clean(body.firstname, 150);
		const email = clean(body.email, 200);
		const phone = clean(body.phone, 60);
		const subject = clean(body.subject, 200) || 'Message depuis le site';
		const message = clean(body.message, 6000);
		const source = clean(body.source, 40) || 'contact';

		if (!name || !firstname || !email || !phone) {
			return json(
				{ message: 'Merci de renseigner votre nom, prénom, e-mail et téléphone.' },
				{ status: 400 }
			);
		}
		if (!isEmail(email)) {
			return json({ message: 'Adresse e-mail invalide.' }, { status: 400 });
		}

		const isBooking =
			source === 'reservation' ||
			source === 'contact_booking' ||
			subject === 'Réserver un cours' ||
			subject === 'Réservation de cours';

		if (!isBooking && !message) {
			return json({ message: 'Merci de rédiger votre message.' }, { status: 400 });
		}

		// 1) Time-trap : jeton signé généré à l'affichage du formulaire.
		const tokenCheck = verifyContactFormToken(body.formToken);
		if (!tokenCheck.ok) {
			return json(
				{
					message:
						tokenCheck.reason === 'too_fast'
							? 'Merci de patienter quelques secondes avant l’envoi.'
							: 'Session de formulaire expirée. Merci de recharger la page.'
				},
				{ status: 400 }
			);
		}

		// 2) Limitation de débit persistante (IP, e-mail et globale).
		const rate = await checkContactRateLimits({ ip, email });
		if (!rate.allowed) {
			return json(
				{ message: 'Trop de demandes envoyées. Merci de réessayer plus tard.' },
				{ status: 429 }
			);
		}

		// 3) Anti-doublon : même demande (e-mail + objet + message) pendant 10 min.
		const duplicate = await checkContactDuplicate({ email, subject, message });
		if (duplicate.duplicate) return json({ ok: true });

		// 4) Cloudflare Turnstile (si configuré).
		const captcha = await verifyTurnstile(body.turnstileToken, ip);
		if (!captcha.ok) {
			return json(
				{ message: 'La vérification anti-spam a échoué. Merci de réessayer.' },
				{ status: 400 }
			);
		}

		const settings = await getSiteSettings();
		const catalog = normalizeCatalog(settings?.catalog);
		const maxParticipants = Math.max(
			1,
			Number(settings?.reservation?.max_participants || 5) || 5
		);

		let booking = null;
		if (isBooking) {
			const gift = Boolean(body.gift);
			const date = clean(body.date, 10);
			const slot = clean(body.slot, 80);
			const activeCourses = getActiveCourses(catalog);
			const requestedCourse = clean(body.course, 120);
			const courseEntry = requestedCourse
				? getCourse(catalog, requestedCourse)
				: activeCourses[0] || null;
			if (!courseEntry || courseEntry.active === false) {
				return json({ message: 'Merci de choisir un cours valide.' }, { status: 400 });
			}
			const course = courseEntry.label;
			const participants = Math.max(1, Math.floor(Number(body.participants) || 1));
			const recipientName = clean(body.recipient_name, 150);
			const recipientFirstname = clean(body.recipient_firstname, 150);
			const recipientEmail = clean(body.recipient_email, 200);
			const recipientPhone = clean(body.recipient_phone, 60);
			const notifyRecipient = gift && Boolean(body.notify_recipient);
			const recipientNotifyDate = notifyRecipient ? clean(body.recipient_notify_date, 10) : '';

			if (participants > maxParticipants) {
				return json(
					{ message: `Maximum ${maxParticipants} personnes par atelier.` },
					{ status: 400 }
				);
			}

			if (gift) {
				if (!recipientName || !recipientFirstname || !recipientEmail || !recipientPhone) {
					return json(
						{ message: 'Merci de renseigner le nom, prénom, e-mail et téléphone du destinataire du cadeau.' },
						{ status: 400 }
					);
				}
				if (!isEmail(recipientEmail)) {
					return json({ message: 'Adresse e-mail du destinataire invalide.' }, { status: 400 });
				}
				if (notifyRecipient) {
					if (!isDateString(recipientNotifyDate) || recipientNotifyDate < todayIso()) {
						return json(
							{ message: "Merci de choisir une date valide pour informer le destinataire." },
							{ status: 400 }
						);
					}
				}
			} else {
				if (!isDateString(date) || date < todayIso()) {
					return json({ message: 'Merci de choisir une date valide à venir.' }, { status: 400 });
				}
				const slotEntry = slot ? getSlotById(catalog, slot) : null;
				if (
					!slotEntry ||
					slotEntry.active === false ||
					!isSlotAllowedForCourse(catalog, course, slot)
				) {
					return json({ message: 'Merci de choisir un créneau valide pour ce cours.' }, { status: 400 });
				}

				// Vérifie la capacité du créneau (maximum de personnes par atelier).
				const existing = await pbList('appointments', { perPage: 500, sort: 'date' });
				const taken = existing.items
					.filter(
						(item) =>
							String(item.date || '').slice(0, 10) === date &&
							appointmentSlotId(item) === slot &&
							!item.gift &&
							(item.status === 'pending' ||
								item.status === 'awaiting_payment' ||
								item.status === 'confirmed')
					)
					.reduce((sum, item) => sum + Number(item.participants || 1), 0);

				if (taken + participants > maxParticipants) {
					return json(
						{
							message:
								'Ce créneau est déjà complet ou ne dispose pas d’assez de places. Merci de choisir une autre date ou un autre créneau.'
						},
						{ status: 409 }
					);
				}
			}

			const paymentConfig = getPaymentConfig(settings);
			const priced = resolveBookingPrice(catalog, {
				course,
				slot: gift ? '' : slot,
				gift,
				fallbackCoursePriceCents: paymentConfig.price_cents
			});
			const refundDeadline = gift
				? ''
				: computeRefundDeadline({ gift: false, date }, paymentConfig);

			booking = {
				gift,
				date: gift ? '' : date,
				slot: gift ? '' : slot,
				slot_key: gift ? '' : slot,
				course,
				participants,
				recipient_name: recipientName,
				recipient_firstname: recipientFirstname,
				recipient_email: recipientEmail,
				recipient_phone: recipientPhone,
				notify_recipient: notifyRecipient,
				recipient_notify_date: recipientNotifyDate,
				reference: gift ? makeGiftReference() : makeReference(date),
				base_price_cents: priced.basePriceCents,
				slot_surcharge_cents: priced.slotSurchargeCents,
				unit_price_cents: priced.unitPriceCents,
				amount_cents: priced.unitPriceCents * participants,
				currency: paymentConfig.currency,
				refund_deadline: refundDeadline,
				payment_token: generatePaymentToken()
			};
		}

		const sourceValue = source === 'reservation' ? 'reservation' : 'contact';
		const messageRecord = await pbCreate('contact_messages', {
			name,
			firstname,
			email,
			phone,
			subject,
			message: message || 'Demande de réservation de cours',
			status: 'new',
			source: sourceValue
		});

		let appointment = null;
		if (booking) {
			const appointmentData = {
				reference: booking.reference,
				name,
				firstname,
				email,
				phone,
				course: booking.course,
				participants: booking.participants,
				message: message || '',
				status: 'pending',
				source: sourceValue,
				contact_message: messageRecord.id,
				gift: booking.gift,
				recipient_name: booking.gift ? booking.recipient_name : '',
				recipient_firstname: booking.gift ? booking.recipient_firstname : '',
				recipient_email: booking.gift ? booking.recipient_email : '',
				recipient_phone: booking.gift ? booking.recipient_phone : '',
				notify_recipient: booking.gift ? booking.notify_recipient : false,
				recipient_notify_date: booking.gift ? booking.recipient_notify_date : '',
				payment_status: 'unpaid',
				base_price_cents: booking.base_price_cents,
				slot_surcharge_cents: booking.slot_surcharge_cents,
				unit_price_cents: booking.unit_price_cents,
				amount_cents: booking.amount_cents,
				currency: booking.currency,
				refund_deadline: booking.refund_deadline,
				payment_token: booking.payment_token
			};
			if (!booking.gift) {
				appointmentData.date = `${booking.date} 00:00:00.000Z`;
				appointmentData.slot_key = booking.slot;
				appointmentData.slot = legacySlotValue(booking.slot);
			}
			appointment = await pbCreate('appointments', appointmentData);
		}

		sendContactNotification({
			name,
			firstname,
			email,
			phone,
			subject,
			message: message || 'Demande de réservation de cours',
			appointment: booking
				? {
						...booking,
						email,
						phone,
						status: 'pending',
						payment_status: 'unpaid'
					}
				: null
		}).catch(() => {});

		try {
			await importFormSubmission({ contactMessage: messageRecord, appointment });
		} catch (error) {
			console.warn('[mail] import du message de formulaire impossible :', error?.message || error);
		}

		if (appointment?.id) scheduleAppointmentAiReview(appointment.id);

		return json({
			ok: true,
			reference: booking?.reference || '',
			appointment: appointment
				? { id: appointment.id, reference: appointment.reference, status: appointment.status }
				: null
		});
	} catch (error) {
		return apiError(error);
	}
}
