import { error } from '@sveltejs/kit';
import { getPage } from '$server/content.js';
import { assertNavRouteAllowed } from '$server/nav-guard.js';

export async function load({ params, url, cookies }) {
	await assertNavRouteAllowed({ url, cookies });
	const page = await getPage(params.slug);
	if (!page) throw error(404, 'Page introuvable');
	return { page };
}
