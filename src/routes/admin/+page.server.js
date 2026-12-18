import { pbList } from '$server/pb.js';

export async function load({ locals }) {
	let appointments = [];
	try {
		const res = await pbList('appointments', { perPage: 500, sort: 'date,slot' });
		appointments = res.items || [];
	} catch (error) {
		console.warn('[admin] chargement des rendez-vous impossible :', error?.message || error);
	}
	return {
		user: locals.user,
		appointments
	};
}
