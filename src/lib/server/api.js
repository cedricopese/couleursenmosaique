import { json } from '@sveltejs/kit';

export function apiError(error, fallbackMessage = 'Une erreur est survenue.') {
	const status = error?.status && error.status >= 400 && error.status < 600 ? error.status : 500;
	const message = error?.message || fallbackMessage;
	return json({ message, data: error?.data || null }, { status });
}
