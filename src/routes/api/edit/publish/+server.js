import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import {
	invalidateContentCache,
	publishPage,
	publishSite
} from '$server/content.js';
import { sanitizeSite, sanitizeDoc } from '$server/edit.js';

export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const slug = String(body.slug || '').trim();
		if (!/^[a-z0-9-]+$/i.test(slug)) {
			return json({ message: 'Page invalide.' }, { status: 400 });
		}
		const doc = sanitizeDoc(body.doc);
		const site = sanitizeSite(body.site);
		const title = String(doc.title || body.title || slug).slice(0, 200);

		await publishPage(slug, doc, title);
		if (site && Object.keys(site).length) await publishSite(site);
		invalidateContentCache();
		return json({ ok: true });
	} catch (error) {
		return apiError(error);
	}
}
