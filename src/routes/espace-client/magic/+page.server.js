import { redirect } from '@sveltejs/kit';
import { setClientSession } from '$server/auth.js';
import { consumeMagicToken } from '$server/member-accounts.js';
import { withBase } from '$lib/base.js';

function safeNext(value, fallback = '/espace-client') {
	const next = String(value || '').trim();
	if (!next.startsWith('/') || next.startsWith('//')) return fallback;
	return next;
}

export async function load({ url, cookies }) {
	const token = String(url.searchParams.get('token') || '').trim();
	const next = safeNext(url.searchParams.get('next'), '/espace-client');
	if (!token) {
		throw redirect(303, withBase('/espace-client/connexion?erreur=lien-invalide'));
	}
	const member = await consumeMagicToken(token);
	if (!member?.email) {
		throw redirect(303, withBase('/espace-client/connexion?erreur=lien-invalide'));
	}
	setClientSession(cookies, {
		email: member.email,
		roles: member.roles,
		name: [member.first_name, member.last_name].filter(Boolean).join(' ')
	});
	throw redirect(303, withBase(next));
}
