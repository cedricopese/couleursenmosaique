import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { isStripeConfigured } from '$server/payments.js';
import { createShopProduct, listShopProducts } from '$server/shop.js';

export async function GET() {
	try {
		const products = await listShopProducts();
		return json({ ok: true, products, stripeReady: isStripeConfigured() });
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
		const result = await createShopProduct(body);
		return json({ ok: true, ...result }, { status: 201 });
	} catch (error) {
		return apiError(error);
	}
}
