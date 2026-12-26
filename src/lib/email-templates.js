import { appointmentSlotId, getSlotLabel } from './catalog.js';
import {
	DEFAULT_EMAIL_TEMPLATES,
	interpolateText,
	resolveEmailColors
} from './email-settings.js';

export const DEFAULT_BRAND = {
	line1: 'Couleurs',
	line2: 'En Mosaïque',
	tagline: 'Atelier de mosaïque sur Lille',
	authorPrefix: 'par',
	authorName: 'Florence Sagnard',
	address: '103 rue Pasteur, 59110 La Madeleine',
	phone: '06 52 24 15 73',
	phoneHref: 'tel:+33652241573',
	email: 'contact@couleursenmosaique.fr',
	siteUrl: 'https://couleursenmosaique.fr'
};

export function esc(value) {
	return String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

export function capitalize(value) {
	const str = String(value ?? '');
	return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

export function normalizeBrand(identity = {}, siteUrl = '') {
	const id = identity && typeof identity === 'object' ? identity : {};
	const address =
		[id.address_line1, id.address_line2]
			.map((part) => String(part || '').trim())
			.filter(Boolean)
			.join(' ') || DEFAULT_BRAND.address;
	const url = String(siteUrl || DEFAULT_BRAND.siteUrl).replace(/\/+$/, '');
	let host = DEFAULT_BRAND.siteUrl.replace(/^https?:\/\//, '');
	try {
		host = new URL(url).host || host;
	} catch {
		// URL personnalisée invalide : on garde l'hôte par défaut.
	}
	return {
		line1: String(id.logo_line1 || DEFAULT_BRAND.line1).trim(),
		line2: String(id.logo_line2 || DEFAULT_BRAND.line2).trim(),
		tagline: String(id.tagline || DEFAULT_BRAND.tagline).trim(),
		address,
		phone: String(id.phone || DEFAULT_BRAND.phone).trim(),
		phoneHref: String(id.phone_href || DEFAULT_BRAND.phoneHref).trim(),
		email: String(id.email || DEFAULT_BRAND.email).trim(),
		authorPrefix: String(id.author_prefix ?? DEFAULT_BRAND.authorPrefix).trim(),
		authorName: String(id.author_name ?? DEFAULT_BRAND.authorName).trim(),
		siteUrl: url,
		host
	};
}

function formatLongDate(value) {
	const iso = String(value || '').slice(0, 10);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return String(value || '');
	const d = new Date(`${iso}T12:00:00`);
	if (Number.isNaN(d.getTime())) return iso;
	return new Intl.DateTimeFormat('fr-FR', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric'
	}).format(d);
}

function formatParticipants(value) {
	const count = Math.max(1, Math.floor(Number(value) || 1));
	return `${count} ${count > 1 ? 'personnes' : 'personne'}`;
}

function formatEuro(cents, currency = 'eur') {
	const value = Number(cents);
	if (!Number.isFinite(value) || value <= 0) return '';
	try {
		return new Intl.NumberFormat('fr-FR', {
			style: 'currency',
			currency: String(currency || 'eur').toUpperCase()
		}).format(value / 100);
	} catch {
		return `${(value / 100).toFixed(2)} €`;
	}
}

export function formatAppointment(appointment = {}, catalog = null) {
	const slotId = appointmentSlotId(appointment);
	const slotLabelValue = slotId ? getSlotLabel(catalog, slotId) : '';
	const dateLower = formatLongDate(appointment.date);
	const gift = Boolean(appointment.gift);
	const recipientFullName = `${appointment.recipient_firstname || ''} ${appointment.recipient_name || ''}`.trim();
	const recipientFirstname = String(appointment.recipient_firstname || appointment.recipient_name || '').trim();
	const participantCount = Math.max(1, Math.floor(Number(appointment.participants) || 1));
	const storedAmount = Math.round(Number(appointment.amount_cents) || 0);
	const storedUnit = Math.round(Number(appointment.unit_price_cents) || 0);
	const amountCents = storedAmount > 0 ? storedAmount : storedUnit * participantCount;
	const refundDeadlineIso = /^\d{4}-\d{2}-\d{2}$/.test(String(appointment.refund_deadline || '').slice(0, 10))
		? String(appointment.refund_deadline).slice(0, 10)
		: '';
	const notifyDateIso = /^\d{4}-\d{2}-\d{2}$/.test(String(appointment.recipient_notify_date || '').slice(0, 10))
		? String(appointment.recipient_notify_date).slice(0, 10)
		: '';
	return {
		fullName: `${appointment.firstname || ''} ${appointment.name || ''}`.trim(),
		greetingName: String(appointment.firstname || appointment.name || '').trim() || 'Madame, Monsieur',
		reference: String(appointment.reference || '').trim(),
		dateLower,
		dateLabel: capitalize(dateLower),
		slotLabel: slotLabelValue || '—',
		course: String(appointment.course || '—').trim(),
		participants: formatParticipants(appointment.participants),
		message: String(appointment.message || '').trim(),
		gift,
		typeLabel: gift ? 'bon cadeau' : 'cours',
		recipientFullName,
		recipientFirstname,
		recipientEmail: String(appointment.recipient_email || '').trim(),
		recipientPhone: String(appointment.recipient_phone || '').trim(),
		notifyRecipient: Boolean(appointment.notify_recipient),
		notifyDateIso,
		notifyDateLabel: notifyDateIso ? formatLongDate(notifyDateIso) : '',
		amountCents,
		amountLabel: formatEuro(amountCents, appointment.currency || 'eur'),
		refundDeadlineIso,
		refundDeadlineLabel: refundDeadlineIso ? formatLongDate(refundDeadlineIso) : '',
		paid: appointment.payment_status === 'paid'
	};
}

export function diffAppointment(previous = {}, next = {}, catalog = null) {
	const before = formatAppointment(previous, catalog);
	const after = formatAppointment(next, catalog);
	const changes = [];
	const push = (key, label, oldValue, newValue) => {
		if (String(oldValue ?? '') === String(newValue ?? '')) return;
		changes.push({ key, label, before: oldValue || '—', after: newValue || '—' });
	};
	push('date', 'Date', before.dateLower, after.dateLower);
	push('slot', 'Créneau', before.slotLabel, after.slotLabel);
	push('course', 'Cours', before.course, after.course);
	push('participants', 'Participants', before.participants, after.participants);
	return changes;
}

function mapsUrl(brand) {
	return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(brand.address)}`;
}

function phoneHref(phone) {
	const cleaned = String(phone || '').replace(/[^\d+]/g, '');
	return cleaned ? `tel:${cleaned}` : '';
}

function contactEmailHref(email) {
	return `mailto:${String(email || '').replace(/\s+/g, '')}`;
}

function buildVars({ brand, contact = {}, appointment = null, message = '', subject = '', catalog = null }) {
	const appt = appointment ? formatAppointment(appointment, catalog) : null;
	const fullName = `${contact.firstname || ''} ${contact.name || ''}`.trim() || 'Visiteur';
	const firstname = String(contact.firstname || contact.name || '').trim() || 'Madame, Monsieur';
	return {
		nom: String(contact.name || '').trim(),
		prenom: firstname,
		nom_complet: fullName,
		email: String(contact.email || '').trim(),
		email_site: brand.email,
		telephone: brand.phone,
		telephone_lien: brand.phoneHref,
		site: brand.siteUrl,
		marque: `${brand.line1} ${brand.line2}`,
		objet: String(subject || '').trim(),
		message: String(message || '').trim(),
		reference: appt?.reference || '',
		date: appt?.dateLabel || '',
		date_min: appt?.dateLower || '',
		creneau: appt?.slotLabel || '',
		cours: appt?.course || '',
		participants: appt?.participants || '',
		itineraire: mapsUrl(brand),
		type_reservation: appt?.typeLabel || '',
		montant: appt?.amountLabel || '',
		date_limite_remboursement: appt?.refundDeadlineLabel || '',
		lien_paiement:
			appointment?.reference && appointment?.payment_token
				? `${brand.siteUrl}/paiement/${encodeURIComponent(appointment.reference)}?token=${encodeURIComponent(appointment.payment_token)}`
				: '',
		motif:
			String(appointment?.ai_message || appointment?.ai_reason || '').trim() ||
			(appointment?.gift
				? 'les informations fournies nécessitent une vérification.'
				: 'les disponibilités de l’atelier ne permettent pas de confirmer cette demande.'),
		destinataire_prenom: appt?.recipientFirstname || '',
		destinataire_nom: String(appointment?.recipient_name || '').trim(),
		destinataire_nom_complet: appt?.recipientFullName || '',
		destinataire_email: appt?.recipientEmail || '',
		destinataire_telephone: appt?.recipientPhone || ''
	};
}

function createContext({ emails, brand, vars, templateId, theme = null }) {
	const settings = resolveEmailColors(emails, theme);
	return {
		brand,
		settings,
		style: settings.style,
		colors: settings.style.colors,
		labels: settings.labels,
		vars,
		tpl: settings.templates[templateId],
		templateId
	};
}

function hello(ctx, template) {
	return interpolateText(template, ctx.vars).trim();
}

function helloHtml(ctx, template) {
	return esc(hello(ctx, template));
}

function multilineHtml(ctx, template) {
	return esc(interpolateText(template, ctx.vars)).replace(/\r?\n/g, '<br>');
}

function helloUrl(ctx, template) {
	return interpolateText(template, ctx.vars).trim();
}

function requiredText(ctx, key) {
	const value = hello(ctx, ctx.tpl[key]);
	if (value) return value;
	return hello(ctx, DEFAULT_EMAIL_TEMPLATES[ctx.templateId]?.[key] || '');
}

function badgeHtml(ctx) {
	const text = hello(ctx, ctx.tpl.badge);
	if (!text) return '';
	const { colors, style } = ctx;
	const tones = {
		neutral: [colors.badge_neutral_bg, colors.badge_neutral_text],
		success: [colors.badge_success_bg, colors.badge_success_text],
		danger: [colors.badge_danger_bg, colors.badge_danger_text]
	};
	const [bg, color] = tones[ctx.tpl.badge_tone] || tones.neutral;
	return `<span style="display:inline-block;margin:0 0 14px;padding:6px 12px;border-radius:${style.badge_radius}px;background:${esc(bg)};color:${esc(color)};font-size:${style.tiny_size}px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;line-height:1.2;">${esc(text)}</span>`;
}

function paragraph(ctx, html, { muted = false, size = null, margin = '0 0 14px' } = {}) {
	return `<p style="margin:${margin};font-size:${size || ctx.style.body_size}px;line-height:1.65;color:${muted ? esc(ctx.colors.muted) : esc(ctx.colors.text)};">${html}</p>`;
}

function detailsTable(ctx, rows) {
	if (!rows?.length) return '';
	const { colors, style } = ctx;
	const valueSize = Math.max(11, style.body_size - 1);
	const body = rows
		.map((row, index) => {
			const border = index ? `border-top:1px solid ${esc(colors.border_soft)};` : '';
			return `<tr>
				<td style="padding:11px 14px;width:38%;vertical-align:top;font-size:${style.tiny_size}px;line-height:1.45;word-break:break-word;color:${esc(colors.muted)};${border}">${esc(row.label)}</td>
				<td style="padding:11px 14px;vertical-align:top;font-size:${valueSize}px;line-height:1.5;font-weight:600;word-break:break-word;color:${esc(colors.text)};${border}">${row.html}</td>
			</tr>`;
		})
		.join('');
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;margin:18px 0 16px;border-collapse:separate;border:${style.table_border_width}px solid ${esc(colors.table_border_color)};border-radius:${style.table_radius}px;overflow:hidden;background:${esc(colors.card_bg)};">
		${body}
	</table>`;
}

function infoBox(ctx, template) {
	const html = multilineHtml(ctx, template);
	if (!html.trim()) return '';
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:4px 0 16px;border-collapse:separate;border:${ctx.style.info_border_width}px solid ${esc(ctx.colors.info_border_color)};background:${esc(ctx.colors.box_bg)};border-radius:${ctx.style.box_radius}px;">
		<tr><td style="padding:14px 16px;font-size:${ctx.style.small_size}px;line-height:1.65;color:${esc(ctx.colors.muted)};">${html}</td></tr>
	</table>`;
}

function messageBox(ctx, text, label) {
	if (!String(text || '').trim()) return '';
	const { colors, style } = ctx;
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:4px 0 16px;border-collapse:separate;background:${esc(colors.box_bg)};border-left:${style.message_border_width}px solid ${esc(colors.message_border_color)};border-radius:${style.message_box_radius}px;">
		<tr><td style="padding:14px 16px;">
			<div style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${esc(colors.muted)};">${esc(label)}</div>
			<div style="font-size:${Math.max(11, style.body_size - 1)}px;line-height:1.65;color:${esc(colors.text)};word-break:break-word;">${esc(text).replace(/\r?\n/g, '<br>')}</div>
		</td></tr>
	</table>`;
}

function changesBox(ctx, changes) {
	if (!changes?.length) return '';
	const { colors, style } = ctx;
	const rows = changes
		.map(
			(change) =>
				`<div style="margin:0 0 6px;font-size:${Math.max(11, style.body_size - 1)}px;line-height:1.6;color:${esc(colors.text)};"><strong>${esc(ctx.labels[change.key] || change.label)} :</strong> <span style="color:${esc(colors.muted)};text-decoration:line-through;">${esc(change.before)}</span> &rarr; <strong>${esc(change.after)}</strong></div>`
		)
		.join('');
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:4px 0 16px;border-collapse:separate;background:${esc(colors.changes_bg)};border-left:${style.changes_border_width}px solid ${esc(colors.changes_border_color)};border-radius:${style.changes_box_radius}px;">
		<tr><td style="padding:14px 16px;">
			<div style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${esc(colors.changes_text)};">${esc(ctx.labels.changes)}</div>
			${rows}
		</td></tr>
	</table>`;
}

function button(ctx, url, label) {
	const { colors, style } = ctx;
	return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 10px;">
		<tr>
			<td style="border-radius:${style.button_radius}px;background:${esc(colors.button_bg)};">
				<a href="${esc(url || '#')}" style="display:inline-block;padding:13px 24px;border-radius:${style.button_radius}px;font-size:${Math.max(11, style.body_size - 1)}px;font-weight:700;line-height:1.2;color:${esc(colors.button_text)};text-decoration:none;">${esc(label)}</a>
			</td>
		</tr>
	</table>`;
}

function secondaryLinks(ctx, tpl) {
	const links = [];
	for (const key of ['secondary1', 'secondary2']) {
		const label = hello(ctx, tpl[`${key}_label`]);
		if (!label) continue;
		const url = helloUrl(ctx, tpl[`${key}_url`]);
		links.push(
			`<a href="${esc(url || '#')}" style="color:${esc(ctx.colors.text)};text-decoration:underline;">${esc(label)}</a>`
		);
	}
	if (!links.length) return '';
	return `<p style="margin:0 0 8px;font-size:${ctx.style.small_size}px;line-height:1.6;color:${esc(ctx.colors.muted)};">${links.join(' &nbsp;·&nbsp; ')}</p>`;
}

function ctaBlock(ctx) {
	const label = hello(ctx, ctx.tpl.cta_label);
	if (!label) return '';
	return button(ctx, helloUrl(ctx, ctx.tpl.cta_url), label);
}

function resolveLogoImageUrl(value, siteUrl) {
	const raw = String(value || '').trim();
	if (!raw) return '';
	if (/^(https?:\/\/|data:image\/)/i.test(raw)) return raw;
	return `${siteUrl}${raw.startsWith('/') ? '' : '/'}${raw}`;
}

function renderLayout(ctx, { title, preheader, badge = '', content = '', footerNote = '' }) {
	const { brand, style, colors } = ctx;
	const host = brand.host;
	const phoneHrefValue = /^(tel:|https?:|mailto:)/i.test(brand.phoneHref)
		? brand.phoneHref
		: phoneHref(brand.phone);
	const cardWidth = style.max_width;
	const logoImageSrc = resolveLogoImageUrl(style.logo_image, brand.siteUrl);
	const logoHtml = logoImageSrc
		? `<a href="${esc(brand.siteUrl)}" style="text-decoration:none;"><img src="${esc(logoImageSrc)}" alt="${esc(brand.line1)}&#10;${esc(brand.line2)}" height="${style.logo_image_height}" style="display:block;height:${style.logo_image_height}px;width:auto;max-width:none;border:0;outline:none;text-decoration:none;font-family:${esc(style.font_family)};font-size:${style.logo_size}px;font-weight:800;line-height:1.12;color:${esc(colors.header_text)};white-space:pre-line;" /></a>`
		: `<a href="${esc(brand.siteUrl)}" style="text-decoration:none;color:${esc(colors.header_text)};font-size:${style.logo_size}px;font-weight:800;line-height:1.12;letter-spacing:-.01em;">${esc(brand.line1)}<br>${esc(brand.line2)}</a>`;
	const dividerHeight = Math.max(24, Math.round(logoImageSrc ? style.logo_image_height : style.logo_size * 2.24));
	const authorLine = [brand.authorPrefix, brand.authorName].filter(Boolean).join(' ').trim();
	return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:${esc(colors.page_bg)};overflow-x:hidden;-webkit-text-size-adjust:100%;">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(preheader || title)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse;background:${esc(colors.page_bg)};">
	<tr>
		<td align="center" style="padding:24px 12px;">
			<table role="presentation" width="${cardWidth}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${cardWidth}px;table-layout:fixed;box-sizing:border-box;background:${esc(colors.card_bg)};border:${style.card_border_width}px solid ${esc(colors.card_border_color)};border-radius:${style.card_radius}px;overflow:hidden;border-collapse:separate;font-family:${esc(style.font_family)};">
				<tr>
					<td style="background:${esc(colors.header_bg)};padding:26px 32px 24px;border-radius:${style.header_radius}px ${style.header_radius}px 0 0;overflow:hidden;">
						<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
							<tr>
								<td valign="middle" style="vertical-align:middle;padding:0;width:1%;white-space:nowrap;">
									${logoHtml}
								</td>
								<td valign="middle" style="vertical-align:middle;width:${style.header_divider_width}px;padding:0 ${style.header_divider_gap}px;">
									<div style="width:${style.header_divider_width}px;height:${dividerHeight}px;background:${esc(colors.header_divider_color)};font-size:0;line-height:0;">&nbsp;</div>
								</td>
								<td valign="middle" style="vertical-align:middle;padding:0;">
									<div style="font-size:${style.tagline_size}px;font-weight:${style.tagline_weight};line-height:${style.tagline_line_height};letter-spacing:${style.tagline_letter_spacing}px;text-transform:none;color:${esc(colors.accent)};">${esc(brand.tagline)}</div>
									${authorLine ? `<div style="margin-top:${style.tagline_gap}px;font-size:${style.tagline_size}px;font-weight:${style.tagline_weight};line-height:${style.tagline_line_height};letter-spacing:${style.tagline_letter_spacing}px;text-transform:none;color:${esc(colors.accent)};">${esc(authorLine)}</div>` : ''}
								</td>
							</tr>
						</table>
					</td>
				</tr>
				<tr>
					<td style="padding:32px 32px 12px;">
						${badge}
						<h1 style="margin:0 0 18px;font-size:${style.heading_size}px;line-height:1.32;font-weight:700;color:${esc(colors.heading)};">${esc(title)}</h1>
						${content}
					</td>
				</tr>
				<tr>
					<td style="padding:8px 32px 28px;">
						<div style="border-top:1px solid ${esc(colors.border)};padding-top:20px;font-size:${style.small_size}px;line-height:1.65;color:${esc(colors.muted)};">
							<strong style="color:${esc(colors.text)};">${esc(brand.line1)} ${esc(brand.line2)}</strong><br>
							${esc(brand.address)}<br>
							<a href="${esc(phoneHrefValue)}" style="color:${esc(colors.muted)};text-decoration:underline;">${esc(brand.phone)}</a> · <a href="mailto:${esc(brand.email)}" style="color:${esc(colors.muted)};text-decoration:underline;">${esc(brand.email)}</a><br>
							<a href="${esc(brand.siteUrl)}" style="color:${esc(colors.muted)};text-decoration:underline;">${esc(host)}</a>
							${footerNote ? `<br><span style="font-size:${Math.max(10, style.small_size - 1)}px;color:${esc(colors.footer_note)};">${footerNote}</span>` : ''}
						</div>
					</td>
				</tr>
			</table>
		</td>
	</tr>
</table>
</body>
</html>`;
}

function textFooter(ctx, footerNote = '') {
	const { brand } = ctx;
	const lines = [
		'',
		'--',
		`${brand.line1} ${brand.line2}`,
		brand.address,
		`${brand.phone} · ${brand.email}`,
		brand.siteUrl
	];
	if (footerNote) lines.push(footerNote);
	return lines.join('\n');
}

function addressRow(ctx) {
	return { label: ctx.labels.location, html: esc(ctx.brand.address), text: ctx.brand.address };
}

function appointmentRows(ctx, appt, { withAddress = true } = {}) {
	const rows = [];
	if (appt.reference) {
		rows.push({ label: ctx.labels.reference, html: esc(appt.reference), text: appt.reference });
	}
	if (appt.gift) {
		rows.push({ label: ctx.labels.gift, html: esc('Bon cadeau'), text: 'Bon cadeau' });
		if (appt.recipientFullName) {
			rows.push({ label: ctx.labels.recipient, html: esc(appt.recipientFullName), text: appt.recipientFullName });
		}
		if (appt.recipientEmail) {
			rows.push({
				label: ctx.labels.recipient_email,
				html: `<a href="${esc(contactEmailHref(appt.recipientEmail))}" style="color:${esc(ctx.colors.text)};text-decoration:underline;">${esc(appt.recipientEmail)}</a>`,
				text: appt.recipientEmail
			});
		}
		if (appt.recipientPhone) {
			rows.push({
				label: ctx.labels.recipient_phone,
				html: `<a href="${esc(phoneHref(appt.recipientPhone))}" style="color:${esc(ctx.colors.text)};text-decoration:underline;">${esc(appt.recipientPhone)}</a>`,
				text: appt.recipientPhone
			});
		}
		if (appt.notifyRecipient && appt.notifyDateLabel) {
			rows.push({ label: ctx.labels.notify_date, html: esc(appt.notifyDateLabel), text: appt.notifyDateLabel });
		}
	} else {
		rows.push({ label: ctx.labels.date, html: esc(appt.dateLabel), text: appt.dateLabel });
		rows.push({ label: ctx.labels.slot, html: esc(appt.slotLabel), text: appt.slotLabel });
	}
	rows.push({ label: ctx.labels.course, html: esc(appt.course), text: appt.course });
	rows.push({ label: ctx.labels.participants, html: esc(appt.participants), text: appt.participants });
	if (appt.amountLabel) {
		rows.push({ label: ctx.labels.amount, html: esc(appt.amountLabel), text: appt.amountLabel });
	}
	if (appt.refundDeadlineLabel) {
		rows.push({
			label: ctx.labels.refund_deadline,
			html: esc(appt.refundDeadlineLabel),
			text: appt.refundDeadlineLabel
		});
	}
	if (withAddress) rows.push(addressRow(ctx));
	return rows;
}

function contactRows(ctx, contact) {
	const { name, firstname, email, phone, subject } = contact;
	const fullName = `${firstname || ''} ${name || ''}`.trim() || '—';
	const mail = String(email || '').trim();
	const tel = String(phone || '').trim();
	return [
		{ label: ctx.labels.name, html: esc(fullName), text: fullName },
		{
			label: ctx.labels.email,
			html: mail
				? `<a href="${esc(contactEmailHref(mail))}" style="color:${esc(ctx.colors.text)};text-decoration:underline;">${esc(mail)}</a>`
				: '—',
			text: mail || '—'
		},
		{
			label: ctx.labels.phone,
			html: tel
				? `<a href="${esc(phoneHref(tel))}" style="color:${esc(ctx.colors.text)};text-decoration:underline;">${esc(tel)}</a>`
				: '—',
			text: tel || '—'
		},
		{ label: ctx.labels.subject, html: esc(subject || '—'), text: subject || '—' }
	];
}

function composeHtml(ctx, { title, preheader, rows = [], message = '', messageLabel = '', changes = null, showInfo = true }) {
	const tpl = ctx.tpl;
	const parts = [];
	const greeting = helloHtml(ctx, tpl.greeting);
	if (greeting.trim()) parts.push(paragraph(ctx, greeting));
	const intro = multilineHtml(ctx, tpl.intro);
	if (intro.trim()) parts.push(paragraph(ctx, intro));
	if (changes?.length) parts.push(changesBox(ctx, changes));
	if (rows?.length) parts.push(detailsTable(ctx, rows));
	if (message && String(message).trim()) parts.push(messageBox(ctx, message, messageLabel));
	if (showInfo) parts.push(infoBox(ctx, tpl.info));
	parts.push(ctaBlock(ctx));
	parts.push(secondaryLinks(ctx, tpl));
	const footerNote = multilineHtml(ctx, tpl.footer_note);
	return renderLayout(ctx, {
		title,
		preheader: hello(ctx, tpl.preheader) || title,
		badge: badgeHtml(ctx),
		content: parts.filter(Boolean).join(''),
		footerNote
	});
}

function composeText(
	ctx,
	{ title, rows = [], message = '', messageLabel = '', changes = null, showInfo = true }
) {
	const tpl = ctx.tpl;
	const lines = [title, ''];
	const greeting = hello(ctx, tpl.greeting);
	if (greeting) lines.push(greeting, '');
	const intro = hello(ctx, tpl.intro);
	if (intro) lines.push(intro, '');
	if (changes?.length) {
		lines.push(`${ctx.labels.changes} :`);
		for (const change of changes) {
			lines.push(`- ${ctx.labels[change.key] || change.label} : ${change.before} → ${change.after}`);
		}
		lines.push('');
	}
	if (rows?.length) {
		for (const row of rows) lines.push(`${row.label} : ${row.text}`);
		lines.push('');
	}
	if (message && String(message).trim()) lines.push(`${messageLabel} :`, String(message), '');
	if (showInfo) {
		const info = hello(ctx, tpl.info);
		if (info) lines.push(info, '');
	}
	const ctaLabel = hello(ctx, tpl.cta_label);
	if (ctaLabel) {
		const ctaUrl = helloUrl(ctx, tpl.cta_url);
		lines.push(ctaUrl ? `${ctaLabel} : ${ctaUrl}` : ctaLabel, '');
	}
	const secondary = [];
	for (const key of ['secondary1', 'secondary2']) {
		const label = hello(ctx, tpl[`${key}_label`]);
		if (!label) continue;
		const url = helloUrl(ctx, tpl[`${key}_url`]);
		if (!url) secondary.push(label);
		else if (/^(mailto:|tel:)/i.test(url)) {
			const plainTarget = url.replace(/^mailto:/i, '').trim().toLowerCase();
			const plainLabel = label.trim().toLowerCase();
			secondary.push(
				plainTarget === plainLabel || /@/.test(label) || /^[+\d\s().-]+$/.test(label)
					? label
					: `${label} (${url})`
			);
		} else if (url.toLowerCase() === label.trim().toLowerCase()) secondary.push(label);
		else secondary.push(`${label} : ${url}`);
	}
	if (secondary.length) lines.push(secondary.join(' · '), '');
	const footerNote = hello(ctx, tpl.footer_note);
	return lines.join('\n').replace(/\n+$/, '') + '\n' + textFooter(ctx, footerNote);
}

function subjectFor(ctx) {
	return requiredText(ctx, 'subject') || `${ctx.brand.line1} ${ctx.brand.line2}`;
}

function titleFor(ctx) {
	return requiredText(ctx, 'title');
}

/* ------------------------------------------------------------------ */
/* 1. Notification à l'atelier (message de contact / demande de RDV)  */
/* ------------------------------------------------------------------ */

export function adminContactTemplate({
	name,
	firstname,
	email,
	phone,
	subject,
	message,
	appointment = null,
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null,
	catalog = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const templateId = appointment ? 'booking_admin' : 'contact_admin';
	const vars = buildVars({
		brand,
		contact: { name, firstname, email, phone },
		appointment: appointment || null,
		message,
		subject,
		catalog
	});
	const ctx = createContext({ emails, brand, vars, templateId, theme });
	const rows = contactRows(ctx, { name, firstname, email, phone, subject });
	if (appointment) {
		const appt = formatAppointment(appointment, catalog);
		if (appt.reference) rows.push({ label: ctx.labels.reference, html: esc(appt.reference), text: appt.reference });
		if (appt.gift) {
			rows.push({ label: ctx.labels.gift, html: esc('Bon cadeau'), text: 'Bon cadeau' });
			if (appt.recipientFullName) {
				rows.push({ label: ctx.labels.recipient, html: esc(appt.recipientFullName), text: appt.recipientFullName });
			}
			if (appt.recipientEmail) {
				rows.push({
					label: ctx.labels.recipient_email,
					html: `<a href="${esc(contactEmailHref(appt.recipientEmail))}" style="color:${esc(ctx.colors.text)};text-decoration:underline;">${esc(appt.recipientEmail)}</a>`,
					text: appt.recipientEmail
				});
			}
			if (appt.recipientPhone) {
				rows.push({
					label: ctx.labels.recipient_phone,
					html: `<a href="${esc(phoneHref(appt.recipientPhone))}" style="color:${esc(ctx.colors.text)};text-decoration:underline;">${esc(appt.recipientPhone)}</a>`,
					text: appt.recipientPhone
				});
			}
			if (appt.notifyRecipient && appt.notifyDateLabel) {
				rows.push({ label: ctx.labels.notify_date, html: esc(appt.notifyDateLabel), text: appt.notifyDateLabel });
			}
		} else {
			if (appt.dateLower) rows.push({ label: ctx.labels.date_requested, html: esc(appt.dateLabel), text: appt.dateLabel });
			rows.push({ label: ctx.labels.slot, html: esc(appt.slotLabel), text: appt.slotLabel });
		}
		rows.push({ label: ctx.labels.course, html: esc(appt.course), text: appt.course });
		rows.push({ label: ctx.labels.participants, html: esc(appt.participants), text: appt.participants });
		if (appt.amountLabel) rows.push({ label: ctx.labels.amount, html: esc(appt.amountLabel), text: appt.amountLabel });
	}
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, {
			title,
			rows,
			message,
			messageLabel: ctx.labels.admin_message,
			showInfo: false
		}),
		text: composeText(ctx, {
			title,
			rows,
			message,
			messageLabel: ctx.labels.admin_message,
			showInfo: false
		})
	};
}

/* ------------------------------------------------------------------ */
/* 2. Accusé de réception au visiteur                                 */
/* ------------------------------------------------------------------ */

export function visitorAckTemplate({
	name,
	firstname,
	email,
	subject,
	message,
	appointment = null,
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null,
	catalog = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const templateId = appointment ? 'booking_ack' : 'contact_ack';
	const vars = buildVars({
		brand,
		contact: { name, firstname, email },
		appointment: appointment || null,
		message,
		subject,
		catalog
	});
	const ctx = createContext({ emails, brand, vars, templateId, theme });
	const rows = appointment ? appointmentRows(ctx, formatAppointment(appointment, catalog)) : [];
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, {
			title,
			rows,
			message,
			messageLabel: ctx.labels.visitor_message
		}),
		text: composeText(ctx, {
			title,
			rows,
			message,
			messageLabel: ctx.labels.visitor_message
		})
	};
}

/* ------------------------------------------------------------------ */
/* 3. Rendez-vous confirmé                                            */
/* ------------------------------------------------------------------ */

export function appointmentConfirmedTemplate({ appointment, brand: rawBrand, identity, siteUrl, emails, theme = null, catalog = null }) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const appt = formatAppointment(appointment, catalog);
	const vars = buildVars({ brand, contact: appointment, appointment, catalog });
	const ctx = createContext({ emails, brand, vars, templateId: 'confirmed', theme });
	const rows = appointmentRows(ctx, appt);
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows }),
		text: composeText(ctx, { title, rows })
	};
}

/* ------------------------------------------------------------------ */
/* 4. Rendez-vous annulé                                              */
/* ------------------------------------------------------------------ */

export function appointmentCancelledTemplate({ appointment, brand: rawBrand, identity, siteUrl, emails, theme = null, catalog = null }) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const appt = formatAppointment(appointment, catalog);
	const vars = buildVars({ brand, contact: appointment, appointment, catalog });
	const ctx = createContext({ emails, brand, vars, templateId: 'cancelled', theme });
	const rows = appointmentRows(ctx, appt, { withAddress: false });
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows }),
		text: composeText(ctx, { title, rows })
	};
}

/* ------------------------------------------------------------------ */
/* 5. Rendez-vous modifié                                             */
/* ------------------------------------------------------------------ */

export function appointmentUpdatedTemplate({
	appointment,
	changes = [],
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null,
	catalog = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const appt = formatAppointment(appointment, catalog);
	const vars = buildVars({ brand, contact: appointment, appointment, catalog });
	const ctx = createContext({ emails, brand, vars, templateId: 'updated', theme });
	const rows = appointmentRows(ctx, appt);
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows, changes }),
		text: composeText(ctx, { title, rows, changes })
	};
}

/* ------------------------------------------------------------------ */
/* 6. Rappel avant le cours                                           */
/* ------------------------------------------------------------------ */

export function appointmentReminderTemplate({ appointment, brand: rawBrand, identity, siteUrl, emails, theme = null, catalog = null }) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const appt = formatAppointment(appointment, catalog);
	const vars = buildVars({ brand, contact: appointment, appointment, catalog });
	const ctx = createContext({ emails, brand, vars, templateId: 'reminder', theme });
	const rows = appointmentRows(ctx, appt);
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows }),
		text: composeText(ctx, { title, rows })
	};
}

/* ------------------------------------------------------------------ */
/* 7. Demande confirmée : paiement à effectuer                        */
/* ------------------------------------------------------------------ */

export function appointmentPaymentRequestTemplate({
	appointment,
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null,
	catalog = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const appt = formatAppointment(appointment, catalog);
	const vars = buildVars({ brand, contact: appointment, appointment, catalog });
	const ctx = createContext({ emails, brand, vars, templateId: 'payment_request', theme });
	const rows = appointmentRows(ctx, appt, { withAddress: false });
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows }),
		text: composeText(ctx, { title, rows })
	};
}

/* ------------------------------------------------------------------ */
/* 8. Cadeau : information envoyée au destinataire                    */
/* ------------------------------------------------------------------ */

export function appointmentGiftNotificationTemplate({
	appointment,
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null,
	catalog = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const appt = formatAppointment(appointment, catalog);
	const vars = buildVars({ brand, contact: appointment, appointment, catalog });
	const ctx = createContext({ emails, brand, vars, templateId: 'gift_notification', theme });
	const rows = [];
	if (appt.reference) {
		rows.push({ label: ctx.labels.reference, html: esc(appt.reference), text: appt.reference });
	}
	rows.push({ label: ctx.labels.course, html: esc(appt.course), text: appt.course });
	rows.push({ label: ctx.labels.participants, html: esc(appt.participants), text: appt.participants });
	if (appt.fullName) {
		rows.push({ label: ctx.labels.offered_by, html: esc(appt.fullName), text: appt.fullName });
	}
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows }),
		text: composeText(ctx, { title, rows })
	};
}

/* ------------------------------------------------------------------ */
/* 9. Demande à décaler : inviter à choisir une autre date            */
/* ------------------------------------------------------------------ */

export function appointmentRescheduleTemplate({
	appointment,
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null,
	catalog = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const appt = formatAppointment(appointment, catalog);
	const vars = buildVars({ brand, contact: appointment, appointment, catalog });
	const ctx = createContext({ emails, brand, vars, templateId: 'reschedule', theme });
	const rows = appointmentRows(ctx, appt, { withAddress: false });
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows }),
		text: composeText(ctx, { title, rows })
	};
}

/* ------------------------------------------------------------------ */
/* 10. Demande refusée                                                */
/* ------------------------------------------------------------------ */

export function appointmentRefusedTemplate({
	appointment,
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null,
	catalog = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const appt = formatAppointment(appointment, catalog);
	const vars = buildVars({ brand, contact: appointment, appointment, catalog });
	const ctx = createContext({ emails, brand, vars, templateId: 'refused', theme });
	const rows = appointmentRows(ctx, appt, { withAddress: false });
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows }),
		text: composeText(ctx, { title, rows })
	};
}

/* ------------------------------------------------------------------ */
/* 11. Réponse à un message de contact                                */
/* ------------------------------------------------------------------ */

export function contactReplyTemplate({
	subject = '',
	body = '',
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const settings = resolveEmailColors(emails, theme);
	const style = settings.style;
	const colors = style.colors;
	const text = String(body || '').trim();
	const paragraphs = text
		.split(/\n{2,}/)
		.map((chunk) => chunk.trim())
		.filter(Boolean)
		.map(
			(chunk) =>
				`<p style="margin:0 0 14px;font-size:${style.body_size}px;line-height:1.65;color:#24211d;">${esc(chunk).replace(/\r?\n/g, '<br>')}</p>`
		)
		.join('');
	const logoImage = resolveLogoImageUrl(style.logo_image, brand.siteUrl);
	const logoHtml = logoImage
		? `<img src="${esc(logoImage)}" alt="${esc(brand.line1)} ${esc(brand.line2)}" height="${Math.min(44, style.logo_image_height || 44)}" style="display:block;height:${Math.min(44, style.logo_image_height || 44)}px;width:auto;border:0;outline:none;text-decoration:none;">`
		: `<span style="display:block;font-family:${esc(style.font_family)};font-size:18px;font-weight:800;line-height:1.12;color:${esc(colors.heading)};white-space:nowrap;">${esc(brand.line1)}<br>${esc(brand.line2)}</span>`;
	const activity = [
		brand.tagline,
		brand.authorPrefix && brand.authorName ? `${brand.authorPrefix} ${brand.authorName}` : brand.authorName
	]
		.filter(Boolean)
		.join(' ');
	const phoneHrefValue = /^(tel:|https?:|mailto:)/i.test(brand.phoneHref)
		? brand.phoneHref
		: phoneHref(brand.phone);
	const signatureHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
		<tr>
			<td valign="middle" style="vertical-align:middle;padding:0 12px 0 0;width:1%;white-space:nowrap;">${logoHtml}</td>
			<td valign="middle" style="vertical-align:middle;padding:0 12px;border-left:1px solid #e5e7eb;font-size:12px;line-height:1.55;color:#57534e;">
				<strong style="color:#14110e;">${esc(brand.tagline || 'Atelier de mosaïque')}</strong><br>
				${brand.authorPrefix || brand.authorName ? esc(`${brand.authorPrefix || ''} ${brand.authorName || ''}`.trim()) : ''}
			</td>
			<td valign="middle" style="vertical-align:middle;padding:0 0 0 12px;border-left:1px solid #e5e7eb;font-size:12px;line-height:1.55;color:#6f6a63;">
				${esc(brand.address)}<br>
				<a href="${esc(phoneHrefValue)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.phone)}</a> ·
				<a href="mailto:${esc(brand.email)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.email)}</a><br>
				<a href="${esc(brand.siteUrl)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.host)}</a>
			</td>
		</tr>
	</table>`;
	const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(subject || brand.line1 + ' ' + brand.line2)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:640px;margin:0 auto;padding:24px 16px;font-family:${esc(style.font_family)};font-size:${style.body_size}px;line-height:1.65;color:#24211d;">
${paragraphs}
<div style="margin-top:28px;padding-top:16px;border-top:1px solid #e9e4dc;font-family:${esc(style.font_family)};">
${signatureHtml}
</div>
</div>
</body>
</html>`;
	const signatureText = [
		`${brand.line1} ${brand.line2} | ${activity}`,
		`${brand.address} | ${brand.phone} · ${brand.email} | ${brand.host}`
	]
		.filter(Boolean)
		.join('\n');
	return {
		subject:
			String(subject || '').trim() || `Réponse à votre message — ${brand.line1} ${brand.line2}`,
		html,
		text: `${text}\n\n--\n${signatureText}`
	};
}

/* ------------------------------------------------------------------ */
/* 12. Lien magique de connexion membre                               */
/* ------------------------------------------------------------------ */

export function magicLinkTemplate({
	email = '',
	url = '',
	expiresMinutes = 30,
	nextLabel = '',
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const settings = resolveEmailColors(emails, theme);
	const style = settings.style;
	const colors = style.colors;
	const subject = `Votre lien de connexion — ${brand.line1} ${brand.line2}`;
	const logoImage = resolveLogoImageUrl(style.logo_image, brand.siteUrl);
	const logoHtml = logoImage
		? `<img src="${esc(logoImage)}" alt="${esc(brand.line1)} ${esc(brand.line2)}" height="${Math.min(44, style.logo_image_height || 44)}" style="display:block;height:${Math.min(44, style.logo_image_height || 44)}px;width:auto;border:0;outline:none;text-decoration:none;">`
		: `<span style="display:block;font-family:${esc(style.font_family)};font-size:18px;font-weight:800;line-height:1.12;color:${esc(colors.heading)};white-space:nowrap;">${esc(brand.line1)}<br>${esc(brand.line2)}</span>`;
	const phoneHrefValue = /^(tel:|https?:|mailto:)/i.test(brand.phoneHref)
		? brand.phoneHref
		: phoneHref(brand.phone);
	const signatureHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
		<tr>
			<td valign="middle" style="vertical-align:middle;padding:0 12px 0 0;width:1%;white-space:nowrap;">${logoHtml}</td>
			<td valign="middle" style="vertical-align:middle;padding:0 12px;border-left:1px solid #e5e7eb;font-size:12px;line-height:1.55;color:#57534e;">
				<strong style="color:#14110e;">${esc(brand.tagline || 'Atelier de mosaïque')}</strong><br>
				${brand.authorPrefix || brand.authorName ? esc(`${brand.authorPrefix || ''} ${brand.authorName || ''}`.trim()) : ''}
			</td>
			<td valign="middle" style="vertical-align:middle;padding:0 0 0 12px;border-left:1px solid #e5e7eb;font-size:12px;line-height:1.55;color:#6f6a63;">
				${esc(brand.address)}<br>
				<a href="${esc(phoneHrefValue)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.phone)}</a> —
				<a href="mailto:${esc(brand.email)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.email)}</a><br>
				<a href="${esc(brand.siteUrl)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.host)}</a>
			</td>
		</tr>
	</table>`;
	const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:640px;margin:0 auto;padding:24px 16px;font-family:${esc(style.font_family)};font-size:${style.body_size}px;line-height:1.65;color:#24211d;">
	<p style="margin:0 0 14px;">Bonjour,</p>
	<p style="margin:0 0 14px;">Vous avez demandé à vous connecter à votre espace membre <strong>${esc(brand.line1)} ${esc(brand.line2)}</strong> avec l’adresse <strong>${esc(email)}</strong>.</p>
	<p style="margin:0 0 18px;">Cliquez sur le bouton ci-dessous pour vous connecter. Ce lien est valable ${Math.max(1, Math.round(Number(expiresMinutes) || 30))} minutes et ne peut être utilisé qu’une seule fois.</p>
	<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 18px;"><tr><td>
		<a href="${esc(url)}" style="display:inline-block;padding:13px 22px;border-radius:${Math.max(4, style.button_radius || 8)}px;background:${esc(colors.button_bg || '#111827')};color:${esc(colors.button_text || '#ffffff')};font-weight:700;text-decoration:none;">${esc(nextLabel ? `Se connecter et ${nextLabel}` : 'Me connecter')}</a>
	</td></tr></table>
	<p style="margin:0 0 14px;font-size:${style.small_size}px;color:${esc(colors.muted)};">Si le bouton ne fonctionne pas, copiez-collez ce lien dans votre navigateur :<br><span style="word-break:break-all;color:${esc(colors.text)};">${esc(url)}</span></p>
	<p style="margin:0 0 14px;font-size:${style.small_size}px;color:${esc(colors.muted)};">Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet e-mail en toute sécurité.</p>
	<div style="margin-top:28px;padding-top:16px;border-top:1px solid #e9e4dc;font-family:${esc(style.font_family)};">${signatureHtml}</div>
</div>
</body>
</html>`;
	const text = [
		'Bonjour,',
		'',
		`Vous avez demandé à vous connecter à votre espace membre ${brand.line1} ${brand.line2} avec l’adresse ${email}.`,
		`Ouvrez ce lien pour vous connecter (valable ${Math.max(1, Math.round(Number(expiresMinutes) || 30))} minutes, à usage unique) :`,
		url,
		'',
		'Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.',
		'',
		`${brand.line1} ${brand.line2} — ${brand.address} — ${brand.phone} — ${brand.email}`
	].join('\n');
	return { subject, html, text, url };
}

/* ------------------------------------------------------------------ */
/* 13. E-mail de bienvenue membre                                     */
/* ------------------------------------------------------------------ */

export function memberWelcomeTemplate({
	email = '',
	name = '',
	subject = '',
	message = '',
	loginUrl = '',
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const settings = resolveEmailColors(emails, theme);
	const style = settings.style;
	const colors = style.colors;
	const finalSubject =
		String(subject || '').trim() || `Bienvenue - ${brand.line1} ${brand.line2}`;
	const logoImage = resolveLogoImageUrl(style.logo_image, brand.siteUrl);
	const logoHtml = logoImage
		? `<img src="${esc(logoImage)}" alt="${esc(brand.line1)} ${esc(brand.line2)}" height="${Math.min(44, style.logo_image_height || 44)}" style="display:block;height:${Math.min(44, style.logo_image_height || 44)}px;width:auto;border:0;outline:none;text-decoration:none;">`
		: `<span style="display:block;font-family:${esc(style.font_family)};font-size:18px;font-weight:800;line-height:1.12;color:${esc(colors.heading)};white-space:nowrap;">${esc(brand.line1)}<br>${esc(brand.line2)}</span>`;
	const phoneHrefValue = /^(tel:|https?:|mailto:)/i.test(brand.phoneHref)
		? brand.phoneHref
		: phoneHref(brand.phone);
	const signatureHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
		<tr>
			<td valign="middle" style="vertical-align:middle;padding:0 12px 0 0;width:1%;white-space:nowrap;">${logoHtml}</td>
			<td valign="middle" style="vertical-align:middle;padding:0 12px;border-left:1px solid #e5e7eb;font-size:12px;line-height:1.55;color:#57534e;">
				<strong style="color:#14110e;">${esc(brand.tagline || 'Atelier de mosaïque')}</strong><br>
				${brand.authorPrefix || brand.authorName ? esc(`${brand.authorPrefix || ''} ${brand.authorName || ''}`.trim()) : ''}
			</td>
			<td valign="middle" style="vertical-align:middle;padding:0 0 0 12px;border-left:1px solid #e5e7eb;font-size:12px;line-height:1.55;color:#6f6a63;">
				${esc(brand.address)}<br>
				<a href="${esc(phoneHrefValue)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.phone)}</a> -
				<a href="mailto:${esc(brand.email)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.email)}</a><br>
				<a href="${esc(brand.siteUrl)}" style="color:#6f6a63;text-decoration:none;">${esc(brand.host)}</a>
			</td>
		</tr>
	</table>`;
	const safeMessage = String(message || '').trim();
	const paragraphsHtml = safeMessage
		? safeMessage
				.split(/\n{2,}/)
				.map((block) => {
					const lines = block.split(/\r?\n/).map((line) => esc(line));
					return `<p style="margin:0 0 14px;">${lines.join('<br>')}</p>`;
				})
				.join('\n')
		: `<p style="margin:0 0 14px;">Bonjour${name ? ` ${esc(name)}` : ''},</p>`;
	const buttonHtml = loginUrl
		? `	<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 18px;"><tr><td>
		<a href="${esc(loginUrl)}" style="display:inline-block;padding:13px 22px;border-radius:${Math.max(4, style.button_radius || 8)}px;background:${esc(colors.button_bg || '#111827')};color:${esc(colors.button_text || '#ffffff')};font-weight:700;text-decoration:none;">Accéder à mon espace</a>
	</td></tr></table>`
		: '';
	const linkHtml = loginUrl
		? `<p style="margin:0 0 14px;font-size:${style.small_size}px;color:${esc(colors.muted)};">Si le bouton ne fonctionne pas, copiez-collez ce lien dans votre navigateur :<br><span style="word-break:break-all;color:${esc(colors.text)};">${esc(loginUrl)}</span></p>`
		: '';
	const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(finalSubject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:640px;margin:0 auto;padding:24px 16px;font-family:${esc(style.font_family)};font-size:${style.body_size}px;line-height:1.65;color:#24211d;">
${paragraphsHtml}
${buttonHtml}
${linkHtml}
<div style="margin-top:28px;padding-top:16px;border-top:1px solid #e9e4dc;font-family:${esc(style.font_family)};">${signatureHtml}</div>
</div>
</body>
</html>`;
	const text = [
		safeMessage || `Bonjour${name ? ` ${name}` : ''},`,
		'',
		...(loginUrl
			? ['Pour accéder à votre espace, ouvrez ce lien de connexion (valable 30 minutes) :', loginUrl, '']
			: []),
		`${brand.line1} ${brand.line2} - ${brand.address} - ${brand.phone} - ${brand.email}`
	]
		.filter((line, index, list) => !(line === '' && list[index - 1] === ''))
		.join('\n');
	return { subject: finalSubject, html, text, loginUrl };
}

/* ------------------------------------------------------------------ */
/* 14. E-mails de commande boutique                                   */
/* ------------------------------------------------------------------ */

function formatOrder(order = {}) {
	const rawItems = Array.isArray(order.items) ? order.items : [];
	const currency = String(order.currency || 'eur').trim() || 'eur';
	const items = rawItems.map((item) => {
		const quantity = Math.max(1, Math.round(Number(item?.quantity) || 1));
		const unitPriceCents = Math.max(0, Math.round(Number(item?.price_cents) || 0));
		const lineTotalCents = unitPriceCents * quantity;
		return {
			title: String(item?.title || 'Article').trim() || 'Article',
			quantity,
			lineTotalLabel: formatEuro(lineTotalCents, currency)
		};
	});
	const amountCents = Math.max(0, Math.round(Number(order.amount_cents) || 0));
	const deliverySource =
		order.delivery && typeof order.delivery === 'object' ? order.delivery : {};
	const deliveryFirst = String(
		order.delivery_first_name ?? deliverySource.first_name ?? ''
	).trim();
	const deliveryLast = String(order.delivery_last_name ?? deliverySource.last_name ?? '').trim();
	const deliveryPhone = String(order.delivery_phone ?? deliverySource.phone ?? '').trim();
	const deliveryAddress1 = String(
		order.delivery_address_line1 ?? deliverySource.address_line1 ?? ''
	).trim();
	const deliveryAddress2 = String(
		order.delivery_address_line2 ?? deliverySource.address_line2 ?? ''
	).trim();
	const deliveryPostal = String(
		order.delivery_postal_code ?? deliverySource.postal_code ?? ''
	).trim();
	const deliveryCity = String(order.delivery_city ?? deliverySource.city ?? '').trim();
	const deliveryCountry = String(
		order.delivery_country ?? deliverySource.country ?? ''
	).trim();
	const fallbackName = String(order.customer_name || '').trim();
	const nameParts = fallbackName.split(/\s+/).filter(Boolean);
	const firstName =
		deliveryFirst ||
		(nameParts.length > 1 ? nameParts.slice(0, -1).join(' ') : nameParts[0] || '');
	const lastName =
		deliveryLast || (nameParts.length > 1 ? nameParts[nameParts.length - 1] : '');
	const customerName =
		[deliveryFirst, deliveryLast].filter(Boolean).join(' ').trim() ||
		fallbackName ||
		[firstName, lastName].filter(Boolean).join(' ').trim();
	const deliveryLines = [
		[firstName, lastName].filter(Boolean).join(' '),
		deliveryAddress1,
		deliveryAddress2,
		[deliveryPostal, deliveryCity].filter(Boolean).join(' '),
		deliveryCountry,
		deliveryPhone ? `Tél. ${deliveryPhone}` : ''
	].filter(Boolean);
	const fulfillmentStatus = String(order.fulfillment_status || 'pending').trim();
	const fulfillmentLabels = {
		pending: 'À préparer',
		preparing: 'En préparation',
		shipped: 'Expédiée',
		delivered: 'Livrée',
		cancelled: 'Annulée'
	};
	const dateSource = String(order.paid_at || order.created || '').slice(0, 10);
	return {
		reference: String(order.reference || '').trim(),
		email: String(order.email || '').trim().toLowerCase(),
		firstName,
		lastName,
		customerName,
		phone: deliveryPhone,
		items,
		amountLabel: amountCents > 0 ? formatEuro(amountCents, currency) : '',
		dateLabel: dateSource ? formatLongDate(dateSource) : '',
		fulfillmentStatus,
		fulfillmentLabel: fulfillmentLabels[fulfillmentStatus] || fulfillmentStatus,
		trackingNumber: String(order.tracking_number || '').trim(),
		trackingUrl: String(order.tracking_url || '').trim(),
		deliveryLines,
		deliveryText: deliveryLines.join('\n')
	};
}

function orderRows(ctx, ord, { includeStatus = false, includeTracking = true } = {}) {
	const rows = [];
	if (ord.reference) {
		rows.push({ label: ctx.labels.reference, html: esc(ord.reference), text: ord.reference });
	}
	if (ord.dateLabel) {
		rows.push({ label: ctx.labels.order_date, html: esc(ord.dateLabel), text: ord.dateLabel });
	}
	if (ord.items.length) {
		const itemsHtml = ord.items
			.map(
				(item) =>
					`<div style="display:flex;justify-content:space-between;gap:12px;margin:0 0 5px;"><span style="min-width:0;word-break:break-word;">${esc(item.title)} × ${item.quantity}</span><strong style="white-space:nowrap;">${esc(item.lineTotalLabel)}</strong></div>`
			)
			.join('');
		const itemsText = ord.items
			.map((item) => `${item.title} x ${item.quantity} : ${item.lineTotalLabel}`)
			.join('\n');
		rows.push({ label: ctx.labels.order_items, html: itemsHtml, text: itemsText });
	}
	if (ord.amountLabel) {
		rows.push({
			label: ctx.labels.order_total,
			html: `<strong>${esc(ord.amountLabel)}</strong>`,
			text: ord.amountLabel
		});
	}
	if (includeStatus && ord.fulfillmentLabel) {
		rows.push({
			label: ctx.labels.order_status,
			html: esc(ord.fulfillmentLabel),
			text: ord.fulfillmentLabel
		});
	}
	if (ord.deliveryLines.length) {
		rows.push({
			label: ctx.labels.order_delivery,
			html: ord.deliveryLines.map((line) => esc(line)).join('<br>'),
			text: ord.deliveryText
		});
	}
	if (includeTracking && ord.trackingNumber) {
		rows.push({
			label: ctx.labels.order_tracking,
			html: esc(ord.trackingNumber),
			text: ord.trackingNumber
		});
	}
	if (includeTracking && ord.trackingUrl) {
		rows.push({
			label: ctx.labels.order_tracking_url,
			html: `<a href="${esc(ord.trackingUrl)}" style="color:${esc(ctx.colors.text)};text-decoration:underline;word-break:break-all;">${esc(ord.trackingUrl)}</a>`,
			text: ord.trackingUrl
		});
	}
	return rows;
}

export function shopOrderTemplate({
	templateId = 'shop_order_confirmation',
	order = {},
	brand: rawBrand,
	identity,
	siteUrl,
	emails,
	theme = null
}) {
	const brand = rawBrand || normalizeBrand(identity, siteUrl);
	const ord = formatOrder(order);
	const baseVars = buildVars({
		brand,
		contact: {
			name: ord.lastName,
			firstname: ord.firstName,
			email: ord.email,
			phone: ord.phone
		}
	});
	const vars = {
		...baseVars,
		nom: ord.lastName || baseVars.nom,
		prenom: ord.firstName || baseVars.prenom,
		nom_complet: ord.customerName || baseVars.nom_complet,
		email: ord.email || baseVars.email,
		reference: ord.reference,
		reference_commande: ord.reference,
		date: ord.dateLabel,
		date_commande: ord.dateLabel,
		statut_commande: ord.fulfillmentLabel,
		montant: ord.amountLabel,
		suivi_commande: ord.trackingNumber,
		lien_suivi: ord.trackingUrl,
		adresse_livraison: ord.deliveryText
	};
	const ctx = createContext({ emails, brand, vars, templateId, theme });
	const rows = orderRows(ctx, ord, {
		includeStatus: templateId !== 'shop_order_confirmation'
	});
	const title = titleFor(ctx);
	return {
		subject: subjectFor(ctx),
		html: composeHtml(ctx, { title, rows }),
		text: composeText(ctx, { title, rows })
	};
}
