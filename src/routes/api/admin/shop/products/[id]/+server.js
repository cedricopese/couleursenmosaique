import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { deleteShopProduct, updateShopProduct } from '$server/shop.js';

export async function PATCH({ params, request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const result = await updateShopProduct(params.id, body);
		return json({ ok: true, ...result });
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE({ params }) {
	try {
		const result = await deleteShopProduct(params.id);
		return json({ ok: true, ...result });
	} catch (error) {
		return apiError(error);
	}
}
