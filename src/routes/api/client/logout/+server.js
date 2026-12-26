import { json } from '@sveltejs/kit';
import { clearClientSession } from '$server/auth.js';

export async function POST({ cookies }) {
	clearClientSession(cookies);
	return json({ ok: true });
}
