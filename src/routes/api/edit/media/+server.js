import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { listMedia } from '$server/content.js';
import { pbRequest } from '$server/pb.js';

export async function GET() {
	try {
		return json({ items: await listMedia() });
	} catch (error) {
		return apiError(error);
	}
}

export async function POST({ request }) {
	try {
		const form = await request.formData();
		const file = form.get('file');
		if (!(file instanceof File)) {
			return json({ message: 'Aucun fichier reçu.' }, { status: 400 });
		}
		if (file.size > 20 * 1024 * 1024) {
			return json({ message: 'Le fichier dépasse 20 Mo.' }, { status: 413 });
		}
		if (!file.type.startsWith('image/')) {
			return json({ message: 'Seules les images sont acceptées.' }, { status: 400 });
		}
		const alt = String(form.get('alt') || '').trim();
		const data = new FormData();
		data.append('file', file, file.name);
		data.append('name', file.name);
		data.append('alt', alt || file.name);
		data.append('caption', alt || '');
		data.append('folder', 'uploads');
		data.append('mime', file.type);
		data.append('size', String(file.size));

		const record = await pbRequest('/api/collections/media/records', {
			method: 'POST',
			formData: data
		});
		return json({ record }, { status: 201 });
	} catch (error) {
		return apiError(error);
	}
}
