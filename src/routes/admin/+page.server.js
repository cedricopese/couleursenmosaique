import { pbList } from '$server/pb.js';
import { getAiSettings, getSiteSettings } from '$server/content.js';
import { getPaymentConfig, isStripeConfigured } from '$server/payments.js';
import { isAiConfigured } from '$server/ai.js';
import { ensureLegacyMigrated, isMailboxConfigured } from '$server/mail.js';
import { listMemberAccounts, syncMemberAccountsFromClients } from '$server/member-accounts.js';
import { getRolePermissions } from '$server/role-permissions.js';
import { listRoleAudit } from '$server/role-audit.js';
import { MEMBER_ROLE_IDS, normalizeMemberRoles } from '$lib/member-roles.js';
import {
	roleHasPermission,
	sectionsForPermissions,
	transmissibleRolesFor
} from '$lib/role-permissions.js';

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

export async function load({ locals }) {
	let appointments = [];
	let messages = [];
	let creations = [];
	try {
		const res = await pbList('appointments', { perPage: 500, sort: 'date,slot' });
		appointments = res.items || [];
	} catch (error) {
		console.warn('[admin] chargement des rendez-vous impossible :', error?.message || error);
	}
	try {
		const res = await pbList('contact_messages', { perPage: 500, sort: '-created' });
		messages = res.items || [];
	} catch (error) {
		console.warn('[admin] chargement des demandes de contact impossible :', error?.message || error);
	}
	try {
		const res = await pbList('client_creations', { perPage: 500, sort: '-created' });
		creations = res.items || [];
	} catch (error) {
		console.warn('[admin] chargement des réalisations impossible :', error?.message || error);
	}
	let payment = null;
	let identity = null;
	let catalog = null;
	let galleries = [];
	try {
		const settings = await getSiteSettings();
		payment = getPaymentConfig(settings);
		identity = settings.identity || null;
		catalog = settings.catalog || null;
		galleries = Array.isArray(settings.galleries) ? settings.galleries : [];
	} catch (error) {
		console.warn('[admin] réglages de paiement indisponibles :', error?.message || error);
	}
	let shopProducts = [];
	let shopOrders = [];
	try {
		shopProducts = await fetchAll('shop_products', { sort: 'sort_order,title' });
	} catch (error) {
		console.warn('[admin] produits boutique indisponibles :', error?.message || error);
	}
	try {
		shopOrders = await fetchAll('shop_orders', { sort: '-created' });
	} catch (error) {
		console.warn('[admin] commandes boutique indisponibles :', error?.message || error);
	}
	let ai = null;
	try {
		ai = await getAiSettings();
	} catch (error) {
		console.warn('[admin] réglages IA indisponibles :', error?.message || error);
	}
	let mailThreads = [];
	let mailMessages = [];
	let mailSyncError = '';
	let scheduledReplies = [];
	let memberAccounts = [];
	const user = locals.user;
	const roles = Array.isArray(user?.roles) && user.roles.length
		? normalizeMemberRoles(user.roles, [])
		: normalizeMemberRoles([user?.role || 'client'], []);
	const rolePermissions = await getRolePermissions();
	const allowedSections = sectionsForPermissions(roles, rolePermissions);
	const isAdmin = roles.includes('admin');
	const canManageAccounts = roleHasPermission(roles, 'accounts_manage', rolePermissions);
	const transmissibleRoles = transmissibleRolesFor(roles);
	const allowedRoles = isAdmin
		? [...MEMBER_ROLE_IDS]
		: roleHasPermission(roles, 'roles_transmit', rolePermissions)
			? transmissibleRoles
			: [];
	const canManageRoles = allowedRoles.length > 0;
	const roleAudit = isAdmin ? await listRoleAudit({ limit: 80 }) : [];
	if (
		allowedSections.includes('accounts') ||
		canManageAccounts ||
		canManageRoles
	) {
		try {
			await syncMemberAccountsFromClients();
			memberAccounts = await listMemberAccounts();
		} catch (error) {
			console.warn('[admin] comptes membres indisponibles :', error?.message || error);
		}
	}
	try {
		await ensureLegacyMigrated();
		mailThreads = await fetchAll('mail_threads', { sort: '-last_message_at' });
		mailMessages = await fetchAll('mail_messages', { sort: 'sent_at' });
	} catch (error) {
		mailSyncError = error?.message || String(error);
		console.warn('[admin] messagerie indisponible :', mailSyncError);
	}
	try {
		scheduledReplies = await fetchAll('scheduled_replies', { sort: 'send_at' });
	} catch (error) {
		console.warn('[admin] envois programmés indisponibles :', error?.message || error);
	}

	return {
		user,
		isAdmin,
		canManageAccounts,
		canManageRoles,
		allowedRoles,
		roleAudit,
		rolePermissions: isAdmin ? rolePermissions : null,
		allowedSections,
		memberAccounts,
		appointments,
		messages,
		creations,
		payment,
		identity,
		catalog,
		galleries,
		shopProducts,
		shopOrders,
		stripeReady: isStripeConfigured(),
		ai,
		aiConfigured: isAiConfigured(),
		mailThreads,
		mailMessages,
		scheduledReplies,
		mailboxConfigured: isMailboxConfigured(),
		mailSyncError
	};
}
