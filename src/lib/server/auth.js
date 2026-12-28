import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { authenticateSuperuser, pbList } from './pb.js';

const COOKIE = 'cem_session';
const CLIENT_COOKIE = 'cem_client_session';
const SECRET = env.SESSION_SECRET || 'dev-only-secret-change-me-please-32chars-min';
const SESSION_TTL = 1000 * 60 * 60 * 12;
const CLIENT_SESSION_TTL = 1000 * 60 * 60 * 24 * 30;

function b64url(input) {
	return Buffer.from(input).toString('base64url');
}

function fromB64url(input) {
	return Buffer.from(input, 'base64url').toString('utf8');
}

function sign(payload) {
	return createHmac('sha256', SECRET).update(payload).digest('base64url');
}

function safeEqual(a, b) {
	const ba = Buffer.from(String(a));
	const bb = Buffer.from(String(b));
	if (ba.length !== bb.length) return false;
	return timingSafeEqual(ba, bb);
}

function encodeToken(data) {
	const payload = b64url(JSON.stringify(data));
	return `${payload}.${sign(payload)}`;
}

function decodeToken(token, expectedType = 'session') {
	if (!token || !token.includes('.')) return null;
	const [payload, signature] = token.split('.');
	if (!safeEqual(sign(payload), signature)) return null;
	try {
		const data = JSON.parse(fromB64url(payload));
		if (data.exp < Date.now()) return null;
		if (data.typ !== expectedType) return null;
		return data;
	} catch {
		return null;
	}
}

export function setSession(cookies, user, options = {}) {
	const token = encodeToken({
		typ: 'session',
		uid: user.id,
		email: user.email,
		name: user.name,
		role: 'admin',
		exp: Date.now() + SESSION_TTL,
		iat: Date.now()
	});
	cookies.set(COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'strict',
		secure: options.secure ?? env.NODE_ENV === 'production',
		maxAge: SESSION_TTL / 1000
	});
}

export function clearAuth(cookies) {
	cookies.delete(COOKIE, { path: '/' });
}

export function getSessionUser(cookies) {
	const data = decodeToken(cookies.get(COOKIE), 'session');
	if (!data) return null;
	return {
		id: data.uid,
		email: data.email,
		name: data.name || 'Administrateur',
		role: data.role || 'admin'
	};
}

/* Sessions de l'espace client / élèves (authentification par e-mail + référence). */
export function setClientSession(cookies, { email, roles = ['client'], name = '' }, options = {}) {
	const list = Array.isArray(roles) ? roles : ['client'];
	const token = encodeToken({
		typ: 'client',
		email: String(email || '').trim().toLowerCase(),
		name: String(name || '').trim().slice(0, 160),
		roles: list.length ? list : ['client'],
		role: 'client',
		exp: Date.now() + CLIENT_SESSION_TTL,
		iat: Date.now()
	});
	cookies.set(CLIENT_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: options.secure ?? env.NODE_ENV === 'production',
		maxAge: CLIENT_SESSION_TTL / 1000
	});
}

export function clearClientSession(cookies) {
	cookies.delete(CLIENT_COOKIE, { path: '/' });
}

export function getClientSession(cookies) {
	const data = decodeToken(cookies.get(CLIENT_COOKIE), 'client');
	if (!data || !data.email) return null;
	return {
		email: String(data.email).trim().toLowerCase(),
		name: String(data.name || '').trim(),
		roles: Array.isArray(data.roles) && data.roles.length ? data.roles : ['client'],
		role: 'client'
	};
}

export function clientCookieName() {
	return CLIENT_COOKIE;
}

export function verifyAdminCredentials(identity, password) {
	const expectedEmail = String(env.PB_ADMIN_EMAIL || '').trim().toLowerCase();
	const expectedPassword = String(env.PB_ADMIN_PASSWORD || '');
	if (!expectedEmail || !expectedPassword) return false;
	const givenEmail = String(identity || '').trim().toLowerCase();
	const givenPassword = String(password || '');
	if (givenEmail !== expectedEmail) return false;
	// Constant-time comparison on the password.
	const a = Buffer.from(givenPassword);
	const b = Buffer.from(expectedPassword);
	if (a.length !== b.length) return false;
	return timingSafeEqual(a, b);
}

function primaryAdminEmail() {
	return String(env.PB_ADMIN_EMAIL || '').trim().toLowerCase();
}

const ADMIN_USERS_CACHE_TTL = 5000;
let adminUsersCache = { emails: [], at: 0 };

export function invalidateAdminUsersCache() {
	adminUsersCache = { emails: [], at: 0 };
}

async function authorizedAdminEmails() {
	if (Date.now() - adminUsersCache.at < ADMIN_USERS_CACHE_TTL) return adminUsersCache.emails;
	try {
		const rows = await pbList('site_data', {
			perPage: 1,
			filter: 'key = "admin_users"'
		});
		const raw = rows.items?.[0]?.published;
		const list = Array.isArray(raw) ? raw : Array.isArray(raw?.emails) ? raw.emails : [];
		const emails = [
			...new Set(
				list.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean)
			)
		];
		adminUsersCache = { emails, at: Date.now() };
		return emails;
	} catch (error) {
		console.warn('[auth] liste des administrateurs indisponible :', error?.message || error);
		adminUsersCache = { emails: [], at: Date.now() };
		return [];
	}
}

/**
 * Comptes administrateurs autorisés en plus du compte principal défini par
 * PB_ADMIN_EMAIL : liste d'e-mails stockée dans site_data.admin_users.
 */
export async function isAuthorizedAdminEmail(identity) {
	const email = String(identity || '').trim().toLowerCase();
	if (!email) return false;
	if (primaryAdminEmail() && email === primaryAdminEmail()) return true;
	const list = await authorizedAdminEmails();
	return list.includes(email);
}

/**
 * Vérifie un compte administrateur : soit le compte principal des variables
 * d'environnement, soit un superutilisateur PocketBase explicitement autorisé
 * dans site_data.admin_users.
 */
export async function verifyAdminAccount(identity, password) {
	const email = String(identity || '').trim().toLowerCase();
	const pass = String(password || '');
	if (!email || !pass) return null;
	if (verifyAdminCredentials(email, pass)) {
		return {
			id: 'admin',
			email: primaryAdminEmail() || email,
			name: 'Administrateur',
			role: 'admin'
		};
	}
	const record = await authenticateSuperuser(email, pass);
	if (!record) return null;
	if (!(await isAuthorizedAdminEmail(record.email))) return null;
	return {
		id: record.id,
		email: record.email,
		name: record.name || 'Administrateur',
		role: 'admin'
	};
}

/* Défi MFA à durée limitée entre la validation du mot de passe et celle du code. */
const MFA_CHALLENGE_TTL = 1000 * 60 * 5;
const usedMfaChallenges = new Map();

function safeNextPath(value) {
	let next = String(value || '/admin');
	if (!next.startsWith('/') || next.startsWith('//')) next = '/admin';
	return next;
}

export function createMfaChallenge(user, next = '/admin', purpose = 'login') {
	const jti = randomBytes(16).toString('base64url');
	return encodeToken({
		typ: 'mfa',
		uid: user?.id || 'admin',
		email: String(user?.email || '').trim().toLowerCase(),
		name: user?.name || 'Administrateur',
		next: safeNextPath(next),
		purpose: purpose === 'setup' ? 'setup' : 'login',
		jti,
		exp: Date.now() + MFA_CHALLENGE_TTL,
		iat: Date.now()
	});
}

export function verifyMfaChallenge(token) {
	const data = decodeToken(token, 'mfa');
	if (!data || !data.jti) return null;
	const now = Date.now();
	for (const [key, expires] of usedMfaChallenges.entries()) {
		if (expires <= now) usedMfaChallenges.delete(key);
	}
	if (usedMfaChallenges.has(data.jti)) return null;
	return {
		uid: data.uid || 'admin',
		email: String(data.email || '').trim().toLowerCase(),
		name: data.name || 'Administrateur',
		next: safeNextPath(data.next),
		purpose: data.purpose === 'setup' ? 'setup' : 'login',
		jti: data.jti
	};
}

export function markMfaChallengeUsed(jti) {
	if (!jti) return;
	usedMfaChallenges.set(jti, Date.now() + MFA_CHALLENGE_TTL + 1000);
}

/* Simple in-memory rate limiter (per process). */
const buckets = new Map();

export function rateLimit(key, max, windowMs) {
	const now = Date.now();
	const bucket = buckets.get(key);
	if (!bucket || bucket.reset < now) {
		buckets.set(key, { count: 0, reset: now + windowMs });
		return { allowed: true, retryAfter: 0 };
	}
	if (bucket.count >= max) {
		return { allowed: false, retryAfter: Math.ceil((bucket.reset - now) / 1000) };
	}
	return { allowed: true, retryAfter: 0 };
}

export function hitRateLimit(key) {
	const bucket = buckets.get(key);
	if (bucket) bucket.count += 1;
}

export function resetRateLimit(key) {
	buckets.delete(key);
}

export function clientIp(request, getClientAddress) {
	let address = '';
	try {
		address = String(getClientAddress() || '').trim();
	} catch {
		address = '';
	}
	// Derrière le proxy Passenger/Apache, l'adresse directe peut être locale :
	// on retombe alors sur la dernière IP de X-Forwarded-For (ajoutée par le proxy).
	const isLocal =
		!address ||
		address === '::1' ||
		address === '127.0.0.1' ||
		address.startsWith('127.') ||
		address.startsWith('::ffff:127.');
	if (!isLocal) return address;
	const forwarded = String(request.headers.get('x-forwarded-for') || '')
		.split(',')
		.map((part) => part.trim())
		.filter(Boolean);
	if (forwarded.length) return forwarded[forwarded.length - 1];
	return address || 'unknown';
}
