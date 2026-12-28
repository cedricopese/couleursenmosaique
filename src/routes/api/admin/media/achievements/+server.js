import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	getAchievements,
	saveAchievements,
	toggleMediaAchievement
} from '$server/achievements.js';

export async function GET() {
	try {
		return json({ ok: true, achievements: await getAchievements() });
	} catch (error) {
		return apiError(error);
	}
}

export async function PATCH({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		if (body.action === 'toggle_media' || body.media_id) {
			const result = await toggleMediaAchievement({
				media_id: body.media_id || body.id || '',
				enabled: Boolean(body.enabled)
			});
			return json({ ok: true, ...result });
		}
		if (body.achievements) {
			const achievements = await saveAchievements(body.achievements);
			return json({ ok: true, achievements });
		}
		return json({ message: 'Action invalide.' }, { status: 400 });
	} catch (error) {
		return apiError(error);
	}
}

export const PUT = PATCH;
