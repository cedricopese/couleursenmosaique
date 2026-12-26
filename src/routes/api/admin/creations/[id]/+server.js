import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbDelete, pbRequest } from '$server/pb.js';

const MAX_SIZE = 20 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

function isEmail(value) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

export async function PATCH({ params, request }) {
	try {
		const contentType = request.headers.get('content-type') || '';
		let data;
		if (contentType.includes('multipart/form-data')) {
			const form = await request.formData();
			const email = String(form.get('email') || '').trim().toLowerCase();
			const title = String(form.get('title') || '').trim().slice(0, 300);
			const description = String(form.get('description') || '').trim().slice(0, 5000);
			if (!isEmail(email)) return json({ message: 'Adresse e-mail invalide.' }, { status: 400 });
			if (!title) return json({ message: 'Le titre est obligatoire.' }, { status: 400 });
			data = new FormData();
			data.append('email', email);
			data.append('title', title);
			data.append('description', description);
			const image = form.get('image');
			if (image instanceof File && image.size > 0) {
				if (!ALLOWED.includes(image.type)) {
					return json({ message: 'Format d’image non accepté.' }, { status: 400 });
				}
				if (image.size > MAX_SIZE) {
					return json({ message: 'L’image dépasse 20 Mo.' }, { status: 413 });
				}
				data.append('image', image, image.name);
			}
		} else {
			const body = await request.json().catch(() => null);
			if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });
			const email = String(body.email || '').trim().toLowerCase();
			const title = String(body.title || '').trim().slice(0, 300);
			if (!isEmail(email)) return json({ message: 'Adresse e-mail invalide.' }, { status: 400 });
			if (!title) return json({ message: 'Le titre est obligatoire.' }, { status: 400 });
			data = {
				email,
				title,
				description: String(body.description || '').trim().slice(0, 5000)
			};
		}

		const record = await pbRequest(`/api/collections/client_creations/records/${params.id}`, {
			method: 'PATCH',
			body: data instanceof FormData ? undefined : data,
			formData: data instanceof FormData ? data : null
		});
		return json({ ok: true, record });
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE({ params }) {
	try {
		await pbDelete('client_creations', params.id);
		return json({ ok: true });
	} catch (error) {
		return apiError(error);
	}
}
