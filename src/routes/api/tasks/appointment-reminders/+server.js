import { json } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { pbList, pbUpdate } from '$server/pb.js';
import { sendAppointmentReminder, sendGiftNotification } from '$server/email.js';

function secretMatches(provided) {
	const expected = String(env.CRON_SECRET || '');
	const given = String(provided || '');
	if (!expected || !given) return false;
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	if (a.length !== b.length) return false;
	return timingSafeEqual(a, b);
}

function parisToday() {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Paris',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date());
}

function addDays(isoDate, days) {
	const d = new Date(`${isoDate}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}

function providedSecret(request, url) {
	const auth = request.headers.get('authorization') || '';
	if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
	return request.headers.get('x-cron-secret') || url.searchParams.get('secret') || '';
}

async function run({ request, url }) {
	try {
		if (!env.CRON_SECRET) {
			return json({ message: 'CRON_SECRET non configuré.' }, { status: 503 });
		}
		if (!secretMatches(providedSecret(request, url))) {
			return json({ message: 'Accès refusé.' }, { status: 401 });
		}

		const today = parisToday();
		const tomorrow = addDays(today, 1);
		const list = await pbList('appointments', {
			perPage: 500,
			sort: 'date',
			filter: 'status = "confirmed"'
		});
		const allConfirmed = list.items || [];
		const candidates = allConfirmed.filter(
			(item) =>
				!item.gift &&
				String(item.date || '').slice(0, 10) === tomorrow &&
				!String(item.reminder_sent_at || '').trim() &&
				String(item.email || '').trim()
		);
		const giftCandidates = allConfirmed.filter((item) => {
			if (!item.gift || !item.notify_recipient) return false;
			if (String(item.recipient_notified_at || '').trim()) return false;
			if (String(item.payment_status || '') === 'unpaid') return false;
			if (!String(item.recipient_email || '').trim()) return false;
			const due = String(item.recipient_notify_date || '').slice(0, 10);
			return !due || due <= today;
		});

		if (url.searchParams.get('dryRun') === '1') {
			return json({
				ok: true,
				dryRun: true,
				date: tomorrow,
				confirmed: allConfirmed.length,
				candidates: candidates.length,
				ids: candidates.map((item) => item.id),
				giftCandidates: giftCandidates.length,
				giftIds: giftCandidates.map((item) => item.id)
			});
		}

		const sentIds = [];
		const failed = [];
		for (const item of candidates) {
			const result = await sendAppointmentReminder(item);
			if (!result?.sent) {
				failed.push({ id: item.id, error: result?.error || 'envoi impossible' });
				continue;
			}
			try {
				await pbUpdate('appointments', item.id, { reminder_sent_at: new Date().toISOString() });
				sentIds.push(item.id);
			} catch (error) {
				failed.push({ id: item.id, error: `rappel envoyé mais non marqué : ${error?.message || error}` });
			}
		}

		const giftSentIds = [];
		const giftFailed = [];
		for (const item of giftCandidates) {
			const result = await sendGiftNotification(item);
			if (!result?.sent) {
				giftFailed.push({ id: item.id, error: result?.error || 'envoi impossible' });
				continue;
			}
			try {
				await pbUpdate('appointments', item.id, {
					recipient_notified_at: new Date().toISOString()
				});
				giftSentIds.push(item.id);
			} catch (error) {
				giftFailed.push({
					id: item.id,
					error: `notification cadeau envoyée mais non marquée : ${error?.message || error}`
				});
			}
		}

		return json({
			ok: true,
			date: tomorrow,
			confirmed: allConfirmed.length,
			candidates: candidates.length,
			sent: sentIds.length,
			ids: sentIds,
			failed,
			giftCandidates: giftCandidates.length,
			giftSent: giftSentIds.length,
			giftIds: giftSentIds,
			giftFailed
		});
	} catch (error) {
		console.error('[mail] rappels :', error?.message || error);
		return json({ message: 'Erreur lors de l’envoi des rappels.' }, { status: 500 });
	}
}

export const GET = run;
export const POST = run;
