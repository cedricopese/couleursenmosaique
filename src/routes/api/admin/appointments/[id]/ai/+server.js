import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	evaluateAppointmentWithAi,
	validateAiRefusal,
	validateAiReschedule
} from '$server/ai.js';

export async function POST({ params, request }) {
	try {
		const body = await request.json().catch(() => null);
		const action = String(body?.action || 'analyze').trim();
		if (action === 'analyze') {
			const result = await evaluateAppointmentWithAi(params.id, { force: true });
			return json({ ok: true, ...result });
		}
		if (action === 'validate_refusal') {
			return json(await validateAiRefusal(params.id));
		}
		if (action === 'validate_reschedule') {
			return json(await validateAiReschedule(params.id));
		}
		return json({ message: 'Action invalide.' }, { status: 400 });
	} catch (error) {
		return apiError(error);
	}
}
