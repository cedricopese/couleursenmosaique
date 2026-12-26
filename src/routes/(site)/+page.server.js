import { getPage } from '$server/content.js';
import { assertNavRouteAllowed } from '$server/nav-guard.js';

export async function load({ url, cookies }) {
	await assertNavRouteAllowed({ url, cookies });
	const page = await getPage('atelier');
	return { page };
}
