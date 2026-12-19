import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { listSavedThemes, saveSavedTheme, invalidateContentCache } from '$server/content.js';
import { sanitizeSite } from '$server/edit.js';

export async function GET() {
	try {
		return json({ items: await listSavedThemes() });
	} catch (error) {
		return apiError(error);
	}
}

export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });
		const name = String(body.name || '').trim();
		if (!name) return json({ message: 'Le nom du thème est requis.' }, { status: 400 });
		const sanitized = sanitizeSite({ theme: body.theme || body.value || {} });
		const saved = await saveSavedTheme(name, sanitized?.theme || {});
		invalidateContentCache();
		return json({ ok: true, theme: saved, items: await listSavedThemes() }, { status: 201 });
	} catch (error) {
		return apiError(error);
	}
}
