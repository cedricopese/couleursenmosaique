import { randomBytes } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { pbCreate, pbGetOne, pbList, pbUpdate } from './pb.js';
import { normalizeMemberRoles, hasStaffRole } from '$lib/member-roles.js';
import {
	deliveryProfileFromRecord,
	isDeliveryProfileComplete,
	missingDeliveryFields,
	normalizeDeliveryProfile
} from '$lib/member-profile.js';

const COLLECTION = 'members';
const MAGIC_TTL_MS = 1000 * 60 * 30;

function cleanEmail(value) {
	return String(value || '').trim().toLowerCase();
}

function cleanText(value, max = 240) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function normalizeUsername(value) {
	return cleanText(value, 60).replace(/^@+/, '');
}

async function usernameTaken(username, excludeId = '') {
	const wanted = normalizeUsername(username).toLowerCase();
	if (!wanted) return false;
	const rows = await fetchAll();
	return rows.some(
		(row) =>
			String(row.id || '') !== String(excludeId || '') &&
			normalizeUsername(row.username).toLowerCase() === wanted
	);
}

async function assertUsernameAvailable(username, excludeId = '') {
	if (await usernameTaken(username, excludeId)) {
		const error = new Error('Ce nom d’utilisateur est déjà utilisé.');
		error.status = 409;
		throw error;
	}
}

async function fetchAll(query = {}) {
	const items = [];
	let page = 1;
	for (;;) {
		const res = await pbList(COLLECTION, { ...query, page, perPage: 500 });
		const batch = res?.items || [];
		items.push(...batch);
		if (!batch.length || page >= Number(res?.totalPages || 1)) break;
		page += 1;
	}
	return items;
}

export function normalizeMemberRecord(row = {}) {
	const profile = deliveryProfileFromRecord(row);
	const roles = normalizeMemberRoles(row.roles, []);
	return {
		id: row.id || '',
		email: cleanEmail(row.email),
		username: normalizeUsername(row.username),
		avatar: cleanText(row.avatar, 500),
		...profile,
		delivery: profile,
		roles,
		staff: hasStaffRole(roles),
		magic_expires: row.magic_expires || '',
		last_login_at: row.last_login_at || '',
		created: row.created || '',
		updated: row.updated || '',
		deliveryComplete: isDeliveryProfileComplete(profile),
		missingDeliveryFields: missingDeliveryFields(profile)
	};
}

export async function listMemberAccounts() {
	try {
		const rows = await fetchAll({ sort: '-created' });
		return rows
			.map(normalizeMemberRecord)
			.filter((member) => member.email)
			.sort(
				(a, b) =>
					String(a.last_name || a.first_name || a.email).localeCompare(
						String(b.last_name || b.first_name || b.email),
						'fr'
					) || a.email.localeCompare(b.email)
			);
	} catch (error) {
		console.warn('[membres] comptes indisponibles :', error?.message || error);
		return [];
	}
}

/**
 * Crée automatiquement les comptes manquants à partir des rendez-vous
 * confirmés/en attente de paiement et des commandes boutique existantes, afin
 * que le gestionnaire de rôles couvre tous les membres connus.
 */
export async function syncMemberAccountsFromClients() {
	try {
		const existing = new Set(
			(await fetchAll()).map((row) => cleanEmail(row.email)).filter(Boolean)
		);
		const candidates = new Map();
		const courseEmails = new Set();
		const orderEmails = new Set();
		const remember = (email, profile = {}) => {
			const key = cleanEmail(email);
			if (!key || key.endsWith('@anonyme.invalid') || key.endsWith('@exemple.test')) return;
			const current = candidates.get(key) || {};
			candidates.set(key, {
				...current,
				...Object.fromEntries(
					Object.entries(profile).filter(([, v]) => String(v || '').trim())
				)
			});
		};
		const appointments = await fetchAllCollection('appointments').catch(() => []);
		for (const item of appointments) {
			if (!['confirmed', 'completed', 'awaiting_payment'].includes(item.status)) continue;
			const email = cleanEmail(item.email);
			if (['confirmed', 'completed'].includes(item.status) && email) {
				courseEmails.add(email);
			}
			remember(email, {
				first_name: item.firstname || '',
				last_name: item.name || '',
				phone: item.phone || ''
			});
		}
		const orders = await fetchAllCollection('shop_orders').catch(() => []);
		for (const item of orders) {
			if (!item.email) continue;
			const email = cleanEmail(item.email);
			if (email) orderEmails.add(email);
			remember(email, {
				first_name: item.delivery_first_name || '',
				last_name: item.delivery_last_name || '',
				phone: item.delivery_phone || '',
				address_line1: item.delivery_address_line1 || '',
				address_line2: item.delivery_address_line2 || '',
				postal_code: item.delivery_postal_code || '',
				city: item.delivery_city || '',
				country: item.delivery_country || 'France',
				delivery_notes: item.delivery_notes || ''
			});
		}
		const adminEmails = new Set();
		const primaryAdminEmail = cleanEmail(env.PB_ADMIN_EMAIL || '');
		if (primaryAdminEmail) adminEmails.add(primaryAdminEmail);
		try {
			const adminRows = await fetchAllCollection('site_data', {
				filter: 'key = "admin_users"'
			});
			const published = adminRows?.[0]?.published;
			const emails = Array.isArray(published)
				? published
				: Array.isArray(published?.emails)
					? published.emails
					: [];
			for (const value of emails) {
				const email = cleanEmail(value);
				if (email) adminEmails.add(email);
			}
		} catch {
			// réglage admin_users indisponible
		}
		for (const email of adminEmails) {
			const key = cleanEmail(email);
			if (!key || key.endsWith('@anonyme.invalid') || key.endsWith('@exemple.test')) continue;
			remember(key, {});
		}
		for (const [email, profile] of candidates) {
			if (existing.has(email)) continue;
			const activityRoles = [];
			if (adminEmails.has(email)) activityRoles.push('admin');
			if (orderEmails.has(email)) activityRoles.push('client');
			if (courseEmails.has(email)) activityRoles.push('eleve');
			try {
				await pbCreate(COLLECTION, {
					email,
					roles: normalizeMemberRoles(activityRoles, []),
					country: 'France',
					...profile
				});
			} catch {
				// compte créé en parallèle ou e-mail invalide
			}
		}
		return 0;
	} catch (error) {
		console.warn('[membres] synchronisation des comptes impossible :', error?.message || error);
		return 0;
	}
}

async function fetchAllCollection(collection, query = {}) {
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

export async function getMemberByEmail(email) {
	const wanted = cleanEmail(email);
	if (!wanted) return null;
	try {
		const res = await pbList(COLLECTION, {
			perPage: 1,
			filter: `email = "${wanted.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
		});
		const row = res?.items?.[0] || null;
		return row ? normalizeMemberRecord(row) : null;
	} catch (error) {
		console.warn('[membres] recherche compte impossible :', error?.message || error);
		return null;
	}
}

export async function getMemberById(id) {
	const key = String(id || '').trim();
	if (!key) return null;
	try {
		const row = await pbGetOne(COLLECTION, key);
		return normalizeMemberRecord(row);
	} catch (error) {
		if (error?.status !== 404) {
			console.warn('[membres] chargement compte impossible :', error?.message || error);
		}
		return null;
	}
}

export async function ensureMember(email, { roles = null } = {}) {
	const wanted = cleanEmail(email);
	if (!wanted) throw new Error('Adresse e-mail requise.');
	const existing = await getMemberByEmail(wanted);
	if (existing) return existing;
	const roleList = normalizeMemberRoles(roles, []);
	const created = await pbCreate(COLLECTION, {
		email: wanted,
		roles: roleList,
		country: 'France'
	});
	return normalizeMemberRecord(created);
}

function isEmail(value) {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

export async function createMemberAccount(input = {}) {
	const wanted = cleanEmail(input.email);
	if (!isEmail(wanted)) {
		const error = new Error('Adresse e-mail invalide.');
		error.status = 400;
		throw error;
	}
	const existing = await getMemberByEmail(wanted);
	if (existing) {
		const error = new Error('Un compte existe déjà avec cette adresse e-mail.');
		error.status = 409;
		throw error;
	}
	const username = normalizeUsername(input.username);
	await assertUsernameAvailable(username);
	const roles = normalizeMemberRoles(input.roles, []);
	const profile = normalizeDeliveryProfile(input);
	const avatar = cleanText(input.avatar, 500);
	const created = await pbCreate(COLLECTION, {
		email: wanted,
		username,
		avatar,
		roles,
		...profile
	});
	return normalizeMemberRecord(created);
}

export async function updateMemberAccount(id, input = {}) {
	const key = String(id || '').trim();
	if (!key) throw new Error('Compte introuvable.');
	const existing = await getMemberById(key);
	if (!existing) {
		const error = new Error('Compte introuvable.');
		error.status = 404;
		throw error;
	}
	const username = normalizeUsername(input.username ?? existing.username);
	await assertUsernameAvailable(username, key);
	const avatar = cleanText(input.avatar ?? existing.avatar, 500);
	const profile = normalizeDeliveryProfile({ ...existing, ...input });
	const row = await pbUpdate(COLLECTION, key, {
		username,
		avatar,
		...profile
	});
	return normalizeMemberRecord(row);
}

export async function saveMemberProfile(email, input = {}) {
	const wanted = cleanEmail(email);
	if (!wanted) throw new Error('Adresse e-mail requise.');
	const profile = normalizeDeliveryProfile(input);
	const existing = await getMemberByEmail(wanted);
	const payload = {
		...profile
	};
	let row;
	if (existing?.id) {
		row = await pbUpdate(COLLECTION, existing.id, payload);
	} else {
		row = await pbCreate(COLLECTION, {
			email: wanted,
			roles: ['client'],
			...payload
		});
	}
	return normalizeMemberRecord(row);
}

export async function updateMemberRoles(id, roles) {
	const key = String(id || '').trim();
	if (!key) throw new Error('Compte introuvable.');
	const normalized = normalizeMemberRoles(roles, []);
	const row = await pbUpdate(COLLECTION, key, { roles: normalized });
	return normalizeMemberRecord(row);
}

export async function deleteMemberAccountRecord(id) {
	const key = String(id || '').trim();
	if (!key) return { ok: false };
	await pbUpdate(COLLECTION, key, {
		roles: [],
		magic_token: '',
		magic_expires: ''
	});
	return { ok: true };
}

export async function issueMagicToken(email, { roles = [] } = {}) {
	const member = await ensureMember(email, { roles });
	const token = randomBytes(32).toString('base64url');
	const expires = new Date(Date.now() + MAGIC_TTL_MS).toISOString();
	const row = await pbUpdate(COLLECTION, member.id, {
		magic_token: token,
		magic_expires: expires
	});
	return { token, member: normalizeMemberRecord(row) };
}

export async function consumeMagicToken(token) {
	const raw = String(token || '').trim();
	if (!raw) return null;
	let rows = [];
	try {
		rows = await fetchAll({
			perPage: 5,
			filter: `magic_token = "${raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
		});
	} catch (error) {
		console.warn('[membres] lien magique indisponible :', error?.message || error);
		return null;
	}
	const row = rows[0];
	if (!row) return null;
	const expires = Date.parse(row.magic_expires || '');
	if (!Number.isFinite(expires) || expires < Date.now()) {
		await pbUpdate(COLLECTION, row.id, { magic_token: '', magic_expires: '' }).catch(() => {});
		return null;
	}
	const updated = await pbUpdate(COLLECTION, row.id, {
		magic_token: '',
		magic_expires: '',
		last_login_at: new Date().toISOString()
	}).catch(() => row);
	return normalizeMemberRecord(updated || row);
}

export function memberFromSession(session) {
	if (!session?.email) return null;
	const roles = normalizeMemberRoles(session.roles, ['client']);
	return {
		email: cleanEmail(session.email),
		name: cleanText(session.name || '', 160),
		roles
	};
}
