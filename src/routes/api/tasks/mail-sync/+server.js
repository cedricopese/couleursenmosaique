import { json } from '@sveltejs/kit';
import { timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { syncMailbox } from '$server/mail.js';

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
		const result = await syncMailbox();
		return json({ ok: true, syncedAt: new Date().toISOString(), ...result });
	} catch (error) {
		console.error('[mail] synchronisation IMAP :', error?.message || error);
		return json({ message: 'Erreur lors de la synchronisation IMAP.' }, { status: 500 });
	}
}

export const GET = run;
export const POST = run;
