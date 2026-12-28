import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { apiError } from '$server/api.js';
import { getSiteSettings } from '$server/content.js';
import { sendMagicLinkEmail } from '$server/email.js';
import { deleteMemberAccount } from '$server/members.js';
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
import { roleHasPermission } from '$lib/role-permissions.js';
import { getRolePermissions } from '$server/role-permissions.js';

function actorRoles(locals) {
	const user = locals?.user;
	if (!user) return [];
	if (Array.isArray(user.roles) && user.roles.length) return normalizeMemberRoles(user.roles, []);
	return normalizeMemberRoles([user.role || 'client'], []);
}

async function actorCan(locals, permissionId) {
	const roles = actorRoles(locals);
	const permissions = await getRolePermissions();
	if (permissionId === 'accounts_read') {
		return (
			roleHasPermission(roles, 'accounts_read', permissions) ||
			roleHasPermission(roles, 'accounts_manage', permissions)
		);
	}
	return roleHasPermission(roles, permissionId, permissions);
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
		if (
			!isAdminMember(actorRoles(locals)) &&
			normalizeMemberRoles(body.roles, []).includes('admin')
		) {
			return json(
				{ message: 'Seul un administrateur peut attribuer le rôle Administrateur.' },
				{ status: 403 }
			);
		}
		const welcomeInput = normalizeWelcomePayload(body.welcome);
		const member = await createMemberAccount(body);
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
		if (!(await actorCan(locals, 'accounts_manage'))) {
			return json({ message: 'Accès non autorisé pour votre rôle.' }, { status: 403 });
		}
		const body = await request.json().catch(() => null);
		if (!body || !body.id) return json({ message: 'Compte introuvable.' }, { status: 400 });

		if (!isAdminMember(actorRoles(locals))) {
			const target = await getMemberById(body.id);
			const targetIsAdmin =
				Boolean(target?.roles?.includes('admin')) ||
				Boolean(target?.email && (await isAuthorizedAdminEmail(target.email).catch(() => false)));
			if (targetIsAdmin) {
				return json(
					{ message: 'Seul un administrateur peut modifier un compte administrateur.' },
					{ status: 403 }
				);
			}
			if (
				body.action !== 'magic_link' &&
				body.action !== 'profile' &&
				normalizeMemberRoles(body.roles, []).includes('admin')
			) {
				return json(
					{ message: 'Seul un administrateur peut attribuer le rôle Administrateur.' },
					{ status: 403 }
				);
			}
		}

		if (body.action === 'magic_link') {
			const member = await getMemberById(body.id);
			if (!member?.email) {
				return json({ message: 'Compte introuvable.' }, { status: 404 });
			}
			const { token } = await issueMagicToken(member.email, { roles: member.roles });
			let settings = null;
			try {
				settings = await getSiteSettings();
			} catch {
				settings = null;
			}
			const siteUrl = String(
				env.PUBLIC_SITE_URL || settings?.seo?.canonical_base || url.origin || 'https://couleursenmosaique.fr'
			).replace(/\/+$/, '');
			const staff = hasStaffRole(member.roles);
			const next = staff ? '/admin' : '/espace-client';
			const link = `${withBase('/espace-client/magic')}?token=${encodeURIComponent(token)}&next=${encodeURIComponent(next)}`;
			const mail = await sendMagicLinkEmail({
				to: member.email,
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
				message: `Lien de connexion envoyé à ${member.email}.`
			});
		}

		if (body.action === 'profile') {
			const member = await updateMemberAccount(body.id, body.profile || body);
			return json({ ok: true, member });
		}

		const roles = normalizeMemberRoles(body.roles, []);
		const member = await updateMemberRoles(body.id, roles);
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
		const actor = locals?.user || {};
		const actorEmail = String(actor.email || '').trim().toLowerCase();
		if (actorEmail && member.email === actorEmail) {
			return json(
				{ message: 'Vous ne pouvez pas supprimer votre propre compte depuis la liste des comptes.' },
				{ status: 400 }
			);
		}
		if (!isAdminMember(actorRoles(locals))) {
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
		return json({ ok: true, ...result });
	} catch (error) {
		return apiError(error);
	}
}
