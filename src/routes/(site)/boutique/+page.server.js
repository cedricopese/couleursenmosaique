import { listShopProducts } from '$server/shop.js';
import { assertNavRouteAllowed } from '$server/nav-guard.js';

export async function load({ url, cookies }) {
	await assertNavRouteAllowed({ url, cookies });
	let products = [];
	try {
		products = await listShopProducts({ activeOnly: true });
	} catch (error) {
		console.warn('[boutique] chargement des produits impossible :', error?.message || error);
	}
	return { products };
}
