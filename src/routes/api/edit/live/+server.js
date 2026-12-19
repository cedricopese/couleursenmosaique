import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	invalidateContentCache,
	savePageLive,
	saveSiteLive
} from '$server/content.js';
import { sanitizeSite, sanitizeDoc } from '$server/edit.js';

/**
 * Enregistrement en direct : chaque modification est écrite immédiatement dans
 * la version publiée de PocketBase (plus de brouillon) puis rediffusée en temps
 * réel à tous les visiteurs via PocketBase Realtime → SSE `/api/live`.
 */
export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}

		const hasDoc = Object.prototype.hasOwnProperty.call(body, 'doc') && body.doc;
		const hasSite =
			body.site && typeof body.site === 'object' && Object.keys(body.site).length > 0;
		if (!hasDoc && !hasSite) {
			return json({ ok: true, noop: true });
		}

		const slug = String(body.slug || '').trim();
		if (hasDoc && !/^[a-z0-9-]+$/i.test(slug)) {
			return json({ message: 'Page invalide.' }, { status: 400 });
		}

		if (hasDoc) {
			const doc = sanitizeDoc(body.doc);
			const title = String(doc.title || body.title || slug).slice(0, 200);
			await savePageLive(slug, doc, title);
		}

		if (hasSite) {
			const site = sanitizeSite(body.site);
			const keys = site ? Object.keys(site) : [];
			if (keys.length) {
				const partial = {};
				for (const key of keys) partial[key] = site[key];
				await saveSiteLive(partial);
			}
		}

		invalidateContentCache();
		return json({ ok: true, savedAt: Date.now() });
	} catch (error) {
		return apiError(error);
	}
}
