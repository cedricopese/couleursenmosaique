import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import {
	normalizeBrand,
	adminContactTemplate,
	visitorAckTemplate,
	appointmentConfirmedTemplate,
	appointmentCancelledTemplate,
	appointmentUpdatedTemplate,
	appointmentReminderTemplate,
	appointmentPaymentRequestTemplate,
	appointmentGiftNotificationTemplate,
	appointmentRescheduleTemplate,
	appointmentRefusedTemplate,
	contactReplyTemplate,
	magicLinkTemplate,
	memberWelcomeTemplate,
	shopOrderTemplate
} from '../email-templates.js';

export function createMailConfig(env = {}) {
	const siteUrl = String(env.PUBLIC_SITE_URL || env.ORIGIN || 'https://couleursenmosaique.fr').replace(/\/+$/, '');
	return {
		smtpHost: String(env.SMTP_HOST || '').trim(),
		smtpPort: Number(env.SMTP_PORT || 465) || 465,
		smtpSecure: String(env.SMTP_SECURE ?? 'true').trim().toLowerCase() !== 'false',
		smtpUser: String(env.SMTP_USER || '').trim(),
		smtpPass: String(env.SMTP_PASS || ''),
		from: String(env.MAIL_FROM || 'Couleurs En Mosaïque <contact@couleursenmosaique.fr>').trim(),
		to: String(env.MAIL_TO || 'contact@couleursenmosaique.fr').trim(),
		siteUrl
	};
}

function buildTransport(config) {
	if (!config.smtpHost) return null;
	return nodemailer.createTransport({
		host: config.smtpHost,
		port: config.smtpPort,
		secure: config.smtpSecure,
		auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPass } : undefined,
		connectionTimeout: 15000,
		greetingTimeout: 15000,
		socketTimeout: 30000
	});
}

function validEmail(value) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

const TEMPLATE_BY_TYPE = {
	confirmed: appointmentConfirmedTemplate,
	cancelled: appointmentCancelledTemplate,
	updated: appointmentUpdatedTemplate,
	reminder: appointmentReminderTemplate,
	payment_request: appointmentPaymentRequestTemplate,
	reschedule: appointmentRescheduleTemplate,
	refused: appointmentRefusedTemplate,
	gift_notification: appointmentGiftNotificationTemplate
};

export function createMailer({
	env = {},
	identity = {},
	emails = null,
	theme = null,
	catalog = null,
	transport = null
} = {}) {
	const config = createMailConfig(env);
	const brand = normalizeBrand(identity, config.siteUrl);
	let tx = transport;

	function getTransport() {
		if (tx === undefined || tx === null) tx = buildTransport(config);
		return tx;
	}

	function isConfigured() {
		return Boolean(transport || config.smtpHost);
	}

	async function send(message) {
		const t = getTransport();
		if (!t) {
			console.info('[mail] SMTP non configuré — e-mail non envoyé.');
			return { sent: false, skipped: true };
		}
		try {
			const info = await t.sendMail({
				from: config.from,
				...message
			});
			return { sent: true, messageId: info?.messageId || null };
		} catch (error) {
			console.error('[mail] échec envoi :', error?.message || error);
			return { sent: false, error: error?.message || String(error) };
		}
	}

	async function verify() {
		const t = getTransport();
		if (!t) {
			throw new Error('SMTP non configuré : renseignez SMTP_HOST (et SMTP_USER / SMTP_PASS).');
		}
		await t.verify();
		return true;
	}

	async function sendContactNotification(payload = {}) {
		const { email } = payload;
		const adminMail = adminContactTemplate({ ...payload, brand, emails, theme, catalog });
		const result = await send({
			to: config.to,
			replyTo: email || undefined,
			subject: adminMail.subject,
			html: adminMail.html,
			text: adminMail.text,
			headers: { 'X-Cem-Automated': 'form-notification' }
		});
		let visitorSent = false;
		if (validEmail(email)) {
			const visitorMail = visitorAckTemplate({ ...payload, brand, emails, theme, catalog });
			const ack = await send({
				to: email,
				replyTo: config.to,
				subject: visitorMail.subject,
				html: visitorMail.html,
				text: visitorMail.text
			});
			visitorSent = ack.sent;
		}
		return { ...result, visitorSent };
	}

	async function sendAppointmentStatus(type, appointment = {}, changes = []) {
		const template = TEMPLATE_BY_TYPE[type];
		if (!template) throw new Error(`Type d’e-mail inconnu : ${type}`);
		const recipient = type === 'gift_notification' ? appointment.recipient_email : appointment.email;
		if (!validEmail(recipient)) {
			return {
				sent: false,
				error:
					type === 'gift_notification'
						? 'Adresse e-mail du destinataire du cadeau invalide.'
						: 'Adresse e-mail du rendez-vous invalide.'
			};
		}
		const mail = template({ appointment, changes, brand, emails, theme, catalog });
		return send({
			to: recipient,
			replyTo: config.to,
			subject: mail.subject,
			html: mail.html,
			text: mail.text
		});
	}

	async function sendContactReply({
		to,
		subject,
		body,
		messageId = '',
		inReplyTo = '',
		references = '',
		headers: extraHeaders = null
	} = {}) {
		if (!validEmail(to)) {
			return { sent: false, error: 'Adresse e-mail du destinataire invalide.' };
		}
		const mail = contactReplyTemplate({ subject, body, brand, emails, theme });
		const headers = { ...(extraHeaders && typeof extraHeaders === 'object' ? extraHeaders : {}) };
		if (messageId) headers['Message-ID'] = messageId;
		if (inReplyTo) headers['In-Reply-To'] = inReplyTo;
		if (references) headers['References'] = references;
		const mailOptions = {
			from: config.from,
			to,
			replyTo: config.to,
			subject: mail.subject,
			html: mail.html,
			text: mail.text,
			headers
		};
		let raw = '';
		try {
			raw = (await new MailComposer(mailOptions).compile().build()).toString('utf8');
		} catch (error) {
			console.warn('[mail] compilation MIME brute impossible :', error?.message || error);
		}
		const result = await send(mailOptions);
		return {
			...result,
			raw,
			messageId: messageId || '',
			subject: mail.subject,
			from: config.from,
			replyTo: config.to,
			to
		};
	}

	async function sendMagicLink({ to, url, expiresMinutes = 30, nextLabel = '' } = {}) {
		if (!validEmail(to)) {
			return { sent: false, error: 'Adresse e-mail invalide.' };
		}
		if (!url) return { sent: false, error: 'Lien de connexion manquant.' };
		const mail = magicLinkTemplate({
			email: to,
			url,
			expiresMinutes,
			nextLabel,
			brand,
			emails,
			theme
		});
		return send({
			to,
			replyTo: config.to,
			subject: mail.subject,
			html: mail.html,
			text: mail.text,
			headers: { 'X-Cem-Automated': 'magic-link' }
		});
	}

	async function sendMemberWelcome({ to, name = '', subject = '', message = '', loginUrl = '' } = {}) {
		if (!validEmail(to)) {
			return { sent: false, error: 'Adresse e-mail invalide.' };
		}
		const mail = memberWelcomeTemplate({
			email: to,
			name,
			subject,
			message,
			loginUrl,
			brand,
			emails,
			theme
		});
		return send({
			to,
			replyTo: config.to,
			subject: mail.subject,
			html: mail.html,
			text: mail.text,
			headers: { 'X-Cem-Automated': 'member-welcome' }
		});
	}

	async function sendShopOrderStatus(templateId, order = {}) {
		const to = String(order?.email || '').trim().toLowerCase();
		if (!validEmail(to)) {
			return { sent: false, error: 'Adresse e-mail de la commande invalide.' };
		}
		const mail = shopOrderTemplate({
			templateId,
			order,
			brand,
			emails,
			theme
		});
		return send({
			to,
			replyTo: config.to,
			subject: mail.subject,
			html: mail.html,
			text: mail.text,
			headers: { 'X-Cem-Automated': templateId }
		});
	}

	return {
		config,
		brand,
		isConfigured,
		verify,
		send,
		sendContactNotification,
		sendContactReply,
		sendAppointmentStatus,
		sendMagicLink,
		sendMemberWelcome,
		sendShopOrderStatus
	};
}
