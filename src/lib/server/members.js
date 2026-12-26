import { pbDelete, pbList, pbUpdate } from './pb.js';

function cleanEmail(value) {
	return String(value || '').trim().toLowerCase();
}

export function isAnonymizedEmail(value) {
	const email = cleanEmail(value);
	return !email || email.endsWith('@anonyme.invalid');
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

export async function collectMemberData(email) {
	const wanted = cleanEmail(email);
	if (!wanted) return { appointments: [], creations: [], contactMessages: [], orders: [] };
	let appointments = [];
	let creations = [];
	let contactMessages = [];
	let orders = [];
	try {
		appointments = await fetchAll('appointments', { sort: '-date' });
	} catch (error) {
		console.warn('[membres] rendez-vous indisponibles :', error?.message || error);
	}
	try {
		creations = await fetchAll('client_creations', { sort: '-created' });
	} catch (error) {
		console.warn('[membres] réalisations indisponibles :', error?.message || error);
	}
	try {
		contactMessages = await fetchAll('contact_messages', { sort: '-created' });
	} catch (error) {
		console.warn('[membres] messages indisponibles :', error?.message || error);
	}
	try {
		orders = await fetchAll('shop_orders', { sort: '-created' });
	} catch {
		orders = [];
	}
	const mine = (item) => cleanEmail(item?.email) === wanted;
	return {
		appointments: appointments.filter(mine).map((item) => ({
			id: item.id,
			reference: item.reference || '',
			course: item.course || '',
			date: item.date || '',
			slot: item.slot_key || item.slot || '',
			participants: Number(item.participants || 1),
			status: item.status || '',
			payment_status: item.payment_status || '',
			amount_cents: Number(item.amount_cents || 0),
			currency: item.currency || 'eur',
			message: item.message || '',
			gift: Boolean(item.gift),
			recipient_name: item.recipient_name || '',
			recipient_firstname: item.recipient_firstname || '',
			recipient_email: item.recipient_email || '',
			recipient_phone: item.recipient_phone || '',
			created: item.created || '',
			paid_at: item.paid_at || ''
		})),
		creations: creations.filter(mine).map((item) => ({
			id: item.id,
			title: item.title || '',
			description: item.description || '',
			image: item.image || '',
			created: item.created || ''
		})),
		contactMessages: contactMessages.filter(mine).map((item) => ({
			id: item.id,
			name: item.name || '',
			firstname: item.firstname || '',
			email: item.email || '',
			phone: item.phone || '',
			subject: item.subject || '',
			message: item.message || '',
			status: item.status || '',
			created: item.created || ''
		})),
		orders: orders.filter(mine).map((item) => ({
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
		}))
	};
}

export async function deleteMemberAccount(email) {
	const wanted = cleanEmail(email);
	if (!wanted) return { ok: false };
	const allAppointments = await fetchAll('appointments').catch(() => []);
	const mineAppointments = allAppointments.filter((item) => cleanEmail(item.email) === wanted);
	let updatedAppointments = 0;
	for (const item of mineAppointments) {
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
	}

	let deletedCreations = 0;
	const allCreations = await fetchAll('client_creations').catch(() => []);
	for (const item of allCreations.filter((entry) => cleanEmail(entry.email) === wanted)) {
		try {
			await pbDelete('client_creations', item.id);
			deletedCreations += 1;
		} catch (error) {
			console.warn('[membres] suppression réalisation impossible :', error?.message || error);
		}
	}

	let deletedMessages = 0;
	const allContactMessages = await fetchAll('contact_messages').catch(() => []);
	const deletedContactIds = new Set();
	for (const item of allContactMessages.filter((entry) => cleanEmail(entry.email) === wanted)) {
		try {
			await pbDelete('contact_messages', item.id);
			deletedContactIds.add(item.id);
			deletedMessages += 1;
		} catch (error) {
			console.warn('[membres] suppression message impossible :', error?.message || error);
		}
	}

	const threads = await fetchAll('mail_threads').catch(() => []);
	const messages = await fetchAll('mail_messages').catch(() => []);
	const threadIdsToDelete = new Set();
	for (const thread of threads) {
		const participants = Array.isArray(thread.participants) ? thread.participants : [];
		if (
			(thread.contact_message && deletedContactIds.has(thread.contact_message)) ||
			participants.some((participant) => cleanEmail(participant) === wanted)
		) {
			threadIdsToDelete.add(thread.id);
		}
	}
	for (const message of messages) {
		const fromMatch = cleanEmail(message.from_email) === wanted;
		const toMatch = String(message.to_emails || '')
			.toLowerCase()
			.split(/[,\s;]+/)
			.some((part) => cleanEmail(part) === wanted);
		if (fromMatch || toMatch) threadIdsToDelete.add(message.thread);
	}
	let deletedMailMessages = 0;
	for (const message of messages.filter((entry) => threadIdsToDelete.has(entry.thread))) {
		try {
			await pbDelete('mail_messages', message.id);
			deletedMailMessages += 1;
		} catch (error) {
			console.warn('[membres] suppression e-mail impossible :', error?.message || error);
		}
	}
	let deletedThreads = 0;
	for (const threadId of threadIdsToDelete) {
		try {
			await pbDelete('mail_threads', threadId);
			deletedThreads += 1;
		} catch (error) {
			console.warn('[membres] suppression fil impossible :', error?.message || error);
		}
	}

	try {
		const orders = await fetchAll('shop_orders').catch(() => []);
		for (const order of orders.filter((entry) => cleanEmail(entry.email) === wanted)) {
			await pbUpdate('shop_orders', order.id, {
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
			}).catch(() => {});
		}
	} catch {
		// collection boutique absente ou vide
	}

	try {
		const accounts = await fetchAll('members').catch(() => []);
		for (const account of accounts.filter((entry) => cleanEmail(entry.email) === wanted)) {
			await pbUpdate('members', account.id, {
				email: `supprime-${account.id}@anonyme.invalid`,
				first_name: '',
				last_name: '',
				phone: '',
				address_line1: '',
				address_line2: '',
				postal_code: '',
				city: '',
				country: '',
				delivery_notes: '',
				roles: ['client'],
				magic_token: '',
				magic_expires: ''
			}).catch(() => {});
		}
	} catch {
		// collection membres absente
	}

	return {
		ok: true,
		updatedAppointments,
		deletedCreations,
		deletedMessages,
		deletedMailMessages,
		deletedThreads
	};
}
