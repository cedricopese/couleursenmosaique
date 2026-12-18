import { json } from '@sveltejs/kit';
import { apiError } from '$server/api.js';
import { pbCreate, pbList } from '$server/pb.js';
import { invalidateContentCache } from '$server/content.js';

function clean(value, max = 200) {
	return String(value ?? '').trim().slice(0, max);
}

function makeSlug(value) {
	return String(value || '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 90);
}

export async function GET() {
	try {
		const res = await pbList('pages', { perPage: 300, sort: 'created' });
		return json({
			items: (res.items || []).map((item) => ({
				id: item.id,
				slug: item.slug,
				title: item.published?.title || item.title || item.slug
			}))
		});
	} catch (error) {
		return apiError(error);
	}
}

export async function POST({ request }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });

		const title = clean(body.title, 200);
		if (!title) return json({ message: 'Le titre de la page est obligatoire.' }, { status: 400 });

		const slug = makeSlug(body.slug || title);
		if (!slug) {
			return json({ message: 'Le nom de la page (slug) est invalide.' }, { status: 400 });
		}
		if (['admin', 'auth', 'api', 'pb', 'reservation'].includes(slug)) {
			return json({ message: 'Ce nom de page est réservé.' }, { status: 400 });
		}

		const existing = await pbList('pages', {
			perPage: 1,
			filter: `slug = "${slug.replace(/"/g, '')}"`
		});
		if (existing.items?.length) {
			return json({ message: `Une page existe déjà avec l’adresse /${slug}.` }, { status: 409 });
		}

		const record = await pbCreate('pages', {
			title,
			slug,
			published: { title, blocks: [] },
			draft: null
		});
		invalidateContentCache();
		return json({ ok: true, page: { id: record.id, slug, title } }, { status: 201 });
	} catch (error) {
		return apiError(error);
	}
}
