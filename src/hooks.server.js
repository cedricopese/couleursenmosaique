import { redirect, json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { getSessionUser, getClientSession, isAuthorizedAdminEmail } from '$server/auth.js';
import { getMemberByEmail } from '$server/member-accounts.js';
import { hasStaffRole, normalizeMemberRoles, primaryStaffRole } from '$lib/member-roles.js';
import { permissionIdForApi, roleHasPermission } from '$lib/role-permissions.js';
import { getRolePermissions } from '$server/role-permissions.js';
import { initRealtime } from '$server/realtime.js';
import appCss from './app.css?inline';
import splideCss from '@splidejs/splide/dist/css/splide.min.css?inline';
import tabulatorCss from 'tabulator-tables/dist/css/tabulator.min.css?inline';
import paymentCss from './lib/styles/payment.css?inline';

const API_PREFIXES = ['/api/admin', '/api/edit'];
const PUBLIC_CLIENT_API = ['/api/client/login', '/api/client/logout', '/api/client/magic'];

// Toutes les feuilles de style de l'application sont embarquées dans le HTML.
// Ainsi, aucun CSS ne dépend d'une requête d'asset séparée (blocage WAF,
// limitation de débit, redéploiement, cache navigateur incohérent...).
const INLINE_CSS_TAG =
	'<style id="cem-app-css">' +
	[appCss, splideCss, tabulatorCss, paymentCss].join('\n') +
	'</style>';

const BASE_PATH = String(env.BASE_PATH || env.PUBLIC_BASE_PATH || '')
	.trim()
	.replace(/\/+$/, '');
const GATE_PATH = '/demo-access';
const GATE_PUBLIC_PREFIXES = ['/_app/', '/fonts/', '/images/'];
const GATE_PUBLIC_PATHS = new Set([
	GATE_PATH,
	GATE_PATH + '/',
	'/favicon.ico',
	'/robots.txt',
	'/api/auth/login',
	'/api/auth/mfa',
	'/api/payment/webhook'
]);

function appPathOf(pathname) {
	if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
		return pathname.slice(BASE_PATH.length) || '/';
	}
	return pathname;
}

function withBase(path) {
	const raw = String(path || '/');
	if (!BASE_PATH || raw === BASE_PATH || raw.startsWith(`${BASE_PATH}/`)) return raw;
	return `${BASE_PATH}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

function demoGateEnabled() {
	const raw = String(env.DEMO_ACCESS_GATE || '').trim().toLowerCase();
	return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

function isGatePublic(pathname) {
	if (GATE_PUBLIC_PATHS.has(pathname)) return true;
	return GATE_PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isApiRequest(pathname) {
	return pathname.startsWith('/api/') || pathname.endsWith('/__data.json');
}

function withDemoHeaders(response) {
	response.headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
	return response;
}

function gatePageResponse() {
	// Page autonome : aucun asset, cookie, script ou nom de marque du site.
	const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<title>Accès privé — Démonstration</title>
<link rel="icon" href="data:,">
<style>
*{box-sizing:border-box}html,body{margin:0;min-height:100%}
body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f7f1ea;color:#17120e;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{width:100%;max-width:400px;padding:32px;background:#fff;border:1px solid rgba(23,18,14,.12);border-radius:24px;box-shadow:0 30px 80px -40px rgba(0,0,0,.35)}
.kicker{margin:0;font-size:.68rem;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#8a7464}
h1{margin:8px 0 0;font-size:1.7rem;line-height:1.15}
.lead{margin:10px 0 24px;font-size:.92rem;line-height:1.55;color:#5f544c}
form{display:flex;flex-direction:column;gap:16px}
label{display:flex;flex-direction:column;gap:6px;font-size:.78rem;font-weight:600;color:#3e352f}
input{width:100%;padding:11px 14px;border:1px solid rgba(23,18,14,.16);border-radius:12px;background:#fff;font:inherit;font-weight:400;color:#17120e;outline:none}
input:focus{border-color:#d97706;box-shadow:0 0 0 3px rgba(217,119,6,.14)}
.error{margin:0;padding:10px 12px;border:1px solid #fecaca;border-radius:12px;background:#fef2f2;font-size:.82rem;color:#b91c1c;display:none}
.error.is-visible{display:block}
button{margin-top:4px;padding:12px 16px;border:0;border-radius:12px;background:#17120e;color:#fff;font:inherit;font-size:.88rem;font-weight:600;cursor:pointer}
button:hover:not(:disabled){background:#d97706}button:disabled{opacity:.6;cursor:wait}
</style>
</head>
<body>
<main>
<p class="kicker">Démonstration privée</p>
<h1>Accès privé</h1>
<p class="lead">Cet espace est une démonstration privée. Identifiez-vous pour accéder au site.</p>
<form id="gate-form" autocomplete="on">
<label>Adresse e-mail<input id="email" name="email" type="email" required autocomplete="username" placeholder="Votre adresse e-mail"></label>
<label>Mot de passe<input id="password" name="password" type="password" required autocomplete="current-password" placeholder="Votre mot de passe"></label>
<p id="error" class="error" role="alert"></p>
<button id="submit" type="submit">Entrer sur le site</button>
</form>
</main>
<script>
(function(){
  var BASE = ${JSON.stringify(BASE_PATH)};
  var form = document.getElementById('gate-form');
  var email = document.getElementById('email');
  var password = document.getElementById('password');
  var button = document.getElementById('submit');
  var errorEl = document.getElementById('error');
  var params = new URLSearchParams(location.search);
  var nextParam = params.get('next') || '/';
  var next = nextParam.charAt(0) === '/' && nextParam.slice(0,2) !== '//' ? nextParam : '/';
  function showError(message){ errorEl.textContent = message || 'Connexion impossible.'; errorEl.classList.add('is-visible'); }
  form.addEventListener('submit', function(event){
    event.preventDefault();
    errorEl.classList.remove('is-visible');
    button.disabled = true;
    button.textContent = 'Connexion…';
    fetch(BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: email.value, password: password.value, next: next })
    }).then(function(res){
      return res.json().catch(function(){ return null; }).then(function(data){ return { res: res, data: data }; });
    }).then(function(result){
      if (!result.res.ok) throw new Error(result.data && result.data.message ? result.data.message : 'Identifiants incorrects.');
      if (result.data && result.data.mfaRequired) throw new Error('La double authentification est requise.');
      var target = result.data && typeof result.data.next === 'string' && result.data.next.charAt(0) === '/' && result.data.next.slice(0,2) !== '//' ? result.data.next : next;
      location.assign(BASE + target);
    }).catch(function(error){
      showError(error && error.message ? error.message : 'Connexion impossible.');
      button.disabled = false;
      button.textContent = 'Entrer sur le site';
    });
  });
})();
</script>
</body>
</html>`;
	return new Response(html, {
		status: 200,
		headers: {
			'content-type': 'text/html; charset=utf-8',
			'cache-control': 'private, no-store',
			'x-robots-tag': 'noindex, nofollow, noarchive',
			'x-content-type-options': 'nosniff',
			'x-frame-options': 'DENY',
			'referrer-policy': 'no-referrer'
		}
	});
}

export async function handle({ event, resolve }) {
	const { search } = event.url;
	const pathname = appPathOf(event.url.pathname);
	let adminSession = getSessionUser(event.cookies);
	if (
		adminSession?.email &&
		!(await isAuthorizedAdminEmail(adminSession.email).catch(() => false))
	) {
		adminSession = null;
	}
	let client = getClientSession(event.cookies);
	// Les sessions membres sont revérifiées à chaque requête afin qu'un
	// changement de rôle ou une suppression de compte soit immédiat.
	if (client) {
		const member = await getMemberByEmail(client.email).catch(() => null);
		if (!member?.email) {
			client = null;
		} else {
			const roles = normalizeMemberRoles(member.roles, ['client']);
			client = {
				...client,
				email: member.email,
				name: [member.first_name, member.last_name].filter(Boolean).join(' ') || client.name,
				roles
			};
		}
	}
	// Les membres de l'équipe (rôles admin, éditorial, boutique, support) peuvent
	// accéder à l'administration avec leur session membre (lien magique).
	const staffMember = Boolean(client && hasStaffRole(client.roles));
	const staffRole = staffMember ? primaryStaffRole(client.roles) : '';
	const user =
		adminSession ||
		(staffMember
			? {
					id: `member:${client.email}`,
					email: client.email,
					name: client.name || 'Équipe',
					role: staffRole === 'admin' ? 'admin' : staffRole,
					roles: client.roles
				}
			: null);
	event.locals.user = user;
	event.locals.adminSession = adminSession;
	event.locals.client = client;

	const gateEnabled = demoGateEnabled();
	if (gateEnabled) {
		if (pathname === GATE_PATH || pathname === GATE_PATH + '/') {
			if (user) {
				return new Response(null, {
					status: 303,
					headers: {
						location: withBase('/'),
						'cache-control': 'private, no-store',
						'x-robots-tag': 'noindex, nofollow, noarchive'
					}
				});
			}
			if (event.request.method === 'GET' || event.request.method === 'HEAD') {
				return gatePageResponse();
			}
		} else if (!user && !isGatePublic(pathname)) {
			if (isApiRequest(pathname)) {
				return json(
					{ message: 'Authentification requise.' },
					{
						status: 401,
						headers: {
							'cache-control': 'private, no-store',
							'x-robots-tag': 'noindex, nofollow, noarchive'
						}
					}
				);
			}
			const target = pathname + search;
			const next =
				target && target !== '/' && !target.startsWith('//')
					? `?next=${encodeURIComponent(target)}`
					: '';
			return new Response(null, {
				status: 303,
				headers: {
					location: withBase(`${GATE_PATH}${next}`),
					'cache-control': 'private, no-store',
					'x-robots-tag': 'noindex, nofollow, noarchive'
				}
			});
		}
	}

	// Démarre (une seule fois par processus) la souscription PocketBase Realtime
	// qui alimente le flux SSE temps réel des visiteurs.
	initRealtime();

	if (API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
		if (!user) {
			return json({ message: 'Authentification requise.' }, { status: 401 });
		}
		const roles = Array.isArray(user.roles) && user.roles.length
			? normalizeMemberRoles(user.roles, [])
			: normalizeMemberRoles([user.role || 'client'], []);
		if (!roles.includes('admin')) {
			const permissionId = permissionIdForApi(pathname, event.request.method);
			let allowed = false;
			if (permissionId && permissionId !== 'admin_only') {
				const rolePermissions = await getRolePermissions();
				const method = String(event.request.method || 'GET').toUpperCase();
				const cleanPath = pathname.replace(/\/+$/, '') || '/';
				if (permissionId === 'accounts_read') {
					allowed =
						roleHasPermission(roles, 'accounts_read', rolePermissions) ||
						roleHasPermission(roles, 'accounts_manage', rolePermissions) ||
						roleHasPermission(roles, 'roles_transmit', rolePermissions);
				} else if (
					permissionId === 'accounts_manage' &&
					cleanPath === '/api/admin/members' &&
					method === 'PATCH'
				) {
					// Le PATCH des rôles peut être porté par la permission de transmission ;
					// l'endpoint vérifie ensuite précisément l'action et les rôles autorisés.
					allowed =
						roleHasPermission(roles, 'accounts_manage', rolePermissions) ||
						roleHasPermission(roles, 'roles_transmit', rolePermissions);
				} else {
					allowed = roleHasPermission(roles, permissionId, rolePermissions);
				}
			}
			if (!allowed) {
				return json(
					{ message: 'Accès non autorisé pour votre rôle.' },
					{ status: 403 }
				);
			}
		}
	}

	if (
		pathname.startsWith('/api/client/') &&
		!PUBLIC_CLIENT_API.includes(pathname) &&
		!client
	) {
		return json({ message: 'Authentification requise.' }, { status: 401 });
	}

	if (pathname.startsWith('/admin') && !user) {
		throw redirect(
			303,
			withBase(`/auth/login?next=${encodeURIComponent(pathname + search)}`)
		);
	}

	if (pathname === '/auth/login' && user) {
		throw redirect(303, withBase('/admin'));
	}

	if (pathname === '/espace-client' || pathname === '/espace-client/') {
		if (!client) {
			throw redirect(
				303,
				withBase(`/espace-client/connexion?next=${encodeURIComponent(pathname + search)}`)
			);
		}
	}

	if (pathname === '/espace-client/connexion' && client) {
		throw redirect(303, withBase('/espace-client'));
	}

	const response = await resolve(event, {
		// On évite de déclencher une rafale de dizaines de modulepreload
		// simultanés (les navigateurs chargent déjà les modules à la demande via
		// le graphe d'imports). Les polices et petites feuilles de style gardent
		// leur préchargement.
		preload: ({ type }) => type === 'css' || type === 'font',
		transformPageChunk: ({ html }) =>
			html.includes('<!--cem-inline-css-->')
				? html.replace('<!--cem-inline-css-->', () => INLINE_CSS_TAG)
				: html
	});
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	response.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
	response.headers.set('cross-origin-opener-policy', 'same-origin');
	const contentType = response.headers.get('content-type') || '';
	if (contentType.includes('text/html') || pathname.endsWith('/__data.json')) {
		// Le HTML doit toujours être revalidé : un HTML en cache ne doit jamais
		// référencer des assets hashés d'un déploiement précédent.
		response.headers.set('cache-control', 'private, no-cache');
	}
	if (gateEnabled) {
		withDemoHeaders(response);
		if (pathname === GATE_PATH || pathname === GATE_PATH + '/') {
			response.headers.set('cache-control', 'private, no-store');
		}
	}
	return response;
}

export function handleError({ error, event, status, message }) {
	if (status !== 404) {
		console.error('[sveltekit]', event.url.pathname, status, error?.stack || error || message);
	}
	return {
		message: status === 404 ? 'Page introuvable' : 'Une erreur est survenue.'
	};
}
