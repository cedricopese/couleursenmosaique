import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	createMediaFolder,
	deleteMediaFolder,
	getMediaFolders,
	updateMediaFolder
} from '$server/media-folders.js';

export async function GET() {
	try {
		const folders = await getMediaFolders();
		return json({ ok: true, folders });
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
		const result = await createMediaFolder({
			name: body.name,
			parent_id: body.parent_id || body.parentId || ''
		});
		return json({ ok: true, ...result }, { status: 201 });
	} catch (error) {
		return apiError(error);
	}
}

export async function PATCH({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object' || !body.id) {
			return json({ message: 'Dossier introuvable.' }, { status: 400 });
		}
		const result = await updateMediaFolder({
			id: body.id,
			name: body.name,
			parent_id: body.parent_id ?? body.parentId
		});
		return json({ ok: true, ...result });
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE({ request }) {
	try {
		const body = await request.json().catch(() => null);
		const url = new URL(request.url);
		const id = body?.id || url.searchParams.get('id') || '';
		if (!id) return json({ message: 'Dossier introuvable.' }, { status: 400 });
		const deleteImages = Boolean(body?.delete_images ?? url.searchParams.get('delete_images') === '1');
		const result = await deleteMediaFolder({ id, delete_images: deleteImages });
		return json({ ok: true, ...result });
	} catch (error) {
		return apiError(error);
	}
}
