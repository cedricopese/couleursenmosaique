import { json } from '@sveltejs/kit';
import { pbCreate, pbList, pbUpdate } from '$server/pb.js';
import { apiError } from '$server/api.js';
import { invalidateContentCache } from '$server/content.js';
import { normalizePaymentConfig } from '$server/payments.js';

export async function PATCH({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });

		const rows = await pbList('site_data', {
			perPage: 1,
			filter: 'key = "payment"'
		});
		const row = rows.items?.[0] || null;
		const current = row?.published && typeof row.published === 'object' ? row.published : {};
		const updates = { ...current };

		if (body.refund_days !== undefined) {
			const days = Math.floor(Number(body.refund_days));
			if (!Number.isFinite(days) || days < 0 || days > 365) {
				return json(
					{ message: 'Le délai de remboursement doit être compris entre 0 et 365 jours.' },
					{ status: 400 }
				);
			}
			updates.refund_days = days;
		}
		if (body.gift_refund_days !== undefined) {
			const days = Math.floor(Number(body.gift_refund_days));
			if (!Number.isFinite(days) || days < 0 || days > 365) {
				return json(
					{ message: 'Le délai de remboursement du bon cadeau doit être compris entre 0 et 365 jours.' },
					{ status: 400 }
				);
			}
			updates.gift_refund_days = days;
		}

		const payment = normalizePaymentConfig(updates);
		if (row) {
			await pbUpdate('site_data', row.id, { key: 'payment', published: payment });
		} else {
			await pbCreate('site_data', { key: 'payment', published: payment });
		}
		invalidateContentCache();
		return json({ ok: true, payment });
	} catch (error) {
		return apiError(error);
	}
}
