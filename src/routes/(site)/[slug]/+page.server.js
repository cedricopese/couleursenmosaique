import { error } from '@sveltejs/kit';
import { getPage } from '$server/content.js';

export async function load({ params }) {
	const page = await getPage(params.slug);
	if (!page) throw error(404, 'Page introuvable');
	return { page };
}
