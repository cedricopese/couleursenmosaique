import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';

const COOKIE = 'cem_session';
const SECRET = env.SESSION_SECRET || 'dev-only-secret-change-me-please-32chars-min';
const SESSION_TTL = 1000 * 60 * 60 * 12;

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

function decodeToken(token) {
	if (!token || !token.includes('.')) return null;
	const [payload, signature] = token.split('.');
	if (!safeEqual(sign(payload), signature)) return null;
	try {
		const data = JSON.parse(fromB64url(payload));
		if (data.exp < Date.now()) return null;
		if (data.typ !== 'session') return null;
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
	const data = decodeToken(cookies.get(COOKIE));
	if (!data) return null;
	return {
		id: data.uid,
		email: data.email,
		name: data.name || 'Administrateur',
		role: data.role || 'admin'
	};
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
	try {
		return getClientAddress();
	} catch {
		return request.headers.get('x-forwarded-for') || 'unknown';
	}
}
