/**
 * Test et prévisualisation des e-mails du site.
 *
 * Exemples :
 *   node scripts/mail-test.mjs --verify
 *   node scripts/mail-test.mjs --to moi@exemple.fr --kind confirmed
 *   node scripts/mail-test.mjs --to moi@exemple.fr --kind all
 *   node scripts/mail-test.mjs --preview ./.mail-preview --kind all
 *   node scripts/mail-test.mjs --preview ./.mail-preview --kind confirmed --smtp-host 127.0.0.1 --smtp-port 2525 --smtp-secure false --to moi@exemple.fr
 */
import dotenv from 'dotenv';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createMailer, createMailConfig } from '../src/lib/server/email-core.js';
import {
	normalizeBrand,
	diffAppointment,
	adminContactTemplate,
	visitorAckTemplate,
	appointmentConfirmedTemplate,
	appointmentCancelledTemplate,
	appointmentUpdatedTemplate,
	appointmentReminderTemplate,
	appointmentPaymentRequestTemplate,
	appointmentGiftNotificationTemplate
} from '../src/lib/email-templates.js';

dotenv.config({ quiet: true });

function parseArgs(argv) {
	const out = {};
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (!arg.startsWith('--')) continue;
		const key = arg.slice(2);
		const next = argv[i + 1];
		if (key === 'verify') {
			out.verify = true;
		} else if (next !== undefined && !next.startsWith('--')) {
			out[key] = next;
			i += 1;
		} else {
			out[key] = true;
		}
	}
	return out;
}

function isoPlus(days) {
	const d = new Date();
	d.setDate(d.getDate() + days);
	return d.toISOString().slice(0, 10);
}

const args = parseArgs(process.argv.slice(2));
const siteUrl = String(args['site-url'] || process.env.PUBLIC_SITE_URL || process.env.ORIGIN || 'https://couleursenmosaique.fr').replace(/\/+$/, '');
const recipient = String(args.to || '').trim();
const sampleEmail = recipient || 'camille.dupont@example.fr';

const env = {
	...process.env,
	SMTP_HOST: args['smtp-host'] ?? process.env.SMTP_HOST ?? '',
	SMTP_PORT: args['smtp-port'] ?? process.env.SMTP_PORT ?? 465,
	SMTP_SECURE: args['smtp-secure'] ?? process.env.SMTP_SECURE ?? 'true',
	SMTP_USER: args['smtp-user'] ?? process.env.SMTP_USER ?? '',
	SMTP_PASS: args['smtp-pass'] ?? process.env.SMTP_PASS ?? '',
	MAIL_FROM: args.from ?? process.env.MAIL_FROM ?? 'Couleurs En Mosaïque <contact@couleursenmosaique.fr>',
	MAIL_TO: recipient || process.env.MAIL_TO || 'contact@couleursenmosaique.fr',
	PUBLIC_SITE_URL: siteUrl
};

const config = createMailConfig(env);
const brand = normalizeBrand({}, config.siteUrl);

const sampleAppointment = {
	id: 'test-appointment',
	reference: 'RDV-TEST-2027',
	name: 'Dupont',
	firstname: 'Camille',
	email: sampleEmail,
	phone: '06 12 34 56 78',
	course: 'Cours duo / famille',
	date: isoPlus(7),
	slot: 'samedi_matin',
	participants: 2,
	unit_price_cents: 2800,
	amount_cents: 5600,
	currency: 'eur',
	payment_token: 'preview-token',
	refund_deadline: isoPlus(3),
	payment_status: 'unpaid',
	message: 'Bonjour,\nNous souhaitons découvrir la mosaïque en duo.',
	status: 'awaiting_payment',
	source: 'reservation'
};

const sampleGift = {
	...sampleAppointment,
	reference: 'CAD-20261221-AB12',
	gift: true,
	date: '',
	slot: '',
	recipient_name: 'Martin',
	recipient_firstname: 'Léa',
	recipient_email: sampleEmail,
	recipient_phone: '06 98 76 54 32',
	notify_recipient: true,
	recipient_notify_date: isoPlus(0),
	payment_status: 'paid',
	status: 'confirmed',
	refund_deadline: isoPlus(14)
};

const previousAppointment = {
	...sampleAppointment,
	date: isoPlus(5),
	slot: 'matin',
	participants: 1
};

const sampleContact = {
	name: 'Dupont',
	firstname: 'Camille',
	email: sampleEmail,
	phone: '06 12 34 56 78',
	subject: "Demande d'informations",
	message: 'Bonjour,\nEst-il possible de venir découvrir l’atelier avant de réserver un cours ?\nMerci !'
};

const sampleBooking = {
	...sampleContact,
	subject: 'Réserver un cours',
	message: 'Bonjour,\nNous souhaitons réserver un cours duo le samedi matin.',
	appointment: sampleAppointment
};

const changes = diffAppointment(previousAppointment, sampleAppointment);

function previewMails(kind) {
	const contactAdmin = adminContactTemplate({ ...sampleContact, brand });
	const contactAck = visitorAckTemplate({ ...sampleContact, brand });
	const bookingAdmin = adminContactTemplate({ ...sampleBooking, brand });
	const bookingAck = visitorAckTemplate({ ...sampleBooking, brand });
	const confirmed = appointmentConfirmedTemplate({ appointment: sampleAppointment, brand });
	const cancelled = appointmentCancelledTemplate({ appointment: sampleAppointment, brand });
	const updated = appointmentUpdatedTemplate({ appointment: sampleAppointment, changes, brand });
	const reminder = appointmentReminderTemplate({ appointment: sampleAppointment, brand });
	const paymentRequest = appointmentPaymentRequestTemplate({ appointment: sampleAppointment, brand });
	const giftNotification = appointmentGiftNotificationTemplate({ appointment: sampleGift, brand });

	return {
		contact: [
			{ name: 'contact-admin', mail: contactAdmin },
			{ name: 'contact-accuse', mail: contactAck }
		],
		booking: [
			{ name: 'reservation-admin', mail: bookingAdmin },
			{ name: 'reservation-accuse', mail: bookingAck }
		],
		payment_request: [{ name: 'paiement-demande', mail: paymentRequest }],
		gift_notification: [{ name: 'cadeau-destinataire', mail: giftNotification }],
		confirmed: [{ name: 'rdv-confirme', mail: confirmed }],
		cancelled: [{ name: 'rdv-annule', mail: cancelled }],
		updated: [{ name: 'rdv-modifie', mail: updated }],
		reminder: [{ name: 'rdv-rappel', mail: reminder }]
	};
}

const ALL_KINDS = [
	'contact',
	'booking',
	'payment_request',
	'gift_notification',
	'confirmed',
	'cancelled',
	'updated',
	'reminder'
];

function selectedKinds() {
	const raw = String(args.kind || 'all').trim();
	if (raw === 'all') return ALL_KINDS;
	const kinds = raw.split(',').map((v) => v.trim()).filter(Boolean);
	for (const kind of kinds) {
		if (!ALL_KINDS.includes(kind)) {
			throw new Error(`Type inconnu « ${kind} ». Valeurs possibles : ${ALL_KINDS.join(', ')}, all.`);
		}
	}
	return kinds;
}

async function writePreviews(kinds) {
	const dir = path.resolve(String(args.preview));
	await mkdir(dir, { recursive: true });
	const previews = previewMails();
	const lines = [];
	for (const kind of kinds) {
		for (const { name, mail } of previews[kind] || []) {
			await writeFile(path.join(dir, `${name}.html`), mail.html, 'utf8');
			await writeFile(path.join(dir, `${name}.txt`), `${mail.subject}\n\n${mail.text}\n`, 'utf8');
			lines.push(`${kind}\t${name}\t${mail.subject}`);
			console.log(`[mail-test] aperçu écrit : ${path.join(dir, `${name}.html`)}`);
		}
	}
	await writeFile(path.join(dir, 'index.txt'), lines.join('\n') + '\n', 'utf8');
}

async function main() {
	const kinds = selectedKinds();
	const preview = args.preview && args.preview !== true ? String(args.preview) : '';
	if (args.preview === true) throw new Error('Merci d’indiquer un dossier : --preview ./.mail-preview');

	if (preview) {
		await writePreviews(kinds);
		if (!args.verify && !args.to) {
			console.log('[mail-test] aperçu terminé (aucun envoi).');
			return;
		}
	}

	const mailer = createMailer({ env, identity: {}, transport: undefined });

	if (args.verify) {
		console.log(`[mail-test] vérification SMTP ${config.smtpHost}:${config.smtpPort} (secure=${config.smtpSecure}, user=${config.smtpUser || 'aucun'})…`);
		try {
			await mailer.verify();
			console.log('[mail-test] SMTP OK.');
		} catch (error) {
			console.error(`[mail-test] SMTP indisponible : ${error?.message || error}`);
			process.exitCode = 1;
		}
		if (!args.to && !preview) return;
	}

	if (!mailer.isConfigured()) {
		console.log('[mail-test] SMTP non configuré (SMTP_HOST vide) : aucun envoi. Renseignez SMTP_HOST/SMTP_USER/SMTP_PASS ou utilisez --preview.');
		return;
	}

	if (!args.to) {
		console.log('[mail-test] Aucun destinataire de test : ajoutez --to vous@exemple.fr pour un envoi réel.');
		return;
	}

	console.log(`[mail-test] envoi réel vers ${recipient} (SMTP ${config.smtpHost}:${config.smtpPort})`);
	let failures = 0;
	for (const kind of kinds) {
		let result;
		if (kind === 'contact') {
			result = await mailer.sendContactNotification(sampleContact);
			console.log(`[mail-test] ${kind} : notification=${result.sent ? 'ok' : 'échec'}${result.error ? ` (${result.error})` : ''}, accusé=${result.visitorSent ? 'ok' : 'échec'}`);
		} else if (kind === 'booking') {
			result = await mailer.sendContactNotification(sampleBooking);
			console.log(`[mail-test] ${kind} : notification=${result.sent ? 'ok' : 'échec'}${result.error ? ` (${result.error})` : ''}, accusé=${result.visitorSent ? 'ok' : 'échec'}`);
		} else {
			const appointment = kind === 'gift_notification' ? sampleGift : sampleAppointment;
			result = await mailer.sendAppointmentStatus(kind, appointment, kind === 'updated' ? changes : []);
			console.log(`[mail-test] ${kind} : ${result.sent ? 'ok' : 'échec'}${result.error ? ` (${result.error})` : ''}`);
		}
		const ok = kind === 'contact' || kind === 'booking' ? result.sent && result.visitorSent : result.sent;
		if (!ok) failures += 1;
	}
	if (failures) process.exitCode = 1;
}

main().catch((error) => {
	console.error(`[mail-test] ${error?.message || error}`);
	process.exitCode = 1;
});
