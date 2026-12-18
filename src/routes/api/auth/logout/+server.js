import { json } from '@sveltejs/kit';
import { clearAuth } from '$server/auth.js';

export async function POST({ cookies }) {
	clearAuth(cookies);
	return json({ ok: true });
}
