import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { removeSavedTheme } from '$server/content.js';

export async function DELETE({ params }) {
	try {
		await removeSavedTheme(params.id);
		return json({ ok: true });
	} catch (error) {
		return apiError(error);
	}
}
