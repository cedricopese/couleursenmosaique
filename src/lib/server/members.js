import { env } from '$env/dynamic/private';
import { pbDelete, pbList, pbUpdate } from './pb.js';
import { removeMfaConfig } from './mfa.js';
import { invalidateAdminUsersCache } from './auth.js';
import { normalizeMemberRoles } from '$lib/member-roles.js';

const PRIMARY_ADMIN_ERROR = 'Le compte administrateur principal ne peut pas être supprimé.';

function cleanEmail(value) {
	return String(value || '').trim().toLowerCase();
}

function httpError(message, status = 400) {
	const error = new Error(message);
	error.status = status;
	return error;
}

export function isAnonymizedEmail(value) {
	const email = cleanEmail(value);
	return !email || email.endsWith('@anonyme.invalid');
}

function siteBaseUrl() {
	return String(env.PUBLIC_SITE_URL || 'https://couleursenmosaique.fr').replace(/\/+$/, '');
}

function absoluteAssetUrl(value) {
	const raw = String(value || '').trim();
	if (!raw) return '';
	if (/^https?:\/\//i.test(raw)) return raw;
	if (raw.startsWith('/')) return `${siteBaseUrl()}${raw}`;
	return raw;
}

function creationImageUrl(item) {
	if (!item?.image) return '';
	const pbBase = String(env.PUBLIC_PB_URL || '/pb').replace(/\/+$/, '');
	return absoluteAssetUrl(`${pbBase}/api/files/client_creations/${item.id}/${encodeURIComponent(item.image)}`);
}

function parseJsonArray(value) {
	if (Array.isArray(value)) return value.filter((item) => item && typeof item === 'object');
	if (typeof value === 'string' && value.trim()) {
		try {
			const parsed = JSON.parse(value);
			return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') : [];
		} catch {
			return [];
		}
	}
	return [];
}

function emailList(value) {
	return String(value || '')
		.toLowerCase()
		.split(/[,\s;]+/)
		.map((part) => cleanEmail(part))
		.filter(Boolean);
}

function messageMatchesEmail(message, wanted) {
	if (!message || !wanted) return false;
	if (cleanEmail(message.from_email) === wanted) return true;
	if (emailList(message.to_emails).includes(wanted)) return true;
	if (emailList(message.cc_emails).includes(wanted)) return true;
	return false;
}

function threadMatchesEmail(thread, wanted, contactIds = new Set()) {
	if (!thread) return false;
	if (thread.contact_message && contactIds.has(String(thread.contact_message))) return true;
	const participants = Array.isArray(thread.participants) ? thread.participants : [];
	return participants.some((participant) => cleanEmail(participant) === wanted);
}

async function fetchAll(collection, query = {}) {
	const items = [];
	let page = 1;
	for (;;) {
		const res = await pbList(collection, { ...query, page, perPage: 500 });
		const batch = res?.items || [];
		items.push(...batch);
		if (!batch.length || page >= Number(res?.totalPages || 1)) break;
		page += 1;
	}
	return items;
}

async function fetchOptional(collection, query = {}) {
	try {
		return await fetchAll(collection, query);
	} catch (error) {
		console.warn(`[membres] collection ${collection} indisponible :`, error?.message || error);
		return [];
	}
}

export async function collectMemberData(email) {
	const wanted = cleanEmail(email);
	if (!wanted) {
		return {
			account: { email: '' },
			appointments: [],
			orders: [],
			creations: [],
			contactMessages: [],
			mailMessages: []
		};
	}
	const [members, appointments, creations, contactMessages, orders, threads, messages] =
		await Promise.all([
			fetchOptional('members'),
			fetchOptional('appointments', { sort: '-date' }),
			fetchOptional('client_creations', { sort: '-created' }),
			fetchOptional('contact_messages', { sort: '-created' }),
			fetchOptional('shop_orders', { sort: '-created' }),
			fetchOptional('mail_threads', { sort: '-last_message_at' }),
			fetchOptional('mail_messages', { sort: 'sent_at' })
		]);

	const memberRow = members.find((row) => cleanEmail(row.email) === wanted) || null;
	const memberId = String(memberRow?.id || '');

	const mine = (item) => cleanEmail(item?.email) === wanted;
	const myAppointments = appointments.filter(mine);
	const myCreations = creations.filter(mine);
	const myContactMessages = contactMessages.filter(mine);
	const myOrders = orders.filter(
		(item) =>
			mine(item) || (memberId && String(item?.member_id || '') === memberId)
	);

	const contactIds = new Set(myContactMessages.map((item) => String(item.id)));
	const threadIds = new Set();
	for (const thread of threads) {
		if (threadMatchesEmail(thread, wanted, contactIds)) threadIds.add(String(thread.id));
	}
	for (const message of messages) {
		if (messageMatchesEmail(message, wanted) || (message.contact_message && contactIds.has(String(message.contact_message)))) {
			if (message.thread) threadIds.add(String(message.thread));
		}
	}
	const threadById = new Map(threads.map((thread) => [String(thread.id), thread]));
	const myMailMessages = messages.filter((message) => {
		if (messageMatchesEmail(message, wanted)) return true;
		if (message.contact_message && contactIds.has(String(message.contact_message))) return true;
		return Boolean(message.thread && threadIds.has(String(message.thread)));
	});

	const account = memberRow
		? {
				email: cleanEmail(memberRow.email) || wanted,
				username: memberRow.username || '',
				avatar_url: absoluteAssetUrl(memberRow.avatar || ''),
				first_name: memberRow.first_name || '',
				last_name: memberRow.last_name || '',
				phone: memberRow.phone || '',
				address_line1: memberRow.address_line1 || '',
				address_line2: memberRow.address_line2 || '',
				postal_code: memberRow.postal_code || '',
				city: memberRow.city || '',
				country: memberRow.country || '',
				delivery_notes: memberRow.delivery_notes || '',
				roles: normalizeMemberRoles(memberRow.roles, []),
				created: memberRow.created || '',
				updated: memberRow.updated || '',
				last_login_at: memberRow.last_login_at || ''
			}
		: { email: wanted };

	return {
		account,
		appointments: myAppointments.map((item) => ({
			id: item.id,
			reference: item.reference || '',
			name: item.name || '',
			firstname: item.firstname || '',
			email: item.email || '',
			phone: item.phone || '',
			course: item.course || '',
			date: item.date || '',
			slot: item.slot_key || item.slot || '',
			participants: Number(item.participants || 1),
			status: item.status || '',
			payment_status: item.payment_status || '',
			unit_price_cents: Number(item.unit_price_cents || 0),
			amount_cents: Number(item.amount_cents || 0),
			currency: item.currency || 'eur',
			message: item.message || '',
			gift: Boolean(item.gift),
			recipient_name: item.recipient_name || '',
			recipient_firstname: item.recipient_firstname || '',
			recipient_email: item.recipient_email || '',
			recipient_phone: item.recipient_phone || '',
			notify_recipient: Boolean(item.notify_recipient),
			recipient_notify_date: item.recipient_notify_date || '',
			recipient_notified_at: item.recipient_notified_at || '',
			refund_deadline: item.refund_deadline || '',
			created: item.created || '',
			paid_at: item.paid_at || ''
		})),
		orders: myOrders.map((item) => ({
			id: item.id,
			reference: item.reference || '',
			items: Array.isArray(item.items) ? item.items : [],
			amount_cents: Number(item.amount_cents || 0),
			currency: item.currency || 'eur',
			status: item.status || '',
			fulfillment_status: item.fulfillment_status || 'pending',
			tracking_number: item.tracking_number || '',
			tracking_url: item.tracking_url || '',
			fulfillment_updated_at: item.fulfillment_updated_at || '',
			delivery: {
				first_name: item.delivery_first_name || '',
				last_name: item.delivery_last_name || '',
				phone: item.delivery_phone || '',
				address_line1: item.delivery_address_line1 || '',
				address_line2: item.delivery_address_line2 || '',
				postal_code: item.delivery_postal_code || '',
				city: item.delivery_city || '',
				country: item.delivery_country || '',
				delivery_notes: item.delivery_notes || ''
			},
			created: item.created || '',
			paid_at: item.paid_at || ''
		})),
		creations: myCreations.map((item) => ({
			id: item.id,
			title: item.title || '',
			description: item.description || '',
			image: item.image || '',
			image_url: creationImageUrl(item),
			created: item.created || ''
		})),
		contactMessages: myContactMessages.map((item) => ({
			id: item.id,
			name: item.name || '',
			firstname: item.firstname || '',
			email: item.email || '',
			phone: item.phone || '',
			subject: item.subject || '',
			message: item.message || '',
			status: item.status || '',
			source: item.source || '',
			replies: parseJsonArray(item.replies),
			created: item.created || ''
		})),
		mailMessages: myMailMessages.map((item) => ({
			id: item.id,
			thread_subject: threadById.get(String(item.thread || ''))?.subject || '',
			direction: item.direction || '',
			from_name: item.from_name || '',
			from_email: item.from_email || '',
			to_emails: item.to_emails || '',
			cc_emails: item.cc_emails || '',
			subject: item.subject || '',
			body_text: item.body_text || '',
			sent_at: item.sent_at || '',
			received_at: item.received_at || '',
			created: item.created || '',
			attachments: Array.isArray(item.attachments) ? item.attachments : []
		}))
	};
}

async function removeAuthorizedAdminEmail(email) {
	const wanted = cleanEmail(email);
	if (!wanted) return false;
	const rows = await pbList('site_data', {
		perPage: 1,
		filter: 'key = "admin_users"'
	});
	const row = rows?.items?.[0] || null;
	if (!row) return false;
	const raw = row.published;
	let published = null;
	if (Array.isArray(raw)) {
		const filtered = raw.filter((item) => cleanEmail(item) !== wanted);
		if (filtered.length === raw.length) return false;
		published = filtered;
	} else if (raw && typeof raw === 'object' && Array.isArray(raw.emails)) {
		const filtered = raw.emails.filter((item) => cleanEmail(item) !== wanted);
		if (filtered.length === raw.emails.length) return false;
		published = { ...raw, emails: filtered };
	}
	if (published === null) return false;
	await pbUpdate('site_data', row.id, { key: 'admin_users', published });
	invalidateAdminUsersCache();
	return true;
}

export async function deleteMemberAccount(email) {
	const wanted = cleanEmail(email);
	if (!wanted) throw httpError('Adresse e-mail requise.', 400);
	if (wanted === cleanEmail(env.PB_ADMIN_EMAIL || '')) {
		throw httpError(PRIMARY_ADMIN_ERROR, 400);
	}

	const members = await fetchAll('members');
	const memberRows = members.filter((row) => cleanEmail(row.email) === wanted);
	const memberIdSet = new Set(memberRows.map((row) => String(row.id || '')).filter(Boolean));
	const [
		appointments,
		creations,
		contactMessages,
		orders,
		threads,
		messages,
		scheduledReplies,
		welcomeEmails,
		mediaRows
	] = await Promise.all([
		fetchOptional('appointments'),
		fetchOptional('client_creations'),
		fetchOptional('contact_messages'),
		fetchOptional('shop_orders'),
		fetchOptional('mail_threads'),
		fetchOptional('mail_messages'),
		fetchOptional('scheduled_replies'),
		fetchOptional('scheduled_welcome_emails'),
		fetchOptional('media')
	]);

	let updatedAppointments = 0;
	let updatedRecipients = 0;
	for (const item of appointments) {
		const buyerMatch = cleanEmail(item.email) === wanted;
		const recipientMatch = !buyerMatch && cleanEmail(item.recipient_email) === wanted;
		if (!buyerMatch && !recipientMatch) continue;
		if (buyerMatch) {
			const data = {
				name: 'Membre supprimé',
				firstname: '',
				email: `supprime-${item.id}@anonyme.invalid`,
				phone: '',
				message: '',
				admin_notes: '',
				payment_token: '',
				recipient_name: '',
				recipient_firstname: '',
				recipient_email: '',
				recipient_phone: '',
				notify_recipient: false,
				recipient_notify_date: '',
				recipient_notified_at: '',
				ai_reason: '',
				ai_message: '',
				replies: [],
				contact_message: ''
			};
			try {
				await pbUpdate('appointments', item.id, data);
				updatedAppointments += 1;
			} catch (error) {
				try {
					const { contact_message, ...withoutRelation } = data;
					await pbUpdate('appointments', item.id, withoutRelation);
					updatedAppointments += 1;
				} catch (innerError) {
					console.warn('[membres] anonymisation rendez-vous impossible :', innerError?.message || innerError);
				}
			}
		} else {
			try {
				await pbUpdate('appointments', item.id, {
					recipient_name: '',
					recipient_firstname: '',
					recipient_email: '',
					recipient_phone: '',
					notify_recipient: false,
					recipient_notify_date: '',
					recipient_notified_at: ''
				});
				updatedRecipients += 1;
			} catch (error) {
				console.warn('[membres] anonymisation destinataire impossible :', error?.message || error);
			}
		}
	}

	const deletedCreationsItems = creations.filter((item) => cleanEmail(item.email) === wanted);
	let deletedCreations = 0;
	for (const item of deletedCreationsItems) {
		try {
			await pbDelete('client_creations', item.id);
			deletedCreations += 1;
		} catch (error) {
			console.warn('[membres] suppression réalisation impossible :', error?.message || error);
		}
	}

	const contactMessagesToDelete = contactMessages.filter((item) => cleanEmail(item.email) === wanted);
	const deletedContactIds = new Set();
	let deletedMessages = 0;
	for (const item of contactMessagesToDelete) {
		try {
			await pbDelete('contact_messages', item.id);
			deletedContactIds.add(String(item.id));
			deletedMessages += 1;
		} catch (error) {
			console.warn('[membres] suppression message impossible :', error?.message || error);
		}
	}

	let anonymizedOrders = 0;
	let deletedOrders = 0;
	const ordersToProcess = orders.filter(
		(item) =>
			cleanEmail(item.email) === wanted ||
			(item.member_id && memberIdSet.has(String(item.member_id)))
	);
	for (const order of ordersToProcess) {
		const isPaidRecord =
			order.status === 'paid' ||
			order.status === 'refunded' ||
			Boolean(String(order.paid_at || '').trim());
		if (!isPaidRecord) {
			try {
				await pbDelete('shop_orders', order.id);
				deletedOrders += 1;
			} catch (error) {
				console.warn('[membres] suppression commande non payée impossible :', error?.message || error);
			}
			continue;
		}
		try {
			await pbUpdate('shop_orders', order.id, {
				member_id: '',
				email: '',
				customer_name: '',
				payment_token: '',
				delivery_first_name: '',
				delivery_last_name: '',
				delivery_phone: '',
				delivery_address_line1: '',
				delivery_address_line2: '',
				delivery_postal_code: '',
				delivery_city: '',
				delivery_country: '',
				delivery_notes: ''
			});
			anonymizedOrders += 1;
		} catch (error) {
			console.warn('[membres] anonymisation commande impossible :', error?.message || error);
		}
	}

	const threadIdsToDelete = new Set();
	for (const thread of threads) {
		if (threadMatchesEmail(thread, wanted, deletedContactIds)) {
			threadIdsToDelete.add(String(thread.id));
		}
	}
	const messageIdsToDelete = new Set();
	for (const message of messages) {
		const directMatch =
			messageMatchesEmail(message, wanted) ||
			(message.contact_message && deletedContactIds.has(String(message.contact_message)));
		if (directMatch) {
			messageIdsToDelete.add(String(message.id));
			if (message.thread) threadIdsToDelete.add(String(message.thread));
		}
		if (message.thread && threadIdsToDelete.has(String(message.thread))) {
			messageIdsToDelete.add(String(message.id));
		}
	}

	let deletedScheduledReplies = 0;
	for (const item of scheduledReplies.filter((entry) => threadIdsToDelete.has(String(entry.thread)))) {
		try {
			await pbDelete('scheduled_replies', item.id);
			deletedScheduledReplies += 1;
		} catch (error) {
			console.warn('[membres] suppression réponse programmée impossible :', error?.message || error);
		}
	}
	let deletedMailMessages = 0;
	for (const message of messages.filter((entry) => messageIdsToDelete.has(String(entry.id)))) {
		try {
			await pbDelete('mail_messages', message.id);
			deletedMailMessages += 1;
		} catch (error) {
			console.warn('[membres] suppression e-mail impossible :', error?.message || error);
		}
	}
	let deletedThreads = 0;
	for (const thread of threads.filter((entry) => threadIdsToDelete.has(String(entry.id)))) {
		try {
			await pbDelete('mail_threads', thread.id);
			deletedThreads += 1;
		} catch (error) {
			console.warn('[membres] suppression fil impossible :', error?.message || error);
		}
	}

	let deletedScheduledWelcomeEmails = 0;
	for (const item of welcomeEmails.filter(
		(entry) => cleanEmail(entry.email) === wanted || memberIdSet.has(String(entry.member || ''))
	)) {
		try {
			await pbDelete('scheduled_welcome_emails', item.id);
			deletedScheduledWelcomeEmails += 1;
		} catch (error) {
			console.warn('[membres] suppression e-mail de bienvenue programmé impossible :', error?.message || error);
		}
	}

	let deletedMedia = 0;
	const targetAvatars = new Set(
		memberRows.map((row) => String(row.avatar || '').trim()).filter(Boolean)
	);
	if (targetAvatars.size) {
		const otherAvatars = new Set(
			members
				.filter((row) => !memberIdSet.has(String(row.id || '')))
				.map((row) => String(row.avatar || '').trim())
				.filter(Boolean)
		);
		const avatarsToDelete = [...targetAvatars].filter((avatar) => !otherAvatars.has(avatar));
		for (const record of mediaRows) {
			if (String(record.folder || '') !== 'avatars') continue;
			const recordId = String(record.id || '');
			if (!recordId) continue;
			const recordUrl = String(record.url || '').trim();
			const matches = avatarsToDelete.some(
				(avatar) =>
					(recordUrl && avatar === recordUrl) ||
					avatar.includes(`/media/${recordId}/`) ||
					avatar.includes(`/${recordId}/${record.file || ''}`)
			);
			if (!matches) continue;
			try {
				await pbDelete('media', recordId);
				deletedMedia += 1;
			} catch (error) {
				console.warn('[membres] suppression image de profil impossible :', error?.message || error);
			}
		}
	}

	let deletedMembers = 0;
	for (const row of memberRows) {
		try {
			await pbDelete('members', row.id);
			deletedMembers += 1;
		} catch (error) {
			console.warn('[membres] suppression compte impossible :', error?.message || error);
		}
	}
	if (memberRows.length && deletedMembers === 0) {
		throw httpError('Suppression du compte impossible.', 500);
	}

	let removedAdminAccess = false;
	try {
		removedAdminAccess = await removeAuthorizedAdminEmail(wanted);
	} catch (error) {
		console.warn('[membres] retrait accès administrateur impossible :', error?.message || error);
	}
	let removedMfa = false;
	try {
		removedMfa = await removeMfaConfig(wanted);
	} catch (error) {
		console.warn('[membres] suppression configuration MFA impossible :', error?.message || error);
	}

	return {
		ok: true,
		deletedMembers,
		updatedAppointments,
		updatedRecipients,
		anonymizedOrders,
		deletedOrders,
		deletedCreations,
		deletedMessages,
		deletedMailMessages,
		deletedThreads,
		deletedScheduledReplies,
		deletedScheduledWelcomeEmails,
		deletedMedia,
		removedAdminAccess,
		removedMfa
	};
}
