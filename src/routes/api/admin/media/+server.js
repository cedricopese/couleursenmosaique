import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbList, pbRequest } from '$server/pb.js';

const MAX_SIZE = 20 * 1024 * 1024;

export async function GET() {
	try {
		const data = await pbList('media', { perPage: 500, sort: '-created' });
		return json({ items: data.items || [] });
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
		if (file.size > MAX_SIZE) {
			return json({ message: 'Le fichier dépasse 20 Mo.' }, { status: 413 });
		}
		if (!file.type.startsWith('image/')) {
			return json({ message: 'Seules les images sont acceptées.' }, { status: 400 });
		}
		const alt = String(form.get('alt') || '').trim().slice(0, 300);
		const name = String(form.get('name') || file.name).trim().slice(0, 200) || file.name;
		const caption = String(form.get('caption') || '').trim().slice(0, 500);
		const folder = String(form.get('folder') || 'uploads').trim().slice(0, 80) || 'uploads';

		const data = new FormData();
		data.append('file', file, file.name);
		data.append('name', name);
		data.append('alt', alt || file.name);
		data.append('caption', caption || alt);
		data.append('folder', folder);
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
