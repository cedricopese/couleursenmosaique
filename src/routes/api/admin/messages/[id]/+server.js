import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbDelete, pbUpdate } from '$server/pb.js';

const STATUSES = ['new', 'read', 'replied', 'archived'];

export async function PATCH({ params, request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });
		const data = {};
		if (body.status !== undefined) {
			if (!STATUSES.includes(body.status)) {
				return json({ message: 'Statut invalide.' }, { status: 400 });
			}
			data.status = body.status;
		}
		if (!Object.keys(data).length) {
			return json({ message: 'Aucune modification.' }, { status: 400 });
		}
		const record = await pbUpdate('contact_messages', params.id, data);
		return json({ ok: true, record });
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE({ params }) {
	try {
		await pbDelete('contact_messages', params.id);
		return json({ ok: true });
	} catch (error) {
		return apiError(error);
	}
}
