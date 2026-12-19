import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { ensureFontFamily } from '$server/fonts.js';
import { fontByName, normalizeFontId } from '$lib/edit/fonts.js';

export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		const requested = Array.isArray(body?.fonts) ? body.fonts : body?.font ? [body.font] : [];
		const ids = [...new Set(requested.map((id) => normalizeFontId(id)).filter(Boolean))].slice(0, 8);
		const fonts = [];
		const cssUrls = [];

		for (const id of ids) {
			const font = fontByName(id);
			if (!font) continue;
			if (font.source === 'system') {
				fonts.push({ id: font.id, name: font.name, cssUrl: null, local: true });
				continue;
			}
			try {
				const meta = await ensureFontFamily(font);
				if (meta?.cssUrl) cssUrls.push(meta.cssUrl);
				fonts.push({ id: font.id, name: font.name, cssUrl: meta?.cssUrl || null, local: true });
			} catch (error) {
				const failure = new Error(
					`Téléchargement de la typo ${font.name} impossible : ${error?.message || 'erreur réseau'}`
				);
				failure.status = 502;
				throw failure;
			}
		}

		return json({ ok: true, fonts, cssUrls: [...new Set(cssUrls)] });
	} catch (error) {
		return apiError(error);
	}
}
