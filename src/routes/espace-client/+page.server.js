import { redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/public';
import { pbList } from '$server/pb.js';
import { getSiteSettings } from '$server/content.js';
import { getMemberByEmail } from '$server/member-accounts.js';
import { appointmentSlotId } from '$lib/catalog.js';
import { withBase } from '$lib/base.js';
import { deliveryProfileFromRecord } from '$lib/member-profile.js';

export async function load({ locals }) {
	if (!locals.client?.email) {
		throw redirect(303, withBase('/espace-client/connexion'));
	}
	const email = locals.client.email;
	let appointments = [];
	let creations = [];
	let maxParticipants = 5;
	let catalog = null;
	let identity = null;
	let orders = [];
	let member = null;
	try {
		member = await getMemberByEmail(email);
	} catch {
		member = null;
	}
	try {
		const res = await pbList('shop_orders', { perPage: 500, sort: '-created' });
		orders = (res.items || [])
			.filter((item) => {
				const ownerEmail = String(item.email || '').trim().toLowerCase();
				if (ownerEmail && ownerEmail === email) return true;
				return Boolean(member?.id && item.member_id && item.member_id === member.id);
			})
			.map((item) => ({
				id: item.id,
				reference: item.reference || '',
				items: Array.isArray(item.items) ? item.items : [],
				amount_cents: Math.max(0, Math.round(Number(item.amount_cents) || 0)),
				currency: item.currency || 'eur',
				status: item.status || 'pending',
				fulfillment_status: item.fulfillment_status || 'pending',
				tracking_number: item.tracking_number || '',
				tracking_url: item.tracking_url || '',
				fulfillment_updated_at: item.fulfillment_updated_at || '',
				delivery: deliveryProfileFromRecord(item),
				created: item.created || '',
				paid_at: item.paid_at || '',
				paymentUrl:
					item.status === 'pending' && item.reference && item.payment_token
						? `/paiement/${encodeURIComponent(item.reference)}?token=${encodeURIComponent(item.payment_token)}`
						: ''
			}));
	} catch (error) {
		console.warn('[espace-client] chargement des commandes impossible :', error?.message || error);
	}
	try {
		const res = await pbList('appointments', { perPage: 500, sort: '-date' });
		appointments = (res.items || [])
			.filter((item) => String(item.email || '').trim().toLowerCase() === email)
			.map((item) => ({
				id: item.id,
				reference: item.reference || '',
				name: item.name || '',
				firstname: item.firstname || '',
				course: item.course || '',
				date: item.date || '',
				slot: appointmentSlotId(item),
				participants: Number(item.participants || 1),
				message: item.message || '',
				status: item.status || 'pending',
				created: item.created || '',
				gift: Boolean(item.gift),
				recipient_name: item.recipient_name || '',
				recipient_firstname: item.recipient_firstname || '',
				recipient_email: item.recipient_email || '',
				recipient_phone: item.recipient_phone || '',
				notify_recipient: Boolean(item.notify_recipient),
				recipient_notify_date: item.recipient_notify_date || '',
				recipient_notified_at: item.recipient_notified_at || '',
				payment_status:
					item.payment_status || (item.status === 'confirmed' ? 'not_required' : 'unpaid'),
				unit_price_cents: Number(item.unit_price_cents || 0),
				amount_cents: Number(item.amount_cents || 0),
				currency: item.currency || 'eur',
				refund_deadline: item.refund_deadline || '',
				paid_at: item.paid_at || '',
				paymentUrl:
					item.status === 'awaiting_payment' &&
					item.payment_status !== 'paid' &&
					item.reference &&
					item.payment_token
						? `/paiement/${encodeURIComponent(item.reference)}?token=${encodeURIComponent(item.payment_token)}`
						: ''
			}));
	} catch (error) {
		console.warn('[espace-client] chargement des rendez-vous impossible :', error?.message || error);
	}
	try {
		const res = await pbList('client_creations', { perPage: 500, sort: '-created' });
		const pbBase = String(env.PUBLIC_PB_URL || '/pb').replace(/\/+$/, '');
		creations = (res.items || [])
			.filter((item) => String(item.email || '').trim().toLowerCase() === email)
			.map((item) => ({
				id: item.id,
				title: item.title || '',
				description: item.description || '',
				created: item.created || '',
				imageUrl: item.image
					? `${pbBase}/api/files/client_creations/${item.id}/${encodeURIComponent(item.image)}`
					: ''
			}));
	} catch (error) {
		console.warn('[espace-client] chargement des réalisations impossible :', error?.message || error);
	}
	try {
		const settings = await getSiteSettings();
		maxParticipants = Math.max(
			1,
			Number(settings?.reservation?.max_participants || 5) || 5
		);
		catalog = settings.catalog || null;
		identity = settings.identity || null;
	} catch {
		// valeur par défaut
	}
	return {
		client: locals.client,
		member: member
			? {
					id: member.id,
					email: member.email,
					first_name: member.first_name,
					last_name: member.last_name,
					phone: member.phone,
					address_line1: member.address_line1,
					address_line2: member.address_line2,
					postal_code: member.postal_code,
					city: member.city,
					country: member.country,
					delivery_notes: member.delivery_notes,
					roles: member.roles,
					deliveryComplete: member.deliveryComplete
				}
			: null,
		appointments,
		orders,
		creations,
		maxParticipants,
		catalog,
		identity
	};
}
