import { json } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { processScheduledReplies } from '$server/mail.js';
import { processScheduledWelcomeEmails } from '$server/member-welcome.js';

function secretMatches(provided) {
	const expected = String(env.CRON_SECRET || '');
	const given = String(provided || '');
	if (!expected || !given) return false;
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	if (a.length !== b.length) return false;
	return timingSafeEqual(a, b);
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
		const dryRun = url.searchParams.get('dryRun') === '1';
		const result = await processScheduledReplies({ dryRun });
		let welcome = null;
		try {
			welcome = await processScheduledWelcomeEmails({ dryRun });
		} catch (error) {
			console.warn(
				'[comptes] envois de bienvenue programmés indisponibles :',
				error?.message || error
			);
			welcome = { ok: false, error: error?.message || String(error) };
		}
		return json({ ...result, welcome });
	} catch (error) {
		console.error('[mail] envois programmés :', error?.message || error);
		return json({ message: "Erreur lors de l'envoi des réponses programmées." }, { status: 500 });
	}
}

export const GET = run;
export const POST = run;
