export const MEMBER_ROLES = [
	{
		id: 'admin',
		label: 'Administrateur',
		shortLabel: 'Admin',
		description: 'Accès complet à l’administration, aux réglages et à tous les espaces.'
	},
	{
		id: 'editorial',
		label: 'Éditorial',
		shortLabel: 'Éditorial',
		description: 'Contenus du site, pages, médias, galeries et modèles d’e-mails.'
	},
	{
		id: 'boutique',
		label: 'Boutique & logistique',
		shortLabel: 'Boutique',
		description: 'Produits, commandes, livraisons, expéditions et suivi client.'
	},
	{
		id: 'support',
		label: 'Support & accueil',
		shortLabel: 'Support',
		description: 'Rendez-vous, demandes de contact, messagerie et membres.'
	},
	{
		id: 'client',
		label: 'Client',
		shortLabel: 'Client',
		description: 'A passé une commande sur la boutique en ligne.'
	},
	{
		id: 'eleve',
		label: 'Élève',
		shortLabel: 'Élève',
		description: 'A participé à un cours (rendez-vous confirmé ou terminé).'
	}
];

export const MEMBER_ROLE_IDS = MEMBER_ROLES.map((role) => role.id);
export const STAFF_ROLE_IDS = ['admin', 'editorial', 'boutique', 'support'];

export function normalizeMemberRoles(value, fallback = []) {
	const list = Array.isArray(value)
		? value
		: typeof value === 'string'
			? value.split(',')
			: [];
	const seen = new Set();
	const roles = [];
	for (const raw of list) {
		const id = String(raw || '').trim().toLowerCase();
		if (!MEMBER_ROLE_IDS.includes(id) || seen.has(id)) continue;
		seen.add(id);
		roles.push(id);
	}
	if (!roles.length) {
		for (const id of fallback) {
			if (MEMBER_ROLE_IDS.includes(id) && !seen.has(id)) {
				seen.add(id);
				roles.push(id);
			}
		}
	}
	return roles;
}

export function memberRoleLabel(id) {
	return MEMBER_ROLES.find((role) => role.id === id)?.label || id;
}

export function memberRolesLabels(roles) {
	return normalizeMemberRoles(roles).map(memberRoleLabel);
}

export function hasStaffRole(roles) {
	return normalizeMemberRoles(roles, []).some((role) => STAFF_ROLE_IDS.includes(role));
}

export function isAdminMember(roles) {
	return normalizeMemberRoles(roles, []).includes('admin');
}

export function primaryStaffRole(roles) {
	const normalized = normalizeMemberRoles(roles, []);
	return STAFF_ROLE_IDS.find((role) => normalized.includes(role)) || '';
}

/** Sections d'administration autorisées selon les rôles du membre. */
export const ADMIN_SECTION_ROLES = {
	stats: STAFF_ROLE_IDS,
	appointments: ['admin', 'support'],
	messages: ['admin', 'support'],
	catalog: ['admin', 'boutique'],
	accounts: ['admin', 'support'],
	shop: ['admin', 'boutique'],
	payment: ['admin'],
	creations: ['admin', 'support', 'editorial'],
	media: ['admin', 'editorial', 'boutique'],
	security: ['admin'],
	ai: ['admin', 'support']
};

export function adminCanAccessSection(roles, section) {
	const normalized = normalizeMemberRoles(roles, []);
	if (normalized.includes('admin')) return true;
	const allowed = ADMIN_SECTION_ROLES[section];
	if (!allowed) return true;
	return normalized.some((role) => allowed.includes(role));
}

export function adminSectionsForRoles(roles) {
	const normalized = normalizeMemberRoles(roles, []);
	if (normalized.includes('admin')) return Object.keys(ADMIN_SECTION_ROLES);
	return Object.keys(ADMIN_SECTION_ROLES).filter((section) => adminCanAccessSection(normalized, section));
}
