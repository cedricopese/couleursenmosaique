import { getPage } from '$server/content.js';

export async function load() {
	const page = await getPage('atelier');
	return { page };
}
