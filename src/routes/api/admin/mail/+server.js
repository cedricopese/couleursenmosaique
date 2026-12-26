import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	cancelScheduledReply,
	deleteThread,
	ensureThreadForRecord,
	generateThreadDraftByThread,
	markThreadRead,
	scheduleThreadReply,
	sendThreadReply,
	syncMailbox
} from '$server/mail.js';

async function resolveThread(body) {
	if (body?.threadId) return String(body.threadId);
	const type = String(body?.recordType || body?.type || '').trim();
	const recordId = String(body?.recordId || body?.id || '').trim();
	if (!type || !recordId) return null;
	const thread = await ensureThreadForRecord(type, recordId);
	return thread?.id || null;
}

export async function POST({ request, locals }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const action = String(body.action || '').trim();

		if (action === 'sync') {
			const result = await syncMailbox();
			return json({ ok: true, ...result });
		}
		if (action === 'mark_read') {
			const threadId = String(body.threadId || '').trim();
			if (!threadId) return json({ message: 'Fil introuvable.' }, { status: 404 });
			const result = await markThreadRead(threadId, body.read !== false);
			return json(result);
		}
		if (action === 'delete_thread') {
			const threadId = String(body.threadId || '').trim();
			if (!threadId) return json({ message: 'Fil introuvable.' }, { status: 404 });
			return json(await deleteThread(threadId));
		}
		if (action === 'draft') {
			const threadId = await resolveThread(body);
			if (!threadId) return json({ message: 'Fil introuvable.' }, { status: 404 });
			const promptInfo = String(body.promptInfo ?? body.prompt_info ?? '').trim();
			const draft = await generateThreadDraftByThread(threadId, { promptInfo });
			return json({ ok: true, ...draft });
		}
		if (action === 'send') {
			const threadId = await resolveThread(body);
			if (!threadId) return json({ message: 'Fil introuvable.' }, { status: 404 });
			const result = await sendThreadReply({
				threadId,
				subject: body.subject,
				body: body.body
			});
			return json(result);
		}
		if (action === 'schedule') {
			const threadId = await resolveThread(body);
			if (!threadId) return json({ message: 'Fil introuvable.' }, { status: 404 });
			const result = await scheduleThreadReply({
				threadId,
				subject: body.subject,
				body: body.body,
				sendAt: body.sendAt ?? body.send_at,
				createdBy: locals?.user?.email || ''
			});
			return json({ ok: true, ...result });
		}
		if (action === 'cancel_scheduled') {
			const id = String(body.id || body.scheduledId || '').trim();
			const result = await cancelScheduledReply(id);
			return json(result);
		}
		return json({ message: 'Action invalide.' }, { status: 400 });
	} catch (error) {
		return apiError(error);
	}
}
