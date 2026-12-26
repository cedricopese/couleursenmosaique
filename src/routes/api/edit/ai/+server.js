import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	clearEditorAiHistory,
	getEditorAiHistory,
	runEditorAi
} from '$server/edit-ai.js';

export async function GET() {
	try {
		return json(await getEditorAiHistory());
	} catch (error) {
		return apiError(error);
	}
}

export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const result = await runEditorAi({
			message: body.message,
			history: body.history,
			slug: body.slug
		});
		return json(result);
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE() {
	try {
		return json(await clearEditorAiHistory());
	} catch (error) {
		return apiError(error);
	}
}
