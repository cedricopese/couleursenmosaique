import { json } from '@sveltejs/kit';
import { createContactFormToken } from '$server/contact-guard.js';

export async function GET() {
	return json(
		{ token: createContactFormToken(), minDelayMs: 2500 },
		{ headers: { 'cache-control': 'no-store' } }
	);
}
