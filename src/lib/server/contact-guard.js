import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { pbCreate, pbList, pbUpdate } from './pb.js';

const FORM_TOKEN_MIN_AGE_MS = 2500;
const FORM_TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function tokenSecret() {
	return `${env.SESSION_SECRET || 'dev-only-secret-change-me-please-32chars-min'}:contact-form`;
}

function signToken(payload) {
	return createHmac('sha256', tokenSecret()).update(payload).digest('base64url');
}

function safeHexEqual(a, b) {
	const ba = Buffer.from(String(a || ''));
	const bb = Buffer.from(String(b || ''));
	if (!ba.length || ba.length !== bb.length) return false;
	return timingSafeEqual(ba, bb);
}

export function createContactFormToken() {
	const payload = Buffer.from(
		JSON.stringify({ typ: 'contact-form', iat: Date.now() }),
		'utf8'
	).toString('base64url');
	return `${payload}.${signToken(payload)}`;
}

export function verifyContactFormToken(token, options = {}) {
	const minAgeMs = options.minAgeMs ?? FORM_TOKEN_MIN_AGE_MS;
	const maxAgeMs = options.maxAgeMs ?? FORM_TOKEN_MAX_AGE_MS;
	const parts = String(token || '').split('.');
	if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false, reason: 'missing' };
	const [payload, signature] = parts;
	if (!safeHexEqual(signToken(payload), signature)) return { ok: false, reason: 'signature' };
	try {
		const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
		if (data?.typ !== 'contact-form') return { ok: false, reason: 'type' };
		const age = Date.now() - Number(data.iat || 0);
		if (!Number.isFinite(age) || age < minAgeMs) return { ok: false, reason: 'too_fast' };
		if (age > maxAgeMs) return { ok: false, reason: 'expired' };
		return { ok: true };
	} catch {
		return { ok: false, reason: 'invalid' };
	}
}

function escapeFilter(value) {
	return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Incrémente un compteur persistant dans PocketBase (collection contact_limits).
 * Retourne { allowed, retryAfter }.
 */
export async function consumePersistentLimit(key, max, windowMs) {
	const now = Date.now();
	const filter = `key = "${escapeFilter(key)}"`;
	for (let attempt = 0; attempt < 3; attempt += 1) {
		const res = await pbList('contact_limits', { perPage: 1, filter });
		const row = res.items?.[0];
		if (!row) {
			try {
				await pbCreate('contact_limits', {
					key,
					count: 1,
					expires_at: now + windowMs
				});
				return { allowed: true };
			} catch (error) {
				if (attempt === 2) throw error;
				continue;
			}
		}
		const expiresAt = Number(row.expires_at || 0);
		if (expiresAt <= now) {
			await pbUpdate('contact_limits', row.id, { count: 1, expires_at: now + windowMs });
			return { allowed: true };
		}
		const count = Number(row.count || 0);
		if (count >= max) {
			return {
				allowed: false,
				retryAfter: Math.max(1, Math.ceil((expiresAt - now) / 1000))
			};
		}
		await pbUpdate('contact_limits', row.id, { count: count + 1 });
		return { allowed: true };
	}
	return { allowed: true };
}

export async function checkContactRateLimits({ ip, email }) {
	const ipKey = String(ip || 'unknown').slice(0, 120);
	const limits = [
		{ key: `contact:ip:10m:${ipKey}`, max: 5, windowMs: 10 * 60 * 1000 },
		{ key: `contact:ip:hour:${ipKey}`, max: 15, windowMs: 60 * 60 * 1000 },
		{ key: 'contact:global:hour:all', max: 120, windowMs: 60 * 60 * 1000 }
	];
	const cleanEmail = String(email || '').trim().toLowerCase();
	if (cleanEmail) {
		limits.push({ key: `contact:email:hour:${cleanEmail}`, max: 5, windowMs: 60 * 60 * 1000 });
	}
	for (const limit of limits) {
		const result = await consumePersistentLimit(limit.key, limit.max, limit.windowMs);
		if (!result.allowed) return result;
	}
	return { allowed: true };
}

export async function checkContactDuplicate({ email, subject, message }) {
	const normalized = [
		String(email || '').trim().toLowerCase(),
		String(subject || '').trim().toLowerCase(),
		String(message || '').trim().replace(/\s+/g, ' ').toLowerCase()
	].join('|');
	if (!normalized.replace(/\|/g, '')) return { allowed: true };
	const hash = createHash('sha256').update(normalized).digest('hex').slice(0, 32);
	const result = await consumePersistentLimit(`contact:dup:${hash}`, 1, 10 * 60 * 1000);
	return { allowed: result.allowed, duplicate: !result.allowed };
}

export async function verifyTurnstile(token, ip) {
	const secret = String(env.TURNSTILE_SECRET_KEY || '').trim();
	if (!secret) return { ok: true, skipped: true };
	const response = String(token || '').trim();
	if (!response) return { ok: false, error: 'missing' };
	try {
		const form = new URLSearchParams({ secret, response });
		if (ip) form.set('remoteip', String(ip));
		const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: form,
			signal: AbortSignal.timeout(8000)
		});
		const data = await res.json().catch(() => null);
		if (!data?.success) {
			return {
				ok: false,
				error: Array.isArray(data?.['error-codes']) ? data['error-codes'].join(',') : 'failed'
			};
		}
		return { ok: true };
	} catch (error) {
		return { ok: false, error: error?.message || 'verification_failed' };
	}
}
