import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbUpdate, pbDelete } from '$server/pb.js';
import { removeMediaAchievements } from '$server/achievements.js';

const ID_RE = /^[a-z0-9]{10,20}$/i;

function clean(value, max = 300) {
	return String(value ?? '')
		.replace(/\0/g, '')
		.trim()
		.slice(0, max);
}

export async function PATCH({ params, request }) {
	try {
		if (!ID_RE.test(params.id || '')) {
			return json({ message: 'Identifiant invalide.' }, { status: 400 });
		}
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const patch = {};
		if ('name' in body) patch.name = clean(body.name, 200);
		if ('alt' in body) patch.alt = clean(body.alt, 300);
		if ('caption' in body) patch.caption = clean(body.caption, 500);
		if ('folder' in body) patch.folder = clean(body.folder, 80) || 'galeries';
		if (!Object.keys(patch).length) {
			return json({ message: 'Aucune modification.' }, { status: 400 });
		}
		const record = await pbUpdate('media', params.id, patch);
		return json({ record });
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE({ params }) {
	try {
		if (!ID_RE.test(params.id || '')) {
			return json({ message: 'Identifiant invalide.' }, { status: 400 });
		}
		await pbDelete('media', params.id);
		await removeMediaAchievements(params.id).catch(() => {});
		return json({ ok: true });
	} catch (error) {
		return apiError(error);
	}
}
