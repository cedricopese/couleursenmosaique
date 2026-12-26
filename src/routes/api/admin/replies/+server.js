import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	ensureThreadForRecord,
	generateThreadDraftByThread,
	sendThreadReply
} from '$server/mail.js';

async function resolveThread(body) {
	if (body?.threadId) return String(body.threadId);
	const type = String(body?.type || body?.recordType || '').trim();
	const recordId = String(body?.id || body?.recordId || '').trim();
	if (!type || !recordId) return null;
	const thread = await ensureThreadForRecord(type, recordId);
	return thread?.id || null;
}

export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const action = String(body.action || 'draft').trim();
		const threadId = await resolveThread(body);
		if (!threadId) return json({ message: 'Message introuvable.' }, { status: 404 });
		if (action === 'draft') {
			const promptInfo = String(body.promptInfo ?? body.prompt_info ?? '').trim();
			const draft = await generateThreadDraftByThread(threadId, { promptInfo });
			return json({ ok: true, ...draft, threadId });
		}
		if (action === 'send') {
			const result = await sendThreadReply({
				threadId,
				subject: body.subject,
				body: body.body
			});
			return json(result);
		}
		return json({ message: 'Action invalide.' }, { status: 400 });
	} catch (error) {
		return apiError(error);
	}
}
