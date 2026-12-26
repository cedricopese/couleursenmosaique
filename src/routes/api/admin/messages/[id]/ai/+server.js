import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbGetOne } from '$server/pb.js';
import { generateContactReply, sendContactReplyToVisitor } from '$server/ai.js';

export async function POST({ params, request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const action = String(body.action || 'draft').trim();
		if (action === 'draft') {
			const message = await pbGetOne('contact_messages', params.id).catch((error) => {
				if (error?.status === 404) return null;
				throw error;
			});
			if (!message) return json({ message: 'Message introuvable.' }, { status: 404 });
			const promptInfo = String(body.promptInfo ?? body.prompt_info ?? '').trim();
			const draft = await generateContactReply(message, { promptInfo });
			return json({ ok: true, ...draft });
		}
		if (action === 'reply') {
			const result = await sendContactReplyToVisitor({
				messageId: params.id,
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
