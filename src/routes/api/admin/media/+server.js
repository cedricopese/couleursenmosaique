import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbList, pbRequest } from '$server/pb.js';
import { getAchievements } from '$server/achievements.js';
import { getMediaFolders } from '$server/media-folders.js';

const MAX_SIZE = 20 * 1024 * 1024;
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];

export async function GET() {
	try {
		const folders = await getMediaFolders();
		const [data, achievements] = await Promise.all([
			pbList('media', { perPage: 500, sort: '-created' }),
			getAchievements()
		]);
		return json({ items: data.items || [], folders, achievements });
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
		const isImage = file.type.startsWith('image/');
		const isVideo = VIDEO_TYPES.includes(file.type) || file.type.startsWith('video/');
		if (!isImage && !isVideo) {
			return json({ message: 'Seules les images et vidéos sont acceptées.' }, { status: 400 });
		}
		const folders = await getMediaFolders();
		const folderIds = new Set(folders.map((folder) => folder.id));
		const alt = String(form.get('alt') || '').trim().slice(0, 300);
		const name = String(form.get('name') || file.name).trim().slice(0, 200) || file.name;
		const caption = String(form.get('caption') || '').trim().slice(0, 500);
		const requestedFolder = String(form.get('folder') || '').trim().slice(0, 80);
		const folder = folderIds.has(requestedFolder)
			? requestedFolder
			: isVideo
				? 'galeries'
				: 'galeries';

		const data = new FormData();
		data.append('file', file, file.name);
		data.append('name', name);
		data.append('alt', alt || file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '));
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
