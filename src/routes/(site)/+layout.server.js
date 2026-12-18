import { getSiteSettings } from '$server/content.js';
import { getSessionUser } from '$server/auth.js';

export async function load({ cookies }) {
	const site = await getSiteSettings();
	const session = getSessionUser(cookies);
	return {
		site,
		user: session ? { email: session.email, name: session.name, role: session.role } : null
	};
}
