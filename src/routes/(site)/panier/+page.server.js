import { assertNavRouteAllowed } from '$server/nav-guard.js';

export async function load({ url, cookies }) {
	await assertNavRouteAllowed({ url, cookies });
	return {};
}
