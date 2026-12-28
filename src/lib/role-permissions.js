import {
	normalizeMemberRoles,
	STAFF_ROLE_IDS,
	TRANSMISSIBLE_ROLE_IDS
} from './member-roles.js';

/**
 * Catalogue lisible des API d'administration et d'édition.
 * Chaque permission regroupe un ensemble cohérent de routes ; les chemins
 * affichés dans l'admin correspondent aux préfixes réellement contrôlés.
 */
export const API_PERMISSIONS = [
	{
		id: 'appointments',
		category: 'Rendez-vous',
		label: 'Rendez-vous',
		description:
			'Consulter, créer, modifier et supprimer les rendez-vous, et lancer les analyses IA associées.',
		apis: [
			'POST /api/admin/appointments',
			'PATCH / DELETE /api/admin/appointments/[id]',
			'POST /api/admin/appointments/[id]/ai'
		]
	},
	{
		id: 'messages',
		category: 'Messagerie',
		label: 'Messagerie & demandes de contact',
		description:
			'Demandes de contact, boîte mail, réponses, brouillons IA, envois programmés et synchronisation IMAP.',
		apis: [
			'PATCH / DELETE /api/admin/messages/[id]',
			'POST /api/admin/messages/[id]/ai',
			'POST /api/admin/mail',
			'POST /api/admin/replies'
		]
	},
	{
		id: 'catalog',
		category: 'Catalogue',
		label: 'Cours & créneaux',
		description: 'Cours, créneaux, tarifs et paramètres de réservation.',
		apis: ['GET / PUT / PATCH /api/admin/catalog']
	},
	{
		id: 'accounts_read',
		category: 'Comptes & rôles',
		label: 'Comptes — consultation',
		description: 'Lire la liste des comptes membres, leurs rôles et leurs informations.',
		apis: ['GET /api/admin/members']
	},
	{
		id: 'accounts_manage',
		category: 'Comptes & rôles',
		label: 'Comptes - gestion',
		description:
			'Créer, modifier et supprimer les comptes, éditer les profils et envoyer les liens de connexion ou e-mails de bienvenue. L’attribution des rôles dépend de la permission « Élévation / transmission des rôles ».',
		apis: ['POST / PATCH / DELETE /api/admin/members']
	},
	{
		id: 'roles_transmit',
		category: 'Comptes & rôles',
		label: 'Élévation / transmission des rôles',
		description:
			'Attribuer ou retirer à un autre compte les rôles staff que l’on possède (Éditorial, Boutique, Support). Jamais Administrateur, ni ses propres rôles.',
		apis: ['PATCH /api/admin/members (rôles uniquement)']
	},
	{
		id: 'shop',
		category: 'Boutique',
		label: 'Boutique — produits & commandes',
		description:
			'Créer et modifier les produits, consulter les commandes, mettre à jour les statuts de livraison et les suivis.',
		apis: [
			'GET / POST /api/admin/shop/products',
			'PATCH / DELETE /api/admin/shop/products/[id]',
			'GET / PATCH /api/admin/shop/orders'
		]
	},
	{
		id: 'creations',
		category: 'Contenus',
		label: 'Réalisations des élèves',
		description: 'Ajouter, modifier et supprimer les réalisations visibles dans l’espace membre.',
		apis: [
			'GET / POST /api/admin/creations',
			'PATCH / DELETE /api/admin/creations/[id]'
		]
	},
	{
		id: 'media',
		category: 'Contenus',
		label: 'Images & galeries',
		description: 'Téléverser, modifier et organiser les médias et les galeries du site.',
		apis: [
			'GET / POST /api/admin/media',
			'PATCH / DELETE /api/admin/media/[id]',
			'GET / PUT / PATCH /api/admin/galleries'
		]
	},
	{
		id: 'payment',
		category: 'Paramètres',
		label: 'Paiement & tarifs',
		description: 'Tarifs, délais de remboursement et paramètres de paiement Stripe.',
		apis: ['PATCH /api/admin/payment']
	},
	{
		id: 'ai',
		category: 'Paramètres',
		label: 'Assistant IA — administration',
		description: 'Configurer l’assistant IA et lancer les analyses globales.',
		apis: ['GET / PATCH / POST /api/admin/ai']
	},
	{
		id: 'security',
		category: 'Paramètres',
		label: 'Sécurité',
		description: 'Configurer la double authentification et les réglages de sécurité.',
		apis: ['GET / POST /api/admin/security']
	},
	{
		id: 'edit_site',
		category: 'Site & apparence',
		label: 'Édition du site',
		description:
			'Modifier les pages, thèmes, médias, polices et enregistrer les changements en direct.',
		apis: [
			'GET /api/edit/state',
			'GET / POST /api/edit/pages',
			'GET / POST /api/edit/themes',
			'DELETE /api/edit/themes/[id]',
			'GET / POST /api/edit/media',
			'POST /api/edit/fonts',
			'POST /api/edit/live'
		]
	},
	{
		id: 'edit_ai',
		category: 'Site & apparence',
		label: 'Assistant IA — éditeur',
		description: 'Utiliser l’assistant IA de l’éditeur de site.',
		apis: ['GET / POST / DELETE /api/edit/ai']
	}
];

export const API_PERMISSION_IDS = API_PERMISSIONS.map((permission) => permission.id);

export const CONFIGURABLE_ROLE_IDS = ['editorial', 'boutique', 'support'];
export const PERMISSION_MATRIX_ROLE_IDS = ['admin', ...CONFIGURABLE_ROLE_IDS];

export const DEFAULT_ROLE_PERMISSIONS = {
	admin: [...API_PERMISSION_IDS],
	editorial: ['creations', 'media', 'edit_site'],
	boutique: ['catalog', 'shop', 'media'],
	support: ['appointments', 'messages', 'accounts_read', 'creations', 'ai', 'edit_ai']
};

export function defaultRolePermissions() {
	return structuredClone(DEFAULT_ROLE_PERMISSIONS);
}

export function normalizeRolePermissions(input) {
	const defaults = DEFAULT_ROLE_PERMISSIONS;
	const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
	const out = { admin: [...API_PERMISSION_IDS] };
	for (const roleId of CONFIGURABLE_ROLE_IDS) {
		if (Array.isArray(source[roleId])) {
			const selected = new Set(
				source[roleId]
					.map((value) => String(value || '').trim())
					.filter((value) => API_PERMISSION_IDS.includes(value))
			);
			out[roleId] = API_PERMISSION_IDS.filter((id) => selected.has(id));
		} else {
			out[roleId] = [...(defaults[roleId] || [])];
		}
	}
	return out;
}

export function effectivePermissions(roles, permissions = null) {
	const normalizedRoles = normalizeMemberRoles(roles, []);
	if (normalizedRoles.includes('admin')) return new Set(API_PERMISSION_IDS);
	const config = normalizeRolePermissions(permissions);
	const result = new Set();
	for (const roleId of normalizedRoles) {
		for (const permissionId of config[roleId] || []) result.add(permissionId);
	}
	return result;
}

export function roleHasPermission(roles, permissionId, permissions = null) {
	if (!permissionId) return false;
	if (permissionId === 'admin_only') return normalizeMemberRoles(roles, []).includes('admin');
	return effectivePermissions(roles, permissions).has(permissionId);
}

/** Rôles staff qu'un membre possède et peut transmettre (jamais Administrateur). */
export function transmissibleRolesFor(roles) {
	const normalized = normalizeMemberRoles(roles, []);
	return TRANSMISSIBLE_ROLE_IDS.filter((roleId) => normalized.includes(roleId));
}

export const SECTION_PERMISSION_RULES = {
	stats: null,
	appointments: ['appointments'],
	messages: ['messages'],
	catalog: ['catalog'],
	accounts: ['accounts_read', 'accounts_manage', 'roles_transmit'],
	roles: ['admin_only'],
	shop: ['shop'],
	payment: ['payment'],
	creations: ['creations'],
	media: ['media'],
	security: ['security'],
	ai: ['ai']
};

export function sectionsForPermissions(roles, permissions = null) {
	const normalizedRoles = normalizeMemberRoles(roles, []);
	const staff = normalizedRoles.some((roleId) => STAFF_ROLE_IDS.includes(roleId));
	if (!staff) return [];
	const effective = effectivePermissions(normalizedRoles, permissions);
	return Object.entries(SECTION_PERMISSION_RULES)
		.filter(([section, rules]) => {
			if (section === 'stats') return true;
			if (section === 'roles') return normalizedRoles.includes('admin');
			return (rules || []).some((permissionId) => effective.has(permissionId));
		})
		.map(([section]) => section);
}

/** Retourne la permission nécessaire pour une requête API (ou 'admin_only'). */
export function permissionIdForApi(pathname, method = 'GET') {
	const path =
		(String(pathname || '').split('?')[0].replace(/\/+$/, '') || '/').toLowerCase();
	const verb = String(method || 'GET').toUpperCase();
	if (path.startsWith('/api/admin/role-permissions')) return 'admin_only';
	if (path === '/api/admin/members' || path.startsWith('/api/admin/members/')) {
		return verb === 'GET' ? 'accounts_read' : 'accounts_manage';
	}
	if (path.startsWith('/api/admin/appointments')) return 'appointments';
	if (
		path.startsWith('/api/admin/messages') ||
		path.startsWith('/api/admin/mail') ||
		path.startsWith('/api/admin/replies')
	) {
		return 'messages';
	}
	if (path.startsWith('/api/admin/catalog')) return 'catalog';
	if (path.startsWith('/api/admin/shop')) return 'shop';
	if (path.startsWith('/api/admin/creations')) return 'creations';
	if (path.startsWith('/api/admin/media') || path.startsWith('/api/admin/galleries')) {
		return 'media';
	}
	if (path.startsWith('/api/admin/payment')) return 'payment';
	if (path.startsWith('/api/admin/ai')) return 'ai';
	if (path.startsWith('/api/admin/security')) return 'security';
	if (path.startsWith('/api/edit/ai')) return 'edit_ai';
	if (path.startsWith('/api/edit')) return 'edit_site';
	if (path.startsWith('/api/admin/')) return 'admin_only';
	return '';
}
