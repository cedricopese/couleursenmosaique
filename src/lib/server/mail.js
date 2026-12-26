import { randomUUID } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { pbCreate, pbDelete, pbGetOne, pbList, pbUpdate } from './pb.js';
import { getSiteSettings } from './content.js';
import { sendContactReply } from './email.js';
import { generateContactReply } from './ai.js';
import { stripHtmlQuotedReply, stripQuotedReply } from '$lib/email-quote.js';

const MAX_BODY_CHARS = 100000;
const MAX_SNIPPET_CHARS = 220;

function cleanText(value, max = 10000) {
	return String(value ?? '')
		.replace(/\u0000/g, '')
		.trim()
		.slice(0, max);
}

function escapeFilter(value) {
	return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function getOwnEmail() {
	return String(env.MAIL_TO || env.SMTP_USER || 'contact@couleursenmosaique.fr')
		.trim()
		.toLowerCase();
}

function ownDomain() {
	const email = getOwnEmail();
	return email.includes('@') ? email.split('@')[1] : 'couleursenmosaique.fr';
}

export function getMailboxConfig() {
	const host = String(env.IMAP_HOST || env.SMTP_HOST || 'mail.couleursenmosaique.fr').trim();
	const port = Number(env.IMAP_PORT || 993) || 993;
	const secure = String(env.IMAP_SECURE ?? 'true').trim().toLowerCase() !== 'false';
	const user = String(env.IMAP_USER || env.SMTP_USER || '').trim();
	const pass = String(env.IMAP_PASS || env.SMTP_PASS || '');
	return {
		host,
		port,
		secure,
		user,
		pass,
		sentFolder: String(env.IMAP_SENT_FOLDER || '').trim(),
		archiveFolder: String(env.IMAP_ARCHIVE_FOLDER || '').trim()
	};
}

export function isMailboxConfigured() {
	const config = getMailboxConfig();
	return Boolean(config.host && config.user && config.pass);
}

async function listAll(collection, query = {}) {
	const perPage = 500;
	let page = 1;
	const items = [];
	for (;;) {
		const res = await pbList(collection, { ...query, page, perPage });
		const batch = res?.items || [];
		items.push(...batch);
		const totalPages = Number(res?.totalPages || 1);
		if (!batch.length || page >= totalPages) break;
		page += 1;
	}
	return items;
}

async function getSyncState(key) {
	const rows = await pbList('mail_sync_state', {
		perPage: 1,
		filter: `key = "${escapeFilter(key)}"`
	}).catch(() => ({ items: [] }));
	return rows.items?.[0] || null;
}

async function setSyncState(key, data = {}) {
	const existing = await getSyncState(key);
	const payload = { key, ...data };
	if (existing) return pbUpdate('mail_sync_state', existing.id, payload);
	return pbCreate('mail_sync_state', payload);
}

export function normalizeSubject(subject) {
	let text = String(subject ?? '').trim();
	let previous = null;
	while (previous !== text) {
		previous = text;
		text = text.replace(/^(re|ré|fw|fwd|tr)\s*:\s*/i, '').trim();
	}
	return text.replace(/\s+/g, ' ').toLowerCase();
}

function cleanThreadSubject(subject) {
	let text = String(subject ?? '').trim();
	let previous = null;
	while (previous !== text) {
		previous = text;
		text = text.replace(/^(re|ré|fw|fwd|tr)\s*:\s*/i, '').trim();
	}
	return (text || '(Sans objet)').slice(0, 300);
}

function makeSnippet(text) {
	const value = String(text ?? '').replace(/\s+/g, ' ').trim();
	return value.length > MAX_SNIPPET_CHARS ? `${value.slice(0, MAX_SNIPPET_CHARS - 1)}…` : value;
}

function htmlToText(html) {
	return String(html ?? '')
		.replace(/<style[\s\S]*?<\/style>/gi, ' ')
		.replace(/<script[\s\S]*?<\/script>/gi, ' ')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;/gi, ' ')
		.replace(/&amp;/gi, '&')
		.replace(/&lt;/gi, '<')
		.replace(/&gt;/gi, '>')
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'")
		.replace(/[ \t]+/g, ' ')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

function normalizeReplies(record) {
	const raw = record?.replies;
	if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === 'object');
	if (typeof raw === 'string' && raw.trim()) {
		try {
			const parsed = JSON.parse(raw);
			if (Array.isArray(parsed)) return parsed.filter((item) => item && typeof item === 'object');
		} catch {
			return [];
		}
	}
	return [];
}

function sanitizeEmailList(addresses = []) {
	const list = [];
	for (const item of addresses || []) {
		const raw =
			typeof item === 'string'
				? item
				: item && typeof item === 'object'
					? String(item.address || item.email || '')
					: '';
		const email = raw.trim().toLowerCase();
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
		if (!list.includes(email)) list.push(email);
	}
	return list;
}

function participantEmails(addresses, ownEmail) {
	const list = [];
	for (const address of addresses || []) {
		const raw =
			typeof address === 'string'
				? address
				: address && typeof address === 'object'
					? String(address.address || address.email || '')
					: '';
		const email = raw.trim().toLowerCase();
		if (!email) continue;
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
		if (email === String(ownEmail || '').toLowerCase()) continue;
		if (!list.includes(email)) list.push(email);
	}
	return list;
}

function formatAddress(address) {
	if (!address) return '';
	const name = String(address.name || '').trim();
	const email = String(address.address || '').trim();
	if (name && email) return `${name} <${email}>`;
	return email || name;
}

function formatAddressList(list) {
	return (list || [])
		.map(formatAddress)
		.filter(Boolean)
		.join(', ')
		.slice(0, 1000);
}

function timestampOf(message) {
	return String(message?.sent_at || message?.received_at || message?.created || '');
}

function sortMessages(messages) {
	return [...(messages || [])].sort((a, b) => timestampOf(a).localeCompare(timestampOf(b)));
}

function extractReferences(parsed) {
	const rawRefs = parsed?.references;
	let list = [];
	if (Array.isArray(rawRefs)) list = rawRefs;
	else if (typeof rawRefs === 'string') list = rawRefs.split(/\s+/);
	return list
		.map((ref) => String(ref || '').trim())
		.filter(Boolean)
		.slice(-20);
}

function parseMessageIds(value) {
	if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean);
	return String(value || '')
		.split(/\s+/)
		.map((item) => item.trim())
		.filter(Boolean);
}

async function findThreadByReferences(refs = []) {
	for (const ref of [...refs].reverse().slice(0, 10)) {
		const found = await pbList('mail_messages', {
			perPage: 1,
			filter: `message_id = "${escapeFilter(ref)}"`
		});
		const message = found.items?.[0];
		if (message?.thread) return message.thread;
	}
	return '';
}

async function findThreadBySubjectAndEmails(subject, emails = []) {
	const normalized = normalizeSubject(subject);
	if (!normalized) return '';
	const threads = await pbList('mail_threads', {
		perPage: 200,
		filter: `normalized_subject = "${escapeFilter(normalized)}"`
	});
	const wanted = new Set((emails || []).map((email) => String(email || '').toLowerCase()));
	for (const thread of threads.items || []) {
		const participants = Array.isArray(thread.participants) ? thread.participants : [];
		if (participants.some((email) => wanted.has(String(email).toLowerCase()))) {
			return thread.id;
		}
	}
	return '';
}

async function createThread({
	subject,
	participants = [],
	contactMessageId = '',
	appointmentId = ''
}) {
	const cleanSubject = cleanThreadSubject(subject);
	const payload = {
		subject: cleanSubject,
		normalized_subject: normalizeSubject(cleanSubject),
		participants: sanitizeEmailList(participants),
		last_message_at: '',
		last_snippet: '',
		unread_count: 0,
		message_count: 0
	};
	if (contactMessageId) payload.contact_message = contactMessageId;
	if (appointmentId) payload.appointment = appointmentId;
	return pbCreate('mail_threads', payload);
}

async function listThreadMessages(threadId) {
	const items = await listAll('mail_messages', {
		filter: `thread = "${escapeFilter(threadId)}"`
	});
	return sortMessages(items);
}

export async function refreshThread(threadId) {
	const thread = await pbGetOne('mail_threads', threadId).catch(() => null);
	if (!thread) return null;
	const messages = await listThreadMessages(threadId);
	const ownEmail = getOwnEmail();
	const participants = new Set(sanitizeEmailList(Array.isArray(thread.participants) ? thread.participants : []));
	for (const message of messages) {
		for (const email of participantEmails(
			[
				{ address: message.from_email },
				...String(message.to_emails || '')
					.split(',')
					.map((value) => ({ address: value.trim() })),
				...String(message.cc_emails || '')
					.split(',')
					.map((value) => ({ address: value.trim() }))
			],
			ownEmail
		)) {
			participants.add(email);
		}
	}
	const last = messages[messages.length - 1] || null;
	const unread = messages.filter((message) => message.direction === 'in' && !message.is_read).length;
	const updates = {
		participants: Array.from(participants),
		last_message_at: last ? timestampOf(last) : thread.last_message_at || '',
		last_snippet: last ? last.snippet || makeSnippet(last.body_text) : thread.last_snippet || '',
		unread_count: unread,
		message_count: messages.length
	};
	if (!thread.subject && last?.subject) {
		updates.subject = cleanThreadSubject(last.subject);
		updates.normalized_subject = normalizeSubject(last.subject);
	}
	const updated = await pbUpdate('mail_threads', threadId, updates);
	return { thread: updated, messages };
}

export async function findThreadForRecord(type, recordId) {
	if (!recordId) return null;
	if (type === 'message') {
		const rows = await pbList('mail_threads', {
			perPage: 1,
			filter: `contact_message = "${escapeFilter(recordId)}"`
		});
		return rows.items?.[0] || null;
	}
	if (type === 'appointment') {
		const direct = await pbList('mail_threads', {
			perPage: 1,
			filter: `appointment = "${escapeFilter(recordId)}"`
		});
		if (direct.items?.[0]) return direct.items[0];
		const byMessage = await pbList('mail_messages', {
			perPage: 1,
			filter: `appointment = "${escapeFilter(recordId)}"`
		});
		if (byMessage.items?.[0]?.thread) {
			return pbGetOne('mail_threads', byMessage.items[0].thread).catch(() => null);
		}
	}
	return null;
}

async function ensureThreadForFormRecord({ contactMessage = null, appointment = null }) {
	let thread = null;
	if (contactMessage?.id) {
		thread = await findThreadForRecord('message', contactMessage.id);
	}
	if (!thread && appointment?.id) {
		thread = await findThreadForRecord('appointment', appointment.id);
	}
	if (!thread) {
		const subject =
			contactMessage?.subject ||
			(appointment
				? `Demande de rendez-vous — ${appointment.reference || appointment.course || ''}`.trim()
				: 'Message');
		const email = String(contactMessage?.email || appointment?.email || '').toLowerCase();
		thread = await createThread({
			subject,
			participants: email ? [email] : [],
			contactMessageId: contactMessage?.id || '',
			appointmentId: appointment?.id || ''
		});
	} else {
		const updates = {};
		if (contactMessage?.id && !thread.contact_message) updates.contact_message = contactMessage.id;
		if (appointment?.id && !thread.appointment) updates.appointment = appointment.id;
		if (Object.keys(updates).length) thread = await pbUpdate('mail_threads', thread.id, updates);
	}
	return thread;
}

export async function ensureThreadForRecord(type, recordId) {
	const id = String(recordId || '').trim();
	if (!id) return null;
	if (type === 'message') {
		const message = await pbGetOne('contact_messages', id).catch(() => null);
		if (!message) return null;
		const appointment = await findAppointmentForContactMessage(message.id);
		return ensureThreadForFormRecord({ contactMessage: message, appointment });
	}
	if (type === 'appointment') {
		const appointment = await pbGetOne('appointments', id).catch(() => null);
		if (!appointment) return null;
		const contactMessage = appointment.contact_message
			? await pbGetOne('contact_messages', appointment.contact_message).catch(() => null)
			: null;
		return ensureThreadForFormRecord({ contactMessage, appointment });
	}
	if (type === 'thread') {
		return pbGetOne('mail_threads', id).catch(() => null);
	}
	return null;
}

async function findAppointmentForContactMessage(contactMessageId) {
	if (!contactMessageId) return null;
	const rows = await pbList('appointments', {
		perPage: 1,
		filter: `contact_message = "${escapeFilter(contactMessageId)}"`
	});
	return rows.items?.[0] || null;
}

async function messageExistsByMessageId(messageId) {
	if (!messageId) return null;
	const rows = await pbList('mail_messages', {
		perPage: 1,
		filter: `message_id = "${escapeFilter(messageId)}"`
	});
	return rows.items?.[0] || null;
}

async function importLegacyReplies({ thread, record, replies = [] }) {
	const ownEmail = getOwnEmail();
	const sorted = [...replies]
		.filter((reply) => reply && typeof reply === 'object')
		.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
	let imported = 0;
	for (let index = 0; index < sorted.length; index += 1) {
		const reply = sorted[index];
		const legacyId = `<legacy-reply-${record?.id || thread.id}-${index}@${ownDomain()}>`;
		const existing = await messageExistsByMessageId(legacyId);
		if (existing) continue;
		const body = cleanText(reply.body, MAX_BODY_CHARS);
		if (!body && !reply.subject) continue;
		const sentAt = reply.at || record?.created || new Date().toISOString();
		await pbCreate('mail_messages', {
			thread: thread.id,
			direction: 'out',
			source: 'admin_reply',
			folder: 'Sent',
			message_id: legacyId,
			from_email: ownEmail,
			to_emails: cleanText(reply.to || record?.email || '', 300),
			subject: cleanText(reply.subject || thread.subject || 'Réponse', 300),
			body_text: body,
			snippet: makeSnippet(body),
			sent_at: sentAt,
			received_at: sentAt,
			is_read: true,
			has_attachments: false,
			attachments: [],
			...(record?.id && thread.contact_message ? { contact_message: record.id } : {}),
			...(thread.appointment ? { appointment: thread.appointment } : {})
		});
		imported += 1;
	}
	return imported;
}

export async function importFormSubmission({ contactMessage = null, appointment = null } = {}) {
	if (!contactMessage && !appointment) return null;
	const thread = await ensureThreadForFormRecord({ contactMessage, appointment });
	if (!thread) return null;
	const ownEmail = getOwnEmail();
	let created = 0;

	const record = contactMessage || appointment;
	const email = String(record?.email || '').toLowerCase();
	const fromName = `${record?.firstname || ''} ${record?.name || ''}`.trim();
	const subject = contactMessage?.subject || cleanThreadSubject(thread.subject || 'Demande de rendez-vous');
	const body = cleanText(contactMessage?.message || appointment?.message || '', MAX_BODY_CHARS);
	const createdAt = contactMessage?.created || appointment?.created || new Date().toISOString();

	if (contactMessage?.id) {
		const existing = await pbList('mail_messages', {
			perPage: 1,
			filter: `contact_message = "${escapeFilter(contactMessage.id)}" && source = "form"`
		});
		if (!existing.items?.[0]) {
			const messageId = `<form-${contactMessage.id}@${ownDomain()}>`;
			await pbCreate('mail_messages', {
				thread: thread.id,
				contact_message: contactMessage.id,
				...(appointment?.id ? { appointment: appointment.id } : {}),
				direction: 'in',
				source: 'form',
				folder: 'Formulaire',
				message_id: messageId,
				from_name: fromName,
				from_email: email,
				to_emails: ownEmail,
				subject: cleanText(subject, 300),
				body_text: body,
				snippet: makeSnippet(body || subject),
				sent_at: createdAt,
				received_at: createdAt,
				is_read: (contactMessage.status || 'new') !== 'new',
				has_attachments: false,
				attachments: []
			});
			created += 1;
		}
	} else if (appointment?.id && body) {
		const existing = await pbList('mail_messages', {
			perPage: 1,
			filter: `appointment = "${escapeFilter(appointment.id)}" && source = "form"`
		});
		if (!existing.items?.[0]) {
			const messageId = `<form-appointment-${appointment.id}@${ownDomain()}>`;
			await pbCreate('mail_messages', {
				thread: thread.id,
				appointment: appointment.id,
				direction: 'in',
				source: 'form',
				folder: 'Formulaire',
				message_id: messageId,
				from_name: fromName,
				from_email: email,
				to_emails: ownEmail,
				subject: cleanText(subject, 300),
				body_text: body,
				snippet: makeSnippet(body),
				sent_at: createdAt,
				received_at: createdAt,
				is_read: true,
				has_attachments: false,
				attachments: []
			});
			created += 1;
		}
	}

	const contactReplies = normalizeReplies(contactMessage);
	const appointmentReplies = normalizeReplies(appointment);
	const combined = [];
	const seen = new Set();
	for (const reply of [...contactReplies, ...appointmentReplies]) {
		const key = `${reply.at || ''}|${reply.subject || ''}|${reply.body || ''}`;
		if (seen.has(key)) continue;
		seen.add(key);
		combined.push(reply);
	}
	const importedReplies = await importLegacyReplies({
		thread,
		record: contactMessage || appointment,
		replies: combined
	});
	await refreshThread(thread.id);
	return { threadId: thread.id, createdMessages: created, importedReplies };
}

export async function ensureLegacyMigrated() {
	const state = await getSyncState('legacy').catch(() => null);
	if (state?.last_sync_at) return { migrated: false };
	const contactMessages = await listAll('contact_messages');
	const appointments = await listAll('appointments');
	const appointmentByContact = new Map();
	for (const appointment of appointments) {
		if (appointment.contact_message) appointmentByContact.set(appointment.contact_message, appointment);
	}
	for (const message of contactMessages) {
		await importFormSubmission({
			contactMessage: message,
			appointment: appointmentByContact.get(message.id) || null
		});
	}
	for (const appointment of appointments) {
		if (appointment.contact_message) continue;
		if (
			!String(appointment.message || '').trim() &&
			!normalizeReplies(appointment).length
		) {
			continue;
		}
		await importFormSubmission({ appointment });
	}
	await setSyncState('legacy', { last_sync_at: new Date().toISOString() });
	return { migrated: true, contactMessages: contactMessages.length, appointments: appointments.length };
}

function getHeader(parsed, name) {
	const headers = parsed?.headers;
	if (!headers) return '';
	if (typeof headers.get === 'function') return String(headers.get(name) || '');
	const lower = name.toLowerCase();
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === lower) return String(value || '');
	}
	return '';
}

function isAutomatedNotification(parsed, ownEmail) {
	if (String(getHeader(parsed, 'x-cem-automated') || '').trim()) return true;
	const fromEmail = String(parsed?.from?.value?.[0]?.address || '').trim().toLowerCase();
	const toList = (parsed?.to?.value || []).map((item) => String(item.address || '').toLowerCase());
	const subject = String(parsed?.subject || '').trim();
	if (fromEmail === ownEmail && toList.includes(ownEmail) && subject.startsWith('[')) return true;
	return false;
}

async function findAppointmentByEmail(email) {
	if (!email) return null;
	const rows = await pbList('appointments', {
		perPage: 5,
		sort: '-created',
		filter: `email = "${escapeFilter(email)}"`
	});
	return rows.items?.[0] || null;
}

export async function importParsedEmail({
	parsed,
	folder = 'INBOX',
	uid = 0,
	uidValidity = '',
	isSent = false,
	flags = null,
	internalDate = null
}) {
	const ownEmail = getOwnEmail();
	if (isAutomatedNotification(parsed, ownEmail)) {
		return { skipped: true, reason: 'automated' };
	}
	const messageId =
		cleanText(parsed?.messageId, 300) || `<imap-${cleanText(folder, 80)}-${uid}@${ownDomain()}>`;
	const existing = await messageExistsByMessageId(messageId);
	if (existing) {
		const updates = {};
		if (folder && existing.folder !== folder && existing.source !== 'admin_reply') updates.folder = folder;
		if (uid && Number(existing.imap_uid || 0) !== Number(uid)) updates.imap_uid = Number(uid);
		if (uidValidity && existing.uid_validity !== String(uidValidity)) {
			updates.uid_validity = String(uidValidity);
		}
		if (Object.keys(updates).length) {
			await pbUpdate('mail_messages', existing.id, updates).catch(() => {});
		}
		return { skipped: true, reason: 'duplicate', threadId: existing.thread };
	}

	const fromList = parsed?.from?.value || [];
	const from = fromList[0] || {};
	const toList = parsed?.to?.value || [];
	const ccList = parsed?.cc?.value || [];
	const subject = cleanText(parsed?.subject || '(Sans objet)', 300);
	const rawBody =
		parsed?.text ||
		htmlToText(stripHtmlQuotedReply(parsed?.html));
	const body = cleanText(stripQuotedReply(rawBody), MAX_BODY_CHARS);
	const snippet = makeSnippet(body);
	const fromEmail = String(from.address || '').trim().toLowerCase();
	const fromName = cleanText(from.name || '', 200);
	const toEmails = toList.map((item) => String(item.address || '').trim().toLowerCase()).filter(Boolean);
	const ccEmails = ccList.map((item) => String(item.address || '').trim().toLowerCase()).filter(Boolean);
	const counterpartEmails = participantEmails([...fromList, ...toList, ...ccList], ownEmail);
	const references = extractReferences(parsed);
	const inReplyTo = cleanText(parsed?.inReplyTo || '', 300);
	const sentAt = parsed?.date
		? new Date(parsed.date).toISOString()
		: internalDate
			? new Date(internalDate).toISOString()
			: new Date().toISOString();
	const flagSet = flags instanceof Set ? flags : new Set(Array.isArray(flags) ? flags : []);
	const isRead = isSent || flagSet.has('\\Seen');
	const attachments = (parsed?.attachments || []).map((item) => ({
		filename: cleanText(item.filename || 'pièce jointe', 200),
		contentType: cleanText(item.contentType || '', 120),
		size: Number(item.size) || 0
	}));

	const refCandidates = [];
	if (inReplyTo) refCandidates.push(inReplyTo);
	refCandidates.push(...[...references].reverse());
	let threadId = await findThreadByReferences(refCandidates);
	if (!threadId) {
		threadId = await findThreadBySubjectAndEmails(subject, counterpartEmails);
	}
	let thread = threadId ? await pbGetOne('mail_threads', threadId).catch(() => null) : null;
	if (!thread) {
		thread = await createThread({
			subject,
			participants: counterpartEmails
		});
	}
	const threadUpdates = {};
	if (!thread.appointment && !thread.contact_message && !isSent) {
		const appointment = await findAppointmentByEmail(fromEmail);
		if (appointment) threadUpdates.appointment = appointment.id;
	}
	if (Object.keys(threadUpdates).length) {
		thread = await pbUpdate('mail_threads', thread.id, threadUpdates);
	}

	const created = await pbCreate('mail_messages', {
		thread: thread.id,
		...(thread.contact_message ? { contact_message: thread.contact_message } : {}),
		...(thread.appointment ? { appointment: thread.appointment } : {}),
		direction: isSent ? 'out' : 'in',
		source: isSent ? 'imap_sent' : 'imap_inbox',
		folder,
		imap_uid: Number(uid) || 0,
		uid_validity: String(uidValidity || ''),
		message_id: messageId,
		in_reply_to: inReplyTo,
		references: references.join(' '),
		from_name: fromName,
		from_email: fromEmail,
		to_emails: toEmails.join(', '),
		cc_emails: ccEmails.join(', '),
		subject,
		body_text: body,
		snippet,
		sent_at: sentAt,
		received_at: sentAt,
		is_read: isRead,
		has_attachments: attachments.length > 0,
		attachments
	});
	await refreshThread(thread.id);
	return { created: true, threadId: thread.id, messageId, recordId: created.id };
}

async function syncFolderFlags(client, folder, messagesByUid) {
	const changedThreads = new Set();
	const entries = [...messagesByUid.entries()];
	if (!entries.length) return changedThreads;
	for await (const msg of client.fetch('1:*', { uid: true, flags: true }, { uid: true })) {
		const record = messagesByUid.get(Number(msg.uid));
		if (!record) continue;
		const flags = msg.flags instanceof Set ? msg.flags : new Set(Array.isArray(msg.flags) ? msg.flags : []);
		const read = record.direction === 'out' || flags.has('\\Seen');
		if (Boolean(record.is_read) !== read) {
			await pbUpdate('mail_messages', record.id, { is_read: read }).catch(() => {});
			if (record.thread) changedThreads.add(record.thread);
		}
	}
	return changedThreads;
}

export async function syncMailbox({ maxMessages = 300 } = {}) {
	if (!isMailboxConfigured()) {
		return { ok: false, skipped: true, reason: 'imap_not_configured' };
	}
	await ensureLegacyMigrated();
	const config = getMailboxConfig();
	const { ImapFlow } = await import('imapflow');
	const { simpleParser } = await import('mailparser');
	const client = new ImapFlow({
		host: config.host,
		port: config.port,
		secure: config.secure,
		auth: { user: config.user, pass: config.pass },
		logger: false,
		tls: { rejectUnauthorized: true }
	});
	const results = [];
	await client.connect();
	try {
		const mailboxes = await client.list();
		const sentPath =
			config.sentFolder ||
			mailboxes.find((box) => box.specialUse === '\\Sent')?.path ||
			mailboxes.find((box) => /sent/i.test(box.path))?.path ||
			'INBOX.Sent';
		const archivePath =
			config.archiveFolder ||
			mailboxes.find((box) => box.specialUse === '\\Archive')?.path ||
			mailboxes.find((box) => /archive/i.test(box.path))?.path ||
			'';
		const folders = [];
		for (const folder of ['INBOX', sentPath, archivePath].filter(Boolean)) {
			if (!folders.includes(folder)) folders.push(folder);
		}

		for (const folder of folders) {
			const folderResult = { folder, fetched: 0, created: 0, skipped: 0, error: '' };
			let lock;
			try {
				lock = await client.getMailboxLock(folder);
				const status = await client.status(folder, {
					uidValidity: true,
					uidNext: true,
					messages: true,
					unseen: true
				});
				const uidValidity = String(status.uidValidity);
				const stateKey = `folder:${folder}`;
				const state = await getSyncState(stateKey);
				const sameUidValidity = Boolean(state?.uid_validity && state.uid_validity === uidValidity);
				const lastUid = sameUidValidity ? Number(state.last_uid || 0) : 0;
				const startUid = lastUid + 1;
				const maxUid = Math.max(0, Number(status.uidNext) - 1);
				let highestUid = lastUid;
				if (maxUid >= startUid) {
					for await (const raw of client.fetch(
						`${startUid}:*`,
						{ uid: true, source: true, flags: true, internalDate: true },
						{ uid: true }
					)) {
						if (raw.uid < startUid) continue;
						if (folderResult.fetched >= maxMessages) break;
						const parsed = await simpleParser(raw.source);
						const imported = await importParsedEmail({
							parsed,
							folder,
							uid: raw.uid,
							uidValidity,
							isSent: folder === sentPath,
							flags: raw.flags,
							internalDate: raw.internalDate
						});
						folderResult.fetched += 1;
						if (imported.created) folderResult.created += 1;
						else folderResult.skipped += 1;
						if (raw.uid > highestUid) highestUid = raw.uid;
					}
				}

				const existingMessages = await listAll('mail_messages', {
					filter: `folder = "${escapeFilter(folder)}"`
				});
				const byUid = new Map();
				for (const message of existingMessages) {
					if (Number(message.imap_uid) > 0) byUid.set(Number(message.imap_uid), message);
				}
				const changedThreads = await syncFolderFlags(client, folder, byUid);
				for (const threadId of changedThreads) await refreshThread(threadId);

				await setSyncState(stateKey, {
					folder,
					uid_validity: uidValidity,
					last_uid: highestUid,
					last_sync_at: new Date().toISOString(),
					error: ''
				});
				folderResult.total = Number(status.messages);
				folderResult.unseen = Number(status.unseen);
				folderResult.highestUid = highestUid;
				results.push(folderResult);
			} catch (error) {
				folderResult.error = cleanText(error?.message || String(error), 500);
				await setSyncState(`folder:${folder}`, {
					folder,
					error: folderResult.error,
					last_sync_at: new Date().toISOString(),
					last_uid: 0,
					uid_validity: ''
				}).catch(() => {});
				results.push(folderResult);
			} finally {
				try {
					lock?.release();
				} catch {
					// verrou déjà libéré
				}
			}
		}
		return { ok: true, results, sentFolder: sentPath };
	} finally {
		try {
			await client.logout();
		} catch {
			// connexion déjà fermée
		}
	}
}

async function appendToSentFolder(raw, sentAt) {
	if (!raw || !isMailboxConfigured()) return null;
	const config = getMailboxConfig();
	const { ImapFlow } = await import('imapflow');
	const client = new ImapFlow({
		host: config.host,
		port: config.port,
		secure: config.secure,
		auth: { user: config.user, pass: config.pass },
		logger: false,
		tls: { rejectUnauthorized: true }
	});
	try {
		await client.connect();
		const boxes = await client.list();
		const sentPath =
			config.sentFolder ||
			boxes.find((box) => box.specialUse === '\\Sent')?.path ||
			boxes.find((box) => /sent/i.test(box.path))?.path ||
			'INBOX.Sent';
		const result = await client.append(sentPath, raw, ['\\Seen'], sentAt ? new Date(sentAt) : new Date());
		return {
			path: result?.path || sentPath,
			uid: Number(result?.uid) || 0,
			uidValidity: String(result?.uidValidity || result?.uidvalidity || '')
		};
	} catch (error) {
		console.warn('[mail] copie dans le dossier Sent impossible :', error?.message || error);
		return null;
	} finally {
		try {
			await client.logout();
		} catch {
			// ignore
		}
	}
}

export async function markThreadRead(threadId, read = true) {
	const thread = await pbGetOne('mail_threads', threadId).catch(() => null);
	if (!thread) throw Object.assign(new Error('Fil introuvable.'), { status: 404 });
	const messages = await listThreadMessages(threadId);
	const updates = [];
	const imapByFolder = new Map();
	for (const message of messages) {
		if (message.direction !== 'in') continue;
		if (Boolean(message.is_read) === Boolean(read)) continue;
		await pbUpdate('mail_messages', message.id, { is_read: Boolean(read) }).catch(() => {});
		if (message.folder && Number(message.imap_uid) > 0) {
			const folder = String(message.folder);
			if (!imapByFolder.has(folder)) imapByFolder.set(folder, []);
			imapByFolder.get(folder).push(Number(message.imap_uid));
		}
		updates.push(message.id);
	}
	const refreshed = await refreshThread(threadId);
	if (isMailboxConfigured() && imapByFolder.size) {
		try {
			const config = getMailboxConfig();
			const { ImapFlow } = await import('imapflow');
			const client = new ImapFlow({
				host: config.host,
				port: config.port,
				secure: config.secure,
				auth: { user: config.user, pass: config.pass },
				logger: false,
				tls: { rejectUnauthorized: true }
			});
			await client.connect();
			try {
				for (const [folder, uids] of imapByFolder.entries()) {
					let lock;
					try {
						lock = await client.getMailboxLock(folder);
						for (const uid of uids) {
							if (read) await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
							else await client.messageFlagsRemove(uid, ['\\Seen'], { uid: true });
						}
					} catch (error) {
						console.warn('[mail] mise à jour du drapeau IMAP impossible :', error?.message || error);
					} finally {
						try {
							lock?.release();
						} catch {
							// ignore
						}
					}
				}
			} finally {
				await client.logout().catch(() => {});
			}
		} catch (error) {
			console.warn('[mail] connexion IMAP pour marquage impossible :', error?.message || error);
		}
	}
	return {
		ok: true,
		updated: updates.length,
		thread: refreshed?.thread || thread,
		messages: refreshed?.messages || messages
	};
}

export async function deleteThread(threadId) {
	const thread = await pbGetOne('mail_threads', threadId).catch(() => null);
	if (!thread) throw Object.assign(new Error('Fil introuvable.'), { status: 404 });
	const messages = await listThreadMessages(threadId);
	for (const message of messages) {
		await pbDelete('mail_messages', message.id).catch(() => {});
	}
	await pbDelete('mail_threads', threadId).catch(() => {});
	return { ok: true };
}

async function findThreadRecipient(thread) {
	if (thread.contact_message) {
		const message = await pbGetOne('contact_messages', thread.contact_message).catch(() => null);
		if (message) {
			return {
				email: String(message.email || '').trim().toLowerCase(),
				name: `${message.firstname || ''} ${message.name || ''}`.trim(),
				recordType: 'message',
				recordId: message.id
			};
		}
	}
	if (thread.appointment) {
		const appointment = await pbGetOne('appointments', thread.appointment).catch(() => null);
		if (appointment) {
			return {
				email: String(appointment.email || '').trim().toLowerCase(),
				name: `${appointment.firstname || ''} ${appointment.name || ''}`.trim(),
				recordType: 'appointment',
				recordId: appointment.id
			};
		}
	}
	const messages = await listThreadMessages(thread.id);
	const inbound = [...messages].reverse().find((message) => message.direction === 'in');
	const participants = Array.isArray(thread.participants) ? thread.participants : [];
	return {
		email: String(inbound?.from_email || participants[0] || '').trim().toLowerCase(),
		name: String(inbound?.from_name || '').trim(),
		recordType: '',
		recordId: ''
	};
}

export async function generateThreadDraftByThread(threadId, options = {}) {
	const thread = await pbGetOne('mail_threads', threadId).catch(() => null);
	if (!thread) throw Object.assign(new Error('Fil introuvable.'), { status: 404 });
	const messages = await listThreadMessages(threadId);
	const inbound = [...messages].reverse().find((message) => message.direction === 'in');
	const recipient = await findThreadRecipient(thread);

	const contactMessageId = thread.contact_message || inbound?.contact_message || '';
	const contactMessage = contactMessageId
		? await pbGetOne('contact_messages', contactMessageId).catch(() => null)
		: null;
	let appointment = thread.appointment
		? await pbGetOne('appointments', thread.appointment).catch(() => null)
		: null;
	if (!appointment && contactMessage?.id) {
		const rows = await pbList('appointments', {
			perPage: 1,
			filter: `contact_message = "${escapeFilter(contactMessage.id)}"`
		}).catch(() => ({ items: [] }));
		appointment = rows.items?.[0] || null;
	}
	if (!appointment) {
		const linked = messages.find((message) => message.appointment)?.appointment;
		if (linked) appointment = await pbGetOne('appointments', linked).catch(() => null);
	}

	const fullName = recipient.name || `${contactMessage?.firstname || ''} ${contactMessage?.name || ''}`.trim();
	const nameParts = fullName ? fullName.split(/\s+/) : [];
	const firstname = nameParts.length > 1 ? nameParts.slice(0, -1).join(' ') : fullName || '';
	const lastname = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';
	const draft = await generateContactReply(
		{
			id: contactMessage?.id || '',
			name: lastname,
			firstname,
			email: recipient.email || contactMessage?.email || inbound?.from_email || '',
			phone: contactMessage?.phone || '',
			subject: inbound?.subject || contactMessage?.subject || thread.subject || 'Votre message',
			message:
				stripQuotedReply(inbound?.body_text || '') ||
				inbound?.body_text ||
				contactMessage?.message ||
				''
		},
		{
			appointment,
			contactMessage,
			conversation: messages,
			promptInfo: options?.promptInfo || '',
			session: `cem-fil-${thread.id}`
		}
	);
	return { ...draft, threadId: thread.id };
}

export async function sendThreadReply({ threadId, recordType = '', recordId = '', subject, body }) {
	let thread = null;
	if (threadId) thread = await pbGetOne('mail_threads', threadId).catch(() => null);
	if (!thread && recordType && recordId) {
		thread = await ensureThreadForRecord(recordType, recordId);
	}
	if (!thread) throw Object.assign(new Error('Fil introuvable.'), { status: 404 });
	const cleanSubject = cleanText(subject, 200);
	const cleanBody = cleanText(body, 8000);
	if (!cleanSubject || !cleanBody) {
		throw Object.assign(new Error('L’objet et le message sont obligatoires.'), { status: 400 });
	}
	const recipient = await findThreadRecipient(thread);
	if (!recipient.email) {
		throw Object.assign(new Error('Adresse e-mail du destinataire manquante.'), { status: 400 });
	}
	const messages = await listThreadMessages(thread.id);
	const last = messages[messages.length - 1] || null;
	const inReplyTo = String(last?.message_id || '').trim();
	const referencesList = [];
	for (const message of messages) {
		const messageId = String(message.message_id || '').trim();
		if (messageId && !referencesList.includes(messageId)) referencesList.push(messageId);
	}
	if (inReplyTo && !referencesList.includes(inReplyTo)) referencesList.push(inReplyTo);
	const references = referencesList.slice(-20).join(' ');
	const messageId = `<${randomUUID()}@${ownDomain()}>`;
	const mail = await sendContactReply({
		to: recipient.email,
		subject: cleanSubject,
		body: cleanBody,
		messageId,
		inReplyTo,
		references
	});
	if (!mail?.sent) {
		throw Object.assign(
			new Error(`E-mail non envoyé : ${mail?.error || mail?.reason || 'SMTP indisponible'}`),
			{ status: 502 }
		);
	}
	const sentAt = new Date().toISOString();
	let appended = null;
	if (mail.raw) appended = await appendToSentFolder(mail.raw, sentAt);
	const ownEmail = getOwnEmail();
	const created = await pbCreate('mail_messages', {
		thread: thread.id,
		...(thread.contact_message ? { contact_message: thread.contact_message } : {}),
		...(thread.appointment ? { appointment: thread.appointment } : {}),
		direction: 'out',
		source: 'admin_reply',
		folder: appended?.path || 'Sent',
		imap_uid: appended?.uid || 0,
		uid_validity: appended?.uidValidity || '',
		message_id: messageId,
		in_reply_to: inReplyTo,
		references,
		from_name: '',
		from_email: ownEmail,
		to_emails: recipient.email,
		cc_emails: '',
		subject: cleanSubject,
		body_text: cleanBody,
		snippet: makeSnippet(cleanBody),
		sent_at: sentAt,
		received_at: sentAt,
		is_read: true,
		has_attachments: false,
		attachments: []
	});
	if (recipient.recordType === 'message' && recipient.recordId) {
		await pbUpdate('contact_messages', recipient.recordId, { status: 'replied' }).catch(() => {});
	}
	const refreshed = await refreshThread(thread.id);
	return {
		ok: true,
		mailSent: true,
		reply: created,
		record: refreshed?.thread || thread,
		messages: refreshed?.messages || [],
		messageId
	};
}

export async function scheduleThreadReply({
	threadId,
	subject,
	body,
	sendAt,
	createdBy = ''
}) {
	const thread = await pbGetOne('mail_threads', threadId).catch(() => null);
	if (!thread) throw Object.assign(new Error('Fil introuvable.'), { status: 404 });
	const cleanSubject = cleanText(subject, 200);
	const cleanBody = cleanText(body, 8000);
	if (!cleanSubject || !cleanBody) {
		throw Object.assign(new Error('L’objet et le message sont obligatoires.'), { status: 400 });
	}
	const recipient = await findThreadRecipient(thread);
	if (!recipient.email) {
		throw Object.assign(new Error('Adresse e-mail du destinataire manquante.'), { status: 400 });
	}
	const when = new Date(sendAt);
	if (!Number.isFinite(when.getTime())) {
		throw Object.assign(new Error('Date et heure d’envoi invalides.'), { status: 400 });
	}
	if (when.getTime() < Date.now() + 30000) {
		throw Object.assign(new Error('Choisissez une date et une heure futures.'), { status: 400 });
	}
	const scheduled = await pbCreate('scheduled_replies', {
		thread: thread.id,
		subject: cleanSubject,
		body: cleanBody,
		send_at: when.toISOString(),
		status: 'pending',
		sent_at: '',
		error: '',
		created_by: cleanText(createdBy, 200)
	});
	return { scheduled };
}

export async function cancelScheduledReply(id) {
	const scheduledId = String(id || '').trim();
	if (!scheduledId) throw Object.assign(new Error('Envoi programmé introuvable.'), { status: 404 });
	const row = await pbGetOne('scheduled_replies', scheduledId).catch(() => null);
	if (!row) throw Object.assign(new Error('Envoi programmé introuvable.'), { status: 404 });
	if (row.status !== 'pending' && row.status !== 'error') {
		throw Object.assign(new Error('Cet envoi ne peut plus être annulé.'), { status: 409 });
	}
	const updated = await pbUpdate('scheduled_replies', scheduledId, {
		status: 'cancelled',
		error: ''
	});
	return { ok: true, scheduled: updated };
}

export async function processScheduledReplies({ dryRun = false } = {}) {
	const nowIso = new Date().toISOString();
	const rows = await pbList('scheduled_replies', {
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
				thread: item.thread,
				send_at: item.send_at,
				subject: item.subject
			}))
		};
	}
	if (!globalThis.__cem_scheduled_replies_running__) {
		globalThis.__cem_scheduled_replies_running__ = false;
	}
	if (globalThis.__cem_scheduled_replies_running__) {
		return { ok: true, skipped: true, reason: 'already_running' };
	}
	globalThis.__cem_scheduled_replies_running__ = true;
	const sent = [];
	const failed = [];
	try {
		for (const item of due) {
			try {
				await pbUpdate('scheduled_replies', item.id, { status: 'sending', error: '' });
			} catch (error) {
				failed.push({ id: item.id, error: error?.message || String(error) });
				continue;
			}
			try {
				await sendThreadReply({
					threadId: item.thread,
					subject: item.subject,
					body: item.body
				});
				await pbUpdate('scheduled_replies', item.id, {
					status: 'sent',
					sent_at: new Date().toISOString(),
					error: ''
				});
				sent.push(item.id);
			} catch (error) {
				const message = String(error?.message || error).slice(0, 500);
				await pbUpdate('scheduled_replies', item.id, {
					status: 'error',
					error: message
				}).catch(() => {});
				failed.push({ id: item.id, error: message });
			}
		}
	} finally {
		globalThis.__cem_scheduled_replies_running__ = false;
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
