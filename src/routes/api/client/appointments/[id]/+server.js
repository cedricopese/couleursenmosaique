import { json } from '@sveltejs/kit';
import { pbGetOne, pbList, pbUpdate } from '$server/pb.js';
import { clientIp, rateLimit } from '$server/auth.js';
import { getSiteSettings } from '$server/content.js';
import { buildAppointmentChanges, sendAppointmentEmail } from '$server/email.js';
import { computeRefundDeadline, getPaymentConfig } from '$server/payments.js';
import {
	appointmentSlotId,
	getCourse,
	getSlotById,
	isSlotAllowedForCourse,
	legacySlotValue,
	normalizeCatalog
} from '$lib/catalog.js';

function clean(value, max = 500) {
	return String(value ?? '').trim().slice(0, max);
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

export async function PATCH({ params, request, locals, getClientAddress }) {
	try {
		const client = locals.client;
		if (!client?.email) return json({ message: 'Authentification requise.' }, { status: 401 });

		const ip = clientIp(request, getClientAddress);
		const limit = rateLimit(`client-edit:${client.email}:${ip}`, 60, 10 * 60 * 1000);
		if (!limit.allowed) {
			return json({ message: 'Trop de modifications. Réessayez plus tard.' }, { status: 429 });
		}

		const current = await pbGetOne('appointments', params.id);
		if (!current) return json({ message: 'Rendez-vous introuvable.' }, { status: 404 });
		if (String(current.email || '').trim().toLowerCase() !== client.email) {
			return json({ message: 'Rendez-vous introuvable.' }, { status: 404 });
		}
		if (current.status !== 'confirmed') {
			return json(
				{ message: 'Seuls les rendez-vous confirmés peuvent être modifiés depuis cet espace.' },
				{ status: 403 }
			);
		}
		if (current.gift) {
			return json(
				{ message: 'Les bons cadeaux ne peuvent pas être modifiés depuis cet espace.' },
				{ status: 403 }
			);
		}

		const currentDay = String(current.date || '').slice(0, 10);
		if (currentDay < todayIso()) {
			return json({ message: 'Ce rendez-vous est passé et ne peut plus être modifié.' }, { status: 403 });
		}

		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });

		const date = clean(body.date, 10);
		const slot = clean(body.slot, 80);
		const course = clean(body.course, 120) || String(current.course || '').trim();
		const participants = Math.max(1, Math.floor(Number(body.participants) || 1));

		if (!isDateString(date) || date < todayIso()) {
			return json({ message: 'Merci de choisir une date valide à venir.' }, { status: 400 });
		}
		if (!course) {
			return json({ message: 'Merci de choisir un cours.' }, { status: 400 });
		}

		const settings = await getSiteSettings();
		const catalog = normalizeCatalog(settings.catalog);
		const currentCourse = String(current.course || '').trim();
		const courseEntry = getCourse(catalog, course);
		const courseLabel =
			courseEntry?.label || (course === currentCourse ? currentCourse : '');
		if (!courseLabel) {
			return json({ message: 'Merci de choisir un cours valide.' }, { status: 400 });
		}
		const currentSlot = appointmentSlotId(current);
		const slotEntry = slot ? getSlotById(catalog, slot) : null;
		if (!slotEntry || (slotEntry.active === false && slot !== currentSlot)) {
			return json({ message: 'Merci de choisir un créneau valide.' }, { status: 400 });
		}
		const pairUnchanged = slot === currentSlot && courseLabel === currentCourse;
		if (!isSlotAllowedForCourse(catalog, courseLabel, slot) && !pairUnchanged) {
			return json(
				{ message: 'Ce créneau n’est pas proposé pour ce cours.' },
				{ status: 400 }
			);
		}

		const maxParticipants = Math.max(
			1,
			Number(settings?.reservation?.max_participants || 5) || 5
		);
		if (participants > maxParticipants) {
			return json({ message: `Maximum ${maxParticipants} personnes par atelier.` }, { status: 400 });
		}

		// Vérifie la capacité du créneau en excluant ce rendez-vous.
		const all = await pbList('appointments', { perPage: 500, sort: 'date' });
		const taken = (all.items || [])
			.filter(
				(item) =>
					item.id !== current.id &&
					String(item.date || '').slice(0, 10) === date &&
					appointmentSlotId(item) === slot &&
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

		const pbDate = `${date} 00:00:00.000Z`;
		const next = {
			...current,
			date: pbDate,
			slot,
			slot_key: slot,
			course: courseLabel,
			participants
		};
		const changes = buildAppointmentChanges(current, next);
		if (!changes.length) {
			return json({ ok: true, changed: false, record: current });
		}

		const data = {
			date: pbDate,
			slot: legacySlotValue(slot),
			slot_key: slot,
			course: courseLabel,
			participants
		};
		if (currentDay !== date) {
			data.reminder_sent_at = '';
			data.refund_deadline = computeRefundDeadline(
				{ ...current, date: pbDate, gift: false },
				getPaymentConfig(settings)
			);
		}
		const record = await pbUpdate('appointments', current.id, data);
		const sentChanges = buildAppointmentChanges(current, record);
		if (sentChanges.length) {
			sendAppointmentEmail('updated', record, sentChanges).catch(() => {});
		}
		return json({ ok: true, changed: true, record });
	} catch (error) {
		console.error('[client] modification rendez-vous impossible :', error?.message || error);
		return json({ message: 'Modification impossible pour le moment.' }, { status: 500 });
	}
}
