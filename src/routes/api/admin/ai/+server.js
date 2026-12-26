import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbCreate, pbList, pbUpdate } from '$server/pb.js';
import { getAiSettings, invalidateContentCache } from '$server/content.js';
import { sanitizeAiSettings } from '$lib/ai-settings.js';
import { analyzePendingAppointments, isAiConfigured } from '$server/ai.js';

export async function GET() {
	try {
		const ai = await getAiSettings();
		return json({ ok: true, ai, configured: isAiConfigured() });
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
		const ai = sanitizeAiSettings(body);
		const rows = await pbList('site_data', { perPage: 1, filter: 'key = "ai"' });
		const row = rows.items?.[0] || null;
		if (row) {
			await pbUpdate('site_data', row.id, { key: 'ai', published: ai });
		} else {
			await pbCreate('site_data', { key: 'ai', published: ai });
		}
		invalidateContentCache();
		return json({ ok: true, ai, configured: isAiConfigured() });
	} catch (error) {
		return apiError(error);
	}
}

export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		const action = String(body?.action || '').trim();
		if (action === 'analyze_pending') {
			const result = await analyzePendingAppointments();
			return json({ ok: true, ...result });
		}
		return json({ message: 'Action invalide.' }, { status: 400 });
	} catch (error) {
		return apiError(error);
	}
}
