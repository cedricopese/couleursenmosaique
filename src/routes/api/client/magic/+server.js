import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { clientIp, hitRateLimit, rateLimit } from '$server/auth.js';
import { getSiteSettings } from '$server/content.js';
import { issueMagicToken } from '$server/member-accounts.js';
import { sendMagicLinkEmail } from '$server/email.js';
import { withBase } from '$lib/base.js';

function isEmail(value) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

function safeNext(value, fallback = '/espace-client') {
	const next = String(value || '').trim();
	if (!next.startsWith('/') || next.startsWith('//')) return fallback;
	return next;
}

export async function POST({ request, getClientAddress, url }) {
	try {
		const ip = clientIp(request, getClientAddress);
		const limit = rateLimit(`client-magic:${ip}`, 8, 15 * 60 * 1000);
		if (!limit.allowed) {
			return json(
				{ message: `Trop de demandes. Réessayez dans ${Math.ceil(limit.retryAfter / 60)} minute(s).` },
				{ status: 429 }
			);
		}
		const body = await request.json().catch(() => null);
		if (!body) return json({ message: 'Requête invalide.' }, { status: 400 });
		const email = String(body.email || '').trim().toLowerCase();
		if (!isEmail(email)) {
			return json({ message: 'Adresse e-mail invalide.' }, { status: 400 });
		}
		const next = safeNext(body.next, '/espace-client');
		const { token } = await issueMagicToken(email, { roles: ['client'] });

		let settings = null;
		try {
			settings = await getSiteSettings();
		} catch {
			settings = null;
		}
		const siteUrl = String(
			env.PUBLIC_SITE_URL || settings?.seo?.canonical_base || url.origin || 'https://couleursenmosaique.fr'
		)
			.replace(/\/+$/, '');
		const link = `${withBase('/espace-client/magic')}?token=${encodeURIComponent(token)}&next=${encodeURIComponent(next)}`;
		const magicUrl = `${siteUrl}${link}`;
		const nextLabel = next.startsWith('/commande')
			? 'finaliser ma commande'
			: next.startsWith('/admin')
				? 'accéder à l’administration'
				: 'accéder à mon espace';
		const mail = await sendMagicLinkEmail({
			to: email,
			url: magicUrl,
			expiresMinutes: 30,
			nextLabel
		});
		if (!mail?.sent) {
			hitRateLimit(`client-magic:${ip}`);
			console.error('[client] lien magique non envoyé :', mail?.error || mail?.skipped || 'SMTP indisponible');
			return json(
				{ message: "L'e-mail de connexion n'a pas pu être envoyé pour le moment. Réessayez plus tard." },
				{ status: 503 }
			);
		}
		return json({
			ok: true,
			message: 'Un lien de connexion vous a été envoyé par e-mail. Il est valable 30 minutes.'
		});
	} catch (error) {
		console.error('[client] demande de lien magique impossible :', error?.message || error);
		return json({ message: 'Connexion impossible pour le moment.' }, { status: 500 });
	}
}
