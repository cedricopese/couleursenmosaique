import nodemailer from 'nodemailer';
import { env } from '$env/dynamic/private';

function esc(value) {
	return String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function transport() {
	const host = env.SMTP_HOST;
	if (!host) return null;
	const port = Number(env.SMTP_PORT || 465);
	const secure = String(env.SMTP_SECURE || 'true') !== 'false';
	return nodemailer.createTransport({
		host,
		port,
		secure,
		auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS || '' } : undefined
	});
}

export async function sendContactNotification({ name, firstname, email, phone, subject, message, appointment = null }) {
	const t = transport();
	if (!t) {
		console.info('[mail] SMTP non configuré — notification non envoyée.');
		return { sent: false };
	}
	const from = env.MAIL_FROM || 'Couleurs En Mosaïque <contact@couleursenmosaique.fr>';
	const to = env.MAIL_TO || 'contact@couleursenmosaique.fr';
	const fullName = `${firstname || ''} ${name || ''}`.trim();

	const rows = [
		`<p><strong>Nom :</strong> ${esc(fullName)}</p>`,
		`<p><strong>E-mail :</strong> ${esc(email)}</p>`,
		`<p><strong>Téléphone :</strong> ${esc(phone)}</p>`,
		`<p><strong>Objet :</strong> ${esc(subject)}</p>`
	];
	if (appointment) {
		rows.push(
			`<p><strong>Rendez-vous demandé :</strong> ${esc(appointment.dateLabel)} — ${esc(appointment.slotLabel)}</p>`,
			`<p><strong>Cours :</strong> ${esc(appointment.course)} (${esc(appointment.participants)} personne(s))</p>`,
			`<p><strong>Référence :</strong> ${esc(appointment.reference)}</p>`
		);
	}
	rows.push(`<p><strong>Message :</strong></p><p>${esc(message).replace(/\n/g, '<br>')}</p>`);

	const html = `<html><head><meta charset="utf-8"></head><body>${rows.join('')}</body></html>`;
	const subjectLine = appointment
		? `[Couleurs En Mosaïque] Demande de rendez-vous — ${fullName}`
		: `[Couleurs En Mosaïque] ${subject}`;

	try {
		await t.sendMail({
			from,
			to,
			replyTo: email,
			subject: subjectLine,
			html
		});
		if (email) {
			const copyHtml = `<html><head><meta charset="utf-8"></head><body>
				<p>Bonjour ${esc(firstname || name)},</p>
				<p>Nous avons bien reçu votre message et vous répondrons dans les plus brefs délais.</p>
				${appointment ? `<p>Votre demande de rendez-vous du <strong>${esc(appointment.dateLabel)}</strong> (${esc(appointment.slotLabel)}) est enregistrée sous la référence <strong>${esc(appointment.reference)}</strong>. Nous vous confirmerons le créneau rapidement.</p>` : ''}
				<p><strong>Votre message :</strong><br>${esc(message).replace(/\n/g, '<br>')}</p>
				<p>Cordialement,<br>Couleurs En Mosaïque<br>103 rue Pasteur, 59110 La Madeleine<br>06 52 24 15 73</p>
			</body></html>`;
			await t.sendMail({
				from,
				to: email,
				replyTo: to,
				subject: 'Votre message — Couleurs En Mosaïque',
				html: copyHtml
			});
		}
		return { sent: true };
	} catch (error) {
		console.error('[mail] échec envoi :', error?.message || error);
		return { sent: false, error: error?.message };
	}
}
