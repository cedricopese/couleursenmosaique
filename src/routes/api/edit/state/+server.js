import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { getEditorState } from '$server/content.js';

export async function GET({ url }) {
	try {
		const slug = String(url.searchParams.get('slug') || 'atelier').trim();
		if (!/^[a-z0-9-]+$/i.test(slug)) {
			return json({ message: 'Page invalide.' }, { status: 400 });
		}
		const state = await getEditorState(slug);
		return json(state);
	} catch (error) {
		return apiError(error);
	}
}
