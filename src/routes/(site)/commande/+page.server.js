import { assertNavRouteAllowed } from '$server/nav-guard.js';
import { getMemberByEmail } from '$server/member-accounts.js';
import { isDeliveryProfileComplete } from '$lib/member-profile.js';

export async function load({ url, cookies, locals }) {
	await assertNavRouteAllowed({ url, cookies });
	const clientEmail = String(locals.client?.email || '').trim().toLowerCase();
	let member = null;
	if (clientEmail) {
		member = await getMemberByEmail(clientEmail);
	}
	return {
		clientEmail,
		member: member
			? {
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
					deliveryComplete: isDeliveryProfileComplete(member)
				}
			: null,
		deliveryComplete: member ? isDeliveryProfileComplete(member) : false
	};
}
