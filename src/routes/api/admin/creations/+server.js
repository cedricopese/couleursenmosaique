import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbList, pbRequest } from '$server/pb.js';

const MAX_SIZE = 20 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

function isEmail(value) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

export async function GET() {
	try {
		const data = await pbList('client_creations', { perPage: 500, sort: '-created' });
		return json({ items: data.items || [] });
	} catch (error) {
		return apiError(error);
	}
}

export async function POST({ request }) {
	try {
		const form = await request.formData();
		const email = String(form.get('email') || '').trim().toLowerCase();
		const title = String(form.get('title') || '').trim().slice(0, 300);
		const description = String(form.get('description') || '').trim().slice(0, 5000);
		if (!isEmail(email)) return json({ message: 'Adresse e-mail invalide.' }, { status: 400 });
		if (!title) return json({ message: 'Le titre est obligatoire.' }, { status: 400 });

		const data = new FormData();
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

		const record = await pbRequest('/api/collections/client_creations/records', {
			method: 'POST',
			formData: data
		});
		return json({ record }, { status: 201 });
	} catch (error) {
		return apiError(error);
	}
}
