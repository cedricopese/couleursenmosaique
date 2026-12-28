import { pbCreate, pbList } from './pb.js';

const COLLECTION = 'role_audit_log';

function cleanText(value, max = 240) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function cleanEmail(value) {
	return cleanText(value, 240).toLowerCase();
}

function normaliseRoles(value) {
	const list = Array.isArray(value) ? value : [];
	return [
		...new Set(
			list
				.map((role) => cleanText(role, 40).toLowerCase())
				.filter(Boolean)
		)
	];
}

function normaliseEntry(row = {}) {
	return {
		id: String(row.id || ''),
		created: row.created || '',
		event: row.event || 'roles_updated',
		actor_email: row.actor_email || '',
		actor_roles: normaliseRoles(row.actor_roles),
		target_id: row.target_id || '',
		target_email: row.target_email || '',
		roles_before: normaliseRoles(row.roles_before),
		roles_after: normaliseRoles(row.roles_after),
		granted_roles: normaliseRoles(row.granted_roles),
		removed_roles: normaliseRoles(row.removed_roles),
		source: row.source || ''
	};
}

export async function logRoleAudit({
	event = 'roles_updated',
	actorEmail = '',
	actorRoles = [],
	targetId = '',
	targetEmail = '',
	rolesBefore = [],
	rolesAfter = [],
	grantedRoles = [],
	removedRoles = [],
	source = ''
} = {}) {
	try {
		const payload = {
			event: cleanText(event, 80) || 'roles_updated',
			actor_email: cleanEmail(actorEmail),
			actor_roles: normaliseRoles(actorRoles),
			target_id: cleanText(targetId, 120),
			target_email: cleanEmail(targetEmail),
			roles_before: normaliseRoles(rolesBefore),
			roles_after: normaliseRoles(rolesAfter),
			granted_roles: normaliseRoles(grantedRoles),
			removed_roles: normaliseRoles(removedRoles),
			source: cleanText(source, 80)
		};
		const created = await pbCreate(COLLECTION, payload);
		return normaliseEntry(created);
	} catch (error) {
		console.warn('[audit rôles] écriture impossible :', error?.message || error);
		return null;
	}
}

export async function listRoleAudit({ limit = 80 } = {}) {
	const perPage = Math.min(200, Math.max(1, Math.floor(Number(limit) || 80)));
	try {
		const res = await pbList(COLLECTION, { perPage, sort: '-created' });
		return (res?.items || []).map(normaliseEntry);
	} catch (error) {
		console.warn('[audit rôles] lecture impossible :', error?.message || error);
		return [];
	}
}
