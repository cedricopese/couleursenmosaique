import { env } from '$env/dynamic/private';
import { getSiteSettings } from './content.js';
import { createMailer } from './email-core.js';

export { diffAppointment as buildAppointmentChanges } from '$lib/email-templates.js';

async function getMailerSettings() {
	try {
		const settings = await getSiteSettings();
		return {
			identity: settings?.identity || {},
			emails: settings?.emails || null,
			theme: settings?.theme || null,
			catalog: settings?.catalog || null
		};
	} catch (error) {
		console.warn('[mail] réglages du site indisponibles, valeurs par défaut utilisées :', error?.message || error);
		return { identity: {}, emails: null, theme: null, catalog: null };
	}
}

async function getMailer() {
	const { identity, emails, theme, catalog } = await getMailerSettings();
	return createMailer({ env, identity, emails, theme, catalog });
}

export async function sendContactNotification(payload = {}) {
	try {
		const mailer = await getMailer();
		return await mailer.sendContactNotification(payload);
	} catch (error) {
		console.error('[mail] échec notification contact :', error?.message || error);
		return { sent: false, error: error?.message || String(error) };
	}
}

export async function sendAppointmentEmail(type, appointment = {}, changes = []) {
	try {
		const mailer = await getMailer();
		return await mailer.sendAppointmentStatus(type, appointment, changes);
	} catch (error) {
		console.error(`[mail] échec e-mail rendez-vous (${type}) :`, error?.message || error);
		return { sent: false, error: error?.message || String(error) };
	}
}

export async function sendAppointmentReminder(appointment = {}) {
	return sendAppointmentEmail('reminder', appointment);
}

export async function sendContactReply(payload = {}) {
	try {
		const mailer = await getMailer();
		return await mailer.sendContactReply(payload);
	} catch (error) {
		console.error('[mail] échec réponse contact :', error?.message || error);
		return { sent: false, error: error?.message || String(error) };
	}
}

export async function sendGiftNotification(appointment = {}) {
	return sendAppointmentEmail('gift_notification', appointment);
}

export async function sendMagicLinkEmail(payload = {}) {
	try {
		const mailer = await getMailer();
		return await mailer.sendMagicLink(payload);
	} catch (error) {
		console.error('[mail] échec envoi lien magique :', error?.message || error);
		return { sent: false, error: error?.message || String(error) };
	}
}

export async function sendMemberWelcomeEmail(payload = {}) {
	try {
		const mailer = await getMailer();
		return await mailer.sendMemberWelcome(payload);
	} catch (error) {
		console.error('[mail] échec envoi e-mail de bienvenue :', error?.message || error);
		return { sent: false, error: error?.message || String(error) };
	}
}

export async function sendShopOrderEmail(templateId, order = {}) {
	try {
		const mailer = await getMailer();
		return await mailer.sendShopOrderStatus(templateId, order);
	} catch (error) {
		console.error(`[mail] échec e-mail commande (${templateId}) :`, error?.message || error);
		return { sent: false, error: error?.message || String(error) };
	}
}
