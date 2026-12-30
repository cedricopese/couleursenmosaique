import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { pbCreate, pbList, pbUpdate } from './pb.js';
import { invalidateContentCache } from './content.js';

const MFA_KEY = 'admin_mfa';
const MFA_DISABLED_EMAILS = new Set(['admin@couleursenmosaique.fr']);
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOTP_PERIOD = 30;
const TOTP_DIGITS = 6;
const RECOVERY_CODE_COUNT = 8;

function cleanText(value, max = 200) {
	return String(value ?? '')
		.trim()
		.slice(0, max);
}

function safeEqual(a, b) {
	const ba = Buffer.from(String(a ?? ''));
	const bb = Buffer.from(String(b ?? ''));
	if (ba.length !== bb.length) return false;
	return timingSafeEqual(ba, bb);
}

function base32Encode(buffer) {
	let bits = 0;
	let value = 0;
	let output = '';
	for (const byte of buffer) {
		value = (value << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
	return output.replace(/=+$/g, '');
}

function base32Decode(input) {
	const clean = String(input || '')
		.toUpperCase()
		.replace(/[^A-Z2-7]/g, '');
	let bits = 0;
	let value = 0;
	const bytes = [];
	for (const char of clean) {
		const index = BASE32_ALPHABET.indexOf(char);
		if (index < 0) continue;
		value = (value << 5) | index;
		bits += 5;
		if (bits >= 8) {
			bytes.push((value >>> (bits - 8)) & 255);
			bits -= 8;
		}
	}
	return Buffer.from(bytes);
}

export function generateTotpSecret(bytes = 20) {
	return base32Encode(randomBytes(bytes));
}

function hotp(secret, counter) {
	const key = base32Decode(secret);
	if (!key.length) return '';
	const buffer = Buffer.alloc(8);
	const high = Math.floor(counter / 0x100000000);
	buffer.writeUInt32BE(high >>> 0, 0);
	buffer.writeUInt32BE(counter >>> 0, 4);
	const digest = createHmac('sha1', key).update(buffer).digest();
	const offset = digest[digest.length - 1] & 0x0f;
	const binary =
		((digest[offset] & 0x7f) << 24) |
		((digest[offset + 1] & 0xff) << 16) |
		((digest[offset + 2] & 0xff) << 8) |
		(digest[offset + 3] & 0xff);
	return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

export function generateTotp(secret, time = Date.now()) {
	if (!secret) return '';
	const counter = Math.floor(time / 1000 / TOTP_PERIOD);
	return hotp(secret, counter);
}

export function verifyTotp(secret, input, { window = 1, time = Date.now() } = {}) {
	const code = String(input ?? '').replace(/\s+/g, '');
	if (!secret || !/^\d{6}$/.test(code)) return false;
	const counter = Math.floor(time / 1000 / TOTP_PERIOD);
	for (let offset = -window; offset <= window; offset += 1) {
		const expected = hotp(secret, counter + offset);
		if (expected && safeEqual(expected, code)) return true;
	}
	return false;
}

function hashRecoveryCode(code) {
	const normalized = String(code || '')
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, '');
	return createHash('sha256').update(`cem-mfa:${normalized}`).digest('hex');
}

function randomRecoveryCode() {
	const bytes = randomBytes(8);
	let raw = '';
	for (let i = 0; i < 8; i += 1) {
		raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
	}
	return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT) {
	const codes = [];
	for (let i = 0; i < count; i += 1) codes.push(randomRecoveryCode());
	return {
		codes,
		hashes: codes.map(hashRecoveryCode)
	};
}

function normalizeConfig(raw) {
	const src = raw && typeof raw === 'object' ? raw : {};
	const recovery = Array.isArray(src.recovery_codes)
		? src.recovery_codes.filter((item) => typeof item === 'string' && /^[0-9a-f]{64}$/i.test(item))
		: [];
	return {
		enabled: Boolean(src.enabled),
		secret: cleanText(src.secret, 200).replace(/[^A-Z2-7]/gi, '').toUpperCase(),
		pending_secret: cleanText(src.pending_secret, 200).replace(/[^A-Z2-7]/gi, '').toUpperCase(),
		recovery_codes: recovery,
		enabled_at: cleanText(src.enabled_at, 50),
		updated_at: cleanText(src.updated_at, 50)
	};
}

function cleanEmail(value) {
	return String(value || '').trim().toLowerCase();
}

export function getAdminEmailForMfa() {
	return cleanEmail(env.PB_ADMIN_EMAIL) || 'admin@couleursenmosaique.fr';
}

export function isMfaDisabled(email = getAdminEmailForMfa()) {
	return MFA_DISABLED_EMAILS.has(cleanEmail(email) || getAdminEmailForMfa());
}

async function findMfaRow() {
	const rows = await pbList('site_data', {
		perPage: 1,
		filter: `key = "${MFA_KEY}"`
	});
	return rows.items?.[0] || null;
}

// Ancien format : une seule configuration à la racine de `published`.
// Nouveau format : { version: 2, admins: { email: config } }.
function normalizeMfaStore(raw) {
	const admins = {};
	if (
		raw &&
		typeof raw === 'object' &&
		raw.version === 2 &&
		raw.admins &&
		typeof raw.admins === 'object' &&
		!Array.isArray(raw.admins)
	) {
		for (const [email, config] of Object.entries(raw.admins)) {
			const key = cleanEmail(email);
			if (key) admins[key] = normalizeConfig(config);
		}
		return admins;
	}
	const legacy = normalizeConfig(raw);
	if (
		raw &&
		typeof raw === 'object' &&
		(legacy.enabled ||
			legacy.secret ||
			legacy.pending_secret ||
			legacy.recovery_codes.length ||
			legacy.enabled_at)
	) {
		admins[getAdminEmailForMfa()] = legacy;
	}
	return admins;
}

async function readMfaStore() {
	const row = await findMfaRow();
	return {
		row,
		admins: normalizeMfaStore(row?.published)
	};
}

export async function getMfaConfig(email = getAdminEmailForMfa()) {
	const key = cleanEmail(email) || getAdminEmailForMfa();
	if (isMfaDisabled(key)) return normalizeConfig({});
	try {
		const { admins } = await readMfaStore();
		return admins[key] || normalizeConfig({});
	} catch (error) {
		console.warn('[mfa] lecture configuration impossible :', error?.message || error);
		return normalizeConfig({});
	}
}

export async function saveMfaConfig(email, config) {
	const key = cleanEmail(email);
	if (!key) throw new Error('Adresse e-mail administrateur manquante.');
	if (isMfaDisabled(key)) return normalizeConfig({});
	const { row, admins } = await readMfaStore();
	const normalized = { ...normalizeConfig(config), updated_at: new Date().toISOString() };
	const published = {
		version: 2,
		admins: { ...admins, [key]: normalized }
	};
	if (row) {
		await pbUpdate('site_data', row.id, { key: MFA_KEY, published });
	} else {
		await pbCreate('site_data', { key: MFA_KEY, published });
	}
	invalidateContentCache();
	return normalized;
}

export async function removeMfaConfig(email) {
	const key = cleanEmail(email);
	if (!key) return false;
	const { row, admins } = await readMfaStore();
	if (!row || !Object.prototype.hasOwnProperty.call(admins, key)) return false;
	const nextAdmins = { ...admins };
	delete nextAdmins[key];
	await pbUpdate('site_data', row.id, {
		key: MFA_KEY,
		published: { version: 2, admins: nextAdmins }
	});
	invalidateContentCache();
	return true;
}

export function consumeMfaCode(config, input) {
	const raw = cleanText(input, 60);
	if (!raw) return { ok: false, usedRecovery: false };
	const compact = raw.replace(/\s+/g, '');
	if (/^\d{6}$/.test(compact) && config?.secret && verifyTotp(config.secret, compact)) {
		return { ok: true, usedRecovery: false };
	}
	const normalized = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
	if (normalized.length >= 8 && Array.isArray(config?.recovery_codes)) {
		const hash = hashRecoveryCode(raw);
		const index = config.recovery_codes.findIndex((item) => safeEqual(item, hash));
		if (index >= 0) {
			return {
				ok: true,
				usedRecovery: true,
				recoveryIndex: index,
				remainingRecoveryHashes: config.recovery_codes.filter((_, i) => i !== index)
			};
		}
	}
	return { ok: false, usedRecovery: false };
}

export async function getMfaStatus(email = getAdminEmailForMfa()) {
	const config = await getMfaConfig(email);
	return {
		enabled: config.enabled,
		pending: Boolean(config.pending_secret),
		recoveryCodesRemaining: config.enabled ? config.recovery_codes.length : 0,
		disabledForAccount: isMfaDisabled(email)
	};
}

export function buildOtpAuthUri(secret, accountName = getAdminEmailForMfa()) {
	const issuer = 'Couleurs En Mosaique';
	const label = encodeURIComponent(`${issuer}:${accountName}`);
	const params = new URLSearchParams({
		secret,
		issuer,
		algorithm: 'SHA1',
		digits: String(TOTP_DIGITS),
		period: String(TOTP_PERIOD)
	});
	return `otpauth://totp/${label}?${params.toString()}`;
}
