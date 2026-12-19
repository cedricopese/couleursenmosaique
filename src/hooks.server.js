import { redirect, json } from '@sveltejs/kit';
import { getSessionUser } from '$server/auth.js';
import { initRealtime } from '$server/realtime.js';

const API_PREFIXES = ['/api/admin', '/api/edit'];

export async function handle({ event, resolve }) {
	// Démarre (une seule fois par processus) la souscription PocketBase Realtime
	// qui alimente le flux SSE temps réel des visiteurs.
	initRealtime();
	const { pathname, search } = event.url;
	const user = getSessionUser(event.cookies);
	event.locals.user = user;

	if (API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
		if (!user) {
			return json({ message: 'Authentification requise.' }, { status: 401 });
		}
	}

	if (pathname.startsWith('/admin') && !user) {
		throw redirect(303, `/auth/login?next=${encodeURIComponent(pathname + search)}`);
	}

	if (pathname === '/auth/login' && user) {
		throw redirect(303, '/admin');
	}

	const response = await resolve(event);
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	response.headers.set('cross-origin-opener-policy', 'same-origin');
	return response;
}

export function handleError({ error, event, status, message }) {
	if (status !== 404) {
		console.error('[sveltekit]', event.url.pathname, status, error?.stack || error || message);
	}
	return {
		message: status === 404 ? 'Page introuvable' : 'Une erreur est survenue.'
	};
}
