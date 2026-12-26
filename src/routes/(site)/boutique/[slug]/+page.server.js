import { error } from '@sveltejs/kit';
import { getShopProductBySlug } from '$server/shop.js';
import { assertNavRouteAllowed } from '$server/nav-guard.js';
import { productImageUrls } from '$lib/shop/product-images.js';

export async function load({ params, url, cookies }) {
	await assertNavRouteAllowed({ url, cookies });
	const slug = decodeURIComponent(String(params.slug || '')).trim();
	const row = await getShopProductBySlug(slug).catch(() => null);
	if (!row || row.active === false) throw error(404, 'Produit introuvable.');
	const gallery = productImageUrls(row);
	return {
		product: {
			id: row.id,
			title: row.title || '',
			slug: row.slug || slug,
			description: row.description || '',
			price_cents: Math.max(0, Math.round(Number(row.price_cents) || 0)),
			currency: row.currency || 'eur',
			image_url: gallery[0] || '',
			images: gallery.slice(1),
			hover_slideshow: row.hover_slideshow === true,
			active: row.active !== false
		}
	};
}
