import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fontsRoot, mimeForFontFile } from '$server/fonts.js';

export async function GET({ params }) {
	const folder = String(params.folder || '');
	const file = String(params.file || '');
	if (!/^[a-z0-9-]+$/.test(folder) || !/^[a-z0-9._-]+$/i.test(file)) {
		return new Response('Introuvable', { status: 404 });
	}
	const root = fontsRoot();
	const target = path.resolve(root, folder, file);
	if (!target.startsWith(`${root}${path.sep}`)) {
		return new Response('Introuvable', { status: 404 });
	}
	try {
		const data = await readFile(target);
		const isCss = file.endsWith('.css');
		return new Response(data, {
			headers: {
				'content-type': mimeForFontFile(file),
				'cache-control': isCss
					? 'public, max-age=3600, stale-while-revalidate=3600'
					: 'public, max-age=31536000, immutable',
				'x-content-type-options': 'nosniff'
			}
		});
	} catch {
		return new Response('Introuvable', { status: 404 });
	}
}
