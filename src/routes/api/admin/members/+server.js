import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { apiError } from '$server/api.js';
import { getSiteSettings } from '$server/content.js';
import { sendMagicLinkEmail } from '$server/email.js';
import { deleteMemberAccount } from '$server/members.js';
import { logRoleAudit } from '$server/role-audit.js';
import {
	createMemberAccount,
	getMemberById,
	issueMagicToken,
	listMemberAccounts,
	updateMemberAccount,
	updateMemberRoles
} from '$server/member-accounts.js';
import {
	normalizeWelcomePayload,
	scheduleWelcomeEmail,
	sendWelcomeEmailForMember
} from '$server/member-welcome.js';
import { withBase } from '$lib/base.js';
import { isAuthorizedAdminEmail } from '$server/auth.js';
import { hasStaffRole, isAdminMember, normalizeMemberRoles } from '$lib/member-roles.js';
import { roleHasPermission, transmissibleRolesFor } from '$lib/role-permissions.js';
import { getRolePermissions } from '$server/role-permissions.js';

function actorRoles(locals) {
	const user = locals?.user;
	if (!user) return [];
	if (Array.isArray(user.roles) && user.roles.length) return normalizeMemberRoles(user.roles, []);
	return normalizeMemberRoles([user.role || 'client'], []);
}

function actorEmail(locals) {
	return String(locals?.user?.email || '').trim().toLowerCase();
}

async function actorCan(locals, permissionId) {
	const roles = actorRoles(locals);
	const permissions = await getRolePermissions();
	if (permissionId === 'accounts_read') {
		return (
			roleHasPermission(roles, 'accounts_read', permissions) ||
			roleHasPermission(roles, 'accounts_manage', permissions) ||
			roleHasPermission(roles, 'roles_transmit', permissions)
		);
	}
	return roleHasPermission(roles, permissionId, permissions);
}

function roleChanges(before, after) {
	const previous = new Set(before);
	const next = new Set(after);
	const all = new Set([...before, ...after]);
	return {
		changed: [...all].filter((role) => previous.has(role) !== next.has(role)),
		granted: after.filter((role) => !previous.has(role)),
		removed: before.filter((role) => !next.has(role))
	};
}

export async function GET({ locals }) {
	try {
		if (!(await actorCan(locals, 'accounts_read'))) {
			return json({ message: 'Accès non autorisé pour votre rôle.' }, { status: 403 });
		}
		const members = await listMemberAccounts();
		return json({ ok: true, members });
	} catch (error) {
		return apiError(error);
	}
}

export async function POST({ request, locals }) {
	try {
		if (!(await actorCan(locals, 'accounts_manage'))) {
			return json({ message: 'Accès non autorisé pour votre rôle.' }, { status: 403 });
		}
		const body = await request.json().catch(() => null);
		if (!body || typeof body !== 'object') {
			return json({ message: 'Requête invalide.' }, { status: 400 });
		}
		const roles = actorRoles(locals);
		const actorIsAdmin = isAdminMember(roles);
		const requestedRoles = normalizeMemberRoles(body.roles, []);
		if (!actorIsAdmin && requestedRoles.length) {
			const canTransmit = await actorCan(locals, 'roles_transmit');
			const heldRoles = transmissibleRolesFor(roles);
			if (!canTransmit || requestedRoles.some((role) => !heldRoles.includes(role))) {
				return json(
					{
						message:
							'Vous pouvez uniquement attribuer les rôles staff que vous possédez et que vous êtes autorisé à transmettre.'
					},
					{ status: 403 }
				);
			}
		}
		const welcomeInput = normalizeWelcomePayload(body.welcome);
		const member = await createMemberAccount({ ...body, roles: requestedRoles });
		if (member.roles?.length) {
			await logRoleAudit({
				event: 'account_created',
				actorEmail: actorEmail(locals),
				actorRoles: roles,
				targetId: member.id,
				targetEmail: member.email,
				rolesBefore: [],
				rolesAfter: member.roles,
				grantedRoles: member.roles,
				removedRoles: [],
				source: actorIsAdmin ? 'admin' : 'roles_transmit'
			});
		}
		let welcome = null;
		if (welcomeInput) {
			try {
				if (welcomeInput.scheduled) {
					const scheduled = await scheduleWelcomeEmail({
						member,
						subject: welcomeInput.subject,
						body: welcomeInput.message,
						sendAt: welcomeInput.sendAt,
						createdBy: locals?.user?.email || ''
					});
					welcome = {
						scheduled: true,
						scheduleId: scheduled?.scheduled?.id || '',
						sendAt: scheduled?.scheduled?.send_at || welcomeInput.sendAt,
						sent: false
					};
				} else {
					const mail = await sendWelcomeEmailForMember(member, {
						subject: welcomeInput.subject,
						message: welcomeInput.message
					});
					welcome = {
						scheduled: false,
						sent: Boolean(mail?.sent),
						error: mail?.sent
							? ''
							: mail?.error || (mail?.skipped ? 'SMTP non configuré.' : 'Envoi impossible.')
					};
				}
			} catch (error) {
				welcome = {
					scheduled: welcomeInput.scheduled,
					sent: false,
					error: error?.message || 'Envoi impossible.'
				};
			}
		}
		return json({ ok: true, member, welcome }, { status: 201 });
	} catch (error) {
		return apiError(error);
	}
}

export async function PATCH({ request, locals, url }) {
	try {
		const body = await request.json().catch(() => null);
		if (!body || !body.id) return json({ message: 'Compte introuvable.' }, { status: 400 });
		const roles = actorRoles(locals);
		const actorIsAdmin = isAdminMember(roles);
		const isMagicLink = body.action === 'magic_link';
		const isProfile = body.action === 'profile';
		const isRoleUpdate = !isMagicLink && !isProfile;

		if (isRoleUpdate) {
			if (!(await actorCan(locals, 'roles_transmit'))) {
				return json(
					{
						message:
							'Accès non autorisé pour votre rôle. La modification des rôles nécessite la permission « Élévation / transmission des rôles ».'
					},
					{ status: 403 }
				);
			}
		} else if (!(await actorCan(locals, 'accounts_manage'))) {
			return json({ message: 'Accès non autorisé pour votre rôle.' }, { status: 403 });
		}

		const target = await getMemberById(body.id);
		if (!target?.email) return json({ message: 'Compte introuvable.' }, { status: 404 });

		if (!actorIsAdmin) {
			const targetIsAdmin =
				Boolean(target.roles?.includes('admin')) ||
				Boolean(await isAuthorizedAdminEmail(target.email).catch(() => false));
			if (targetIsAdmin) {
				return json(
					{ message: 'Seul un administrateur peut modifier un compte administrateur.' },
					{ status: 403 }
				);
			}
			if (isRoleUpdate && target.email === actorEmail(locals)) {
				return json(
					{ message: 'Vous ne pouvez pas modifier vos propres rôles.' },
					{ status: 403 }
				);
			}
		}

		if (isMagicLink) {
			const { token } = await issueMagicToken(target.email, { roles: target.roles });
			let settings = null;
			try {
				settings = await getSiteSettings();
			} catch {
				settings = null;
			}
			const siteUrl = String(
				env.PUBLIC_SITE_URL || settings?.seo?.canonical_base || url.origin || 'https://couleursenmosaique.fr'
			).replace(/\/+$/, '');
			const staff = hasStaffRole(target.roles);
			const next = staff ? '/admin' : '/espace-client';
			const link = `${withBase('/espace-client/magic')}?token=${encodeURIComponent(token)}&next=${encodeURIComponent(next)}`;
			const mail = await sendMagicLinkEmail({
				to: target.email,
				url: `${siteUrl}${link}`,
				expiresMinutes: 30,
				nextLabel: staff ? "accéder à l'administration" : 'accéder à mon espace'
			});
			if (!mail?.sent) {
				console.error(
					'[admin] lien magique non envoyé :',
					mail?.error || mail?.skipped || 'SMTP indisponible'
				);
				return json(
					{
						message:
							"L'e-mail de connexion n'a pas pu être envoyé pour le moment. Vérifiez la configuration SMTP."
					},
					{ status: 503 }
				);
			}
			return json({
				ok: true,
				mailSent: true,
				message: `Lien de connexion envoyé à ${target.email}.`
			});
		}

		if (isProfile) {
			const member = await updateMemberAccount(body.id, body.profile || body);
			return json({ ok: true, member });
		}

		const before = normalizeMemberRoles(target.roles, []);
		const requested = normalizeMemberRoles(body.roles, []);
		const diff = roleChanges(before, requested);
		if (!actorIsAdmin) {
			const heldRoles = transmissibleRolesFor(roles);
			if (diff.changed.some((role) => !heldRoles.includes(role))) {
				return json(
					{
						message:
							'Vous pouvez uniquement attribuer ou retirer les rôles staff que vous possédez.'
					},
					{ status: 403 }
				);
			}
		}
		if (!diff.changed.length) {
			return json({ ok: true, member: target });
		}
		const member = await updateMemberRoles(body.id, requested);
		await logRoleAudit({
			event: 'roles_updated',
			actorEmail: actorEmail(locals),
			actorRoles: roles,
			targetId: member.id,
			targetEmail: member.email,
			rolesBefore: before,
			rolesAfter: member.roles,
			grantedRoles: diff.granted,
			removedRoles: diff.removed,
			source: actorIsAdmin ? 'admin' : 'roles_transmit'
		});
		return json({ ok: true, member });
	} catch (error) {
		return apiError(error);
	}
}

export async function DELETE({ request, locals }) {
	try {
		if (!(await actorCan(locals, 'accounts_manage'))) {
			return json({ message: 'Accès non autorisé pour votre rôle.' }, { status: 403 });
		}
		const body = await request.json().catch(() => null);
		if (!body || !body.id) return json({ message: 'Compte introuvable.' }, { status: 400 });
		const member = await getMemberById(body.id);
		if (!member?.email) return json({ message: 'Compte introuvable.' }, { status: 404 });
		const roles = actorRoles(locals);
		const actorIsAdmin = isAdminMember(roles);
		const currentEmail = actorEmail(locals);
		if (currentEmail && member.email === currentEmail) {
			return json(
				{ message: 'Vous ne pouvez pas supprimer votre propre compte depuis la liste des comptes.' },
				{ status: 400 }
			);
		}
		if (!actorIsAdmin) {
			const targetIsAdmin =
				Boolean(member.roles?.includes('admin')) ||
				Boolean(await isAuthorizedAdminEmail(member.email).catch(() => false));
			if (targetIsAdmin) {
				return json(
					{ message: 'Seul un administrateur peut supprimer un compte administrateur.' },
					{ status: 403 }
				);
			}
		}
		const result = await deleteMemberAccount(member.email);
		await logRoleAudit({
			event: 'account_deleted',
			actorEmail: currentEmail,
			actorRoles: roles,
			targetId: member.id,
			targetEmail: member.email,
			rolesBefore: normalizeMemberRoles(member.roles, []),
			rolesAfter: [],
			grantedRoles: [],
			removedRoles: normalizeMemberRoles(member.roles, []),
			source: actorIsAdmin ? 'admin' : 'accounts_manage'
		});
		return json({ ok: true, ...result });
	} catch (error) {
		return apiError(error);
	}
}
