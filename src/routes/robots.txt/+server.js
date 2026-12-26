import { getSiteSettings } from '$server/content.js';

export async function GET({ url }) {
	const site = await getSiteSettings();
	const seo = site.seo || {};
	const configuredBase = String(seo.canonical_base || '').trim().replace(/\/+$/, '');
	const base = configuredBase || url.origin.replace(/\/+$/, '');

	const lines = [];
	if (seo.robots_index === false) {
		lines.push('User-agent: *', 'Disallow: /', '');
	} else {
		lines.push(
			'User-agent: *',
			'Allow: /',
			'Disallow: /admin',
			'Disallow: /auth/',
			'Disallow: /api/',
			'Disallow: /espace-client',
			'',
			`Sitemap: ${base}/sitemap.xml`,
			''
		);
	}

	return new Response(lines.join('\n'), {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
}
