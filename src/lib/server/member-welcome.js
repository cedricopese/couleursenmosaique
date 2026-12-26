import { env } from '$env/dynamic/private';
import { pbCreate, pbList, pbUpdate } from './pb.js';
import { getSiteSettings } from './content.js';
import { sendMemberWelcomeEmail } from './email.js';
import { getMemberByEmail, getMemberById, issueMagicToken } from './member-accounts.js';
import { withBase } from '$lib/base.js';
import {
	DEFAULT_WELCOME_BODY,
	DEFAULT_WELCOME_SUBJECT,
	renderWelcomeText
} from '$lib/member-welcome.js';

const COLLECTION = 'scheduled_welcome_emails';

function cleanLine(value, max = 200) {
	return String(value ?? '')
		.replace(/[\r\n\t]+/g, ' ')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max);
}

function cleanMessage(value, max = 20000) {
	return String(value ?? '')
		.replace(/\r\n/g, '\n')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function cleanEmail(value) {
	return String(value || '').trim().toLowerCase();
}

function httpError(message, status = 400) {
	const error = new Error(message);
	error.status = status;
	return error;
}

async function resolveSiteUrl() {
	let settings = null;
	try {
		settings = await getSiteSettings();
	} catch {
		settings = null;
	}
	return String(
		env.PUBLIC_SITE_URL ||
			settings?.seo?.canonical_base ||
			'https://couleursenmosaique.fr'
	).replace(/\/+$/, '');
}

export function normalizeWelcomePayload(input) {
	if (!input || typeof input !== 'object') return null;
	const rawSubject = input.subject === undefined ? DEFAULT_WELCOME_SUBJECT : input.subject;
	const subject = cleanLine(rawSubject, 200);
	if (!subject) throw httpError('L’objet de l’e-mail de bienvenue est obligatoire.', 400);
	const rawMessage =
		input.message !== undefined || input.body !== undefined
			? input.message ?? input.body
			: DEFAULT_WELCOME_BODY;
	const message = cleanMessage(rawMessage, 20000);
	if (!message) throw httpError('Le message de l’e-mail de bienvenue est obligatoire.', 400);
	const scheduled = Boolean(input.scheduled);
	let sendAt = '';
	if (scheduled) {
		const rawDate = input.sendAt ?? input.send_at ?? '';
		const when = new Date(rawDate);
		if (!rawDate || !Number.isFinite(when.getTime())) {
			throw httpError('Date et heure d’envoi invalides.', 400);
		}
		if (when.getTime() < Date.now() + 30000) {
			throw httpError('Choisissez une date et une heure futures pour l’envoi différé.', 400);
		}
		sendAt = when.toISOString();
	}
	return { subject, message, scheduled, sendAt };
}

export async function buildWelcomeLoginUrl(member) {
	const to = cleanEmail(member?.email);
	if (!to) throw httpError('Adresse e-mail du compte manquante.', 400);
	const siteUrl = await resolveSiteUrl();
	const { token } = await issueMagicToken(to, { roles: member?.roles || [] });
	const link = `${withBase('/espace-client/magic')}?token=${encodeURIComponent(token)}&next=${encodeURIComponent('/espace-client')}`;
	return `${siteUrl}${link}`;
}

export async function sendWelcomeEmailForMember(
	member,
	{ subject = DEFAULT_WELCOME_SUBJECT, message = DEFAULT_WELCOME_BODY } = {}
) {
	const to = cleanEmail(member?.email);
	if (!to) return { sent: false, error: 'Adresse e-mail du compte manquante.' };
	const loginUrl = await buildWelcomeLoginUrl(member);
	const variables = {
		firstName: member?.first_name || '',
		lastName: member?.last_name || '',
		email: to,
		loginUrl
	};
	const renderedSubject = renderWelcomeText(subject || DEFAULT_WELCOME_SUBJECT, variables);
	const renderedMessage = renderWelcomeText(message || DEFAULT_WELCOME_BODY, variables);
	const name = [member?.first_name, member?.last_name].filter(Boolean).join(' ');
	const mail = await sendMemberWelcomeEmail({
		to,
		name,
		subject: renderedSubject,
		message: renderedMessage,
		loginUrl
	});
	return { ...mail, loginUrl };
}

export async function scheduleWelcomeEmail({
	member,
	subject,
	body,
	sendAt,
	createdBy = ''
}) {
	const email = cleanEmail(member?.email);
	if (!email) throw httpError('Adresse e-mail du compte manquante.', 400);
	const when = new Date(sendAt);
	if (!Number.isFinite(when.getTime()) || when.getTime() < Date.now() + 30000) {
		throw httpError('Choisissez une date et une heure futures pour l’envoi différé.', 400);
	}
	const cleanSubject = cleanLine(subject || DEFAULT_WELCOME_SUBJECT, 200);
	const cleanBody = cleanMessage(body || DEFAULT_WELCOME_BODY, 20000);
	if (!cleanSubject || !cleanBody) {
		throw httpError('L’objet et le message de bienvenue sont obligatoires.', 400);
	}
	const scheduled = await pbCreate(COLLECTION, {
		member: String(member?.id || ''),
		email,
		subject: cleanSubject,
		body: cleanBody,
		send_at: when.toISOString(),
		status: 'pending',
		sent_at: '',
		error: '',
		created_by: cleanLine(createdBy, 200)
	});
	return { scheduled };
}

export async function processScheduledWelcomeEmails({ dryRun = false } = {}) {
	const nowIso = new Date().toISOString();
	const rows = await pbList(COLLECTION, {
		perPage: 200,
		sort: 'send_at',
		filter: 'status = "pending"'
	});
	const due = (rows.items || []).filter((item) => String(item.send_at || '') <= nowIso);
	if (dryRun) {
		return {
			ok: true,
			dryRun: true,
			now: nowIso,
			count: due.length,
			due: due.map((item) => ({
				id: item.id,
				member: item.member,
				email: item.email,
				send_at: item.send_at,
				subject: item.subject
			}))
		};
	}
	if (!globalThis.__cem_scheduled_welcome_running__) {
		globalThis.__cem_scheduled_welcome_running__ = false;
	}
	if (globalThis.__cem_scheduled_welcome_running__) {
		return { ok: true, skipped: true, reason: 'already_running' };
	}
	globalThis.__cem_scheduled_welcome_running__ = true;
	const sent = [];
	const failed = [];
	try {
		for (const item of due) {
			try {
				await pbUpdate(COLLECTION, item.id, { status: 'sending', error: '' });
			} catch (error) {
				failed.push({ id: item.id, error: error?.message || String(error) });
				continue;
			}
			try {
				let member = item.member ? await getMemberById(item.member) : null;
				if (!member?.email) member = await getMemberByEmail(item.email);
				if (!member?.email) throw new Error('Compte introuvable.');
				const result = await sendWelcomeEmailForMember(member, {
					subject: item.subject,
					message: item.body
				});
				if (!result?.sent) {
					throw new Error(
						result?.error || (result?.skipped ? 'SMTP non configuré.' : 'Envoi impossible.')
					);
				}
				await pbUpdate(COLLECTION, item.id, {
					status: 'sent',
					sent_at: new Date().toISOString(),
					error: ''
				});
				sent.push(item.id);
			} catch (error) {
				const message = String(error?.message || error).slice(0, 500);
				await pbUpdate(COLLECTION, item.id, {
					status: 'error',
					error: message
				}).catch(() => {});
				failed.push({ id: item.id, error: message });
			}
		}
	} finally {
		globalThis.__cem_scheduled_welcome_running__ = false;
	}
	return {
		ok: true,
		now: nowIso,
		processed: sent.length + failed.length,
		sent: sent.length,
		ids: sent,
		failed
	};
}
