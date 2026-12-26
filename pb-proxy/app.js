'use strict';

/**
 * PocketBase derrière Passenger, monté sur /pb.
 *
 * PocketBase est chargé comme bibliothèque Go partagée via Bun FFI et tourne
 * dans le processus Passenger. L'admin PocketBase (/_/) est volontairement
 * inaccessible : l'administration du site est l'interface SvelteKit.
 */

const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const APP_DIR = __dirname;
const PB_DATA = path.join(APP_DIR, 'pb_data');
const PB_SOCKET = path.join(APP_DIR, 'pb.sock');
const PB_LIB = path.join(APP_DIR, 'libpbserver.so');
const BASE_PATH = '/pb';
const START_LOCK = path.join(APP_DIR, 'pb.start.lock');
const HEALTH_TTL_MS = 2000;
const PROXY_KEY = (() => {
	if (process.env.PB_PROXY_KEY) return process.env.PB_PROXY_KEY;
	try {
		return fs.readFileSync(path.join(APP_DIR, 'proxy.key'), 'utf8').trim();
	} catch {
		return '';
	}
})();
const ADMIN_KEY = (() => {
	if (process.env.PB_ADMIN_KEY) return String(process.env.PB_ADMIN_KEY).trim();
	try {
		return fs.readFileSync(path.join(APP_DIR, 'admin.key'), 'utf8').trim();
	} catch {
		return '';
	}
})();
const ADMIN_COOKIE = 'cem_pb_admin';

function safeEqual(a, b) {
	const ba = Buffer.from(String(a ?? ''));
	const bb = Buffer.from(String(b ?? ''));
	if (!ba.length || ba.length !== bb.length) return false;
	return crypto.timingSafeEqual(ba, bb);
}

function adminCookieValue() {
	if (!ADMIN_KEY) return '';
	return crypto.createHmac('sha256', ADMIN_KEY).update('cem-pb-admin-v1').digest('hex');
}

function parseCookies(header) {
	const out = {};
	for (const part of String(header || '').split(';')) {
		const idx = part.indexOf('=');
		if (idx === -1) continue;
		const key = part.slice(0, idx).trim();
		const value = part.slice(idx + 1).trim();
		if (key) out[key] = decodeURIComponent(value);
	}
	return out;
}

function hasAdminCookie(req) {
	if (!ADMIN_KEY) return false;
	const cookies = parseCookies(req.headers.cookie || '');
	return safeEqual(cookies[ADMIN_COOKIE], adminCookieValue());
}

let starting = null;
let lastHealthOk = 0;
let pbSymbols = null;

function log(...args) {
	const line = `${new Date().toISOString()} [cem-pb] ${args.join(' ')}`;
	console.log(line);
	try {
		fs.appendFileSync(path.join(APP_DIR, 'app.log'), line + '\n');
	} catch {
		// ignore
	}
}

function stripBase(url) {
	if (url === BASE_PATH) return '/';
	if (url.startsWith(`${BASE_PATH}/`)) return url.slice(BASE_PATH.length);
	return url;
}

function isAlive() {
	return new Promise((resolve) => {
		const req = http.get({ socketPath: PB_SOCKET, path: '/api/health', timeout: 1500 }, (res) => {
			res.resume();
			resolve(res.statusCode === 200);
		});
		req.on('timeout', () => {
			req.destroy();
			resolve(false);
		});
		req.on('error', () => resolve(false));
	});
}

function loadPocketBaseLibrary() {
	if (pbSymbols) return pbSymbols;
	if (!fs.existsSync(PB_LIB)) throw new Error(`Bibliothèque PocketBase introuvable: ${PB_LIB}`);

	const gd = process.env.GODEBUG ? `${process.env.GODEBUG},` : '';
	process.env.GODEBUG = `${gd}asyncpreemptoff=1`;
	process.env.GOMAXPROCS = process.env.GOMAXPROCS || '2';

	const { dlopen, FFIType } = require('bun:ffi');
	const lib = dlopen(PB_LIB, {
		StartPocketBase: {
			args: [FFIType.cstring, FFIType.cstring],
			returns: FFIType.int
		}
	});
	pbSymbols = lib.symbols;
	return pbSymbols;
}

function acquireStartLock() {
	try {
		const fd = fs.openSync(START_LOCK, 'wx');
		fs.writeSync(fd, String(process.pid));
		fs.closeSync(fd);
		return true;
	} catch (error) {
		if (error.code !== 'EEXIST') throw error;
		try {
			const stat = fs.statSync(START_LOCK);
			if (Date.now() - stat.mtimeMs > 120_000) {
				fs.unlinkSync(START_LOCK);
				return acquireStartLock();
			}
		} catch {
			// ignore stale lock read errors
		}
		return false;
	}
}

function releaseStartLock() {
	try {
		fs.unlinkSync(START_LOCK);
	} catch {
		// ignore
	}
}

async function waitForHealth(attempts = 160) {
	for (let i = 0; i < attempts; i++) {
		if (await isAlive()) {
			lastHealthOk = Date.now();
			return true;
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	return false;
}

async function ensurePocketBase() {
	if (starting) {
		await starting;
		return;
	}
	if (Date.now() - lastHealthOk < HEALTH_TTL_MS) return;
	if (await isAlive()) {
		lastHealthOk = Date.now();
		return;
	}

	starting = (async () => {
		await new Promise((resolve) => setTimeout(resolve, 100));
		if (await isAlive()) {
			lastHealthOk = Date.now();
			return;
		}
		if (!acquireStartLock()) {
			if (await waitForHealth()) return;
			throw new Error('Un autre processus démarre PocketBase');
		}
		try {
			const symbols = loadPocketBaseLibrary();
			const rc = symbols.StartPocketBase(PB_DATA, `unix:${PB_SOCKET}`);
			log(`StartPocketBase rc=${rc}`);
			if (rc !== 0) throw new Error(`StartPocketBase a échoué (code ${rc})`);
			if (await waitForHealth()) {
				log('PocketBase prêt');
				return;
			}
			throw new Error('PocketBase ne répond pas après le démarrage');
		} finally {
			releaseStartLock();
		}
	})().finally(() => {
		starting = null;
	});

	await starting;
}

const HOP_BY_HOP = new Set([
	'connection',
	'keep-alive',
	'proxy-authenticate',
	'proxy-authorization',
	'te',
	'trailer',
	'transfer-encoding',
	'upgrade'
]);

function cleanHeaders(headers) {
	const out = {};
	for (const [key, value] of Object.entries(headers)) {
		if (!HOP_BY_HOP.has(key.toLowerCase())) out[key] = value;
	}
	return out;
}

async function handle(req, res) {
	const url = stripBase(req.url || '/');
	const parsed = new URL(url, 'http://localhost');
	const pathname = parsed.pathname;

	// Admin PocketBase : accès via URL secrète (?key=...) puis cookie signé.
	// Les assets /_/ et l'auth superuser restent protégés.
	if (pathname === '/_' || pathname.startsWith('/_/')) {
		if (!ADMIN_KEY) {
			res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
			res.end(JSON.stringify({ message: 'Not found', status: 404 }));
			return;
		}
		const provided = parsed.searchParams.get('key') || '';
		if (provided && safeEqual(provided, ADMIN_KEY)) {
			res.writeHead(302, {
				'cache-control': 'no-store',
				location: '/pb/_/',
				'set-cookie': `${ADMIN_COOKIE}=${adminCookieValue()}; Path=/pb; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`
			});
			res.end();
			return;
		}
		if (!hasAdminCookie(req)) {
			res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
			res.end(JSON.stringify({ message: 'Not found', status: 404 }));
			return;
		}
	}

	// L'authentification superuser est réservée au serveur du site ou à
	// l'admin PocketBase ouverte avec le cookie d'accès.
	if (pathname.startsWith('/api/collections/_superusers')) {
		const provided = req.headers['x-cem-pb-key'] || '';
		const serverAllowed = Boolean(PROXY_KEY) && safeEqual(provided, PROXY_KEY);
		if (!serverAllowed && !hasAdminCookie(req)) {
			res.writeHead(403, { 'content-type': 'application/json; charset=utf-8' });
			res.end(JSON.stringify({ message: 'Forbidden', status: 403 }));
			return;
		}
	}

	try {
		await ensurePocketBase();
	} catch (error) {
		log('démarrage impossible:', error.message);
		res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
		res.end("PocketBase n'est pas disponible pour le moment.\n");
		return;
	}

	const headers = cleanHeaders(req.headers);
	// Ne transmet jamais la cle de proxy a PocketBase.
	delete headers['x-cem-pb-key'];
	headers.host = req.headers.host || 'localhost';
	headers['x-forwarded-host'] = req.headers.host || '';
	headers['x-forwarded-proto'] = req.headers['x-forwarded-proto'] || 'https';
	headers['x-forwarded-for'] = [req.headers['x-forwarded-for'], req.socket.remoteAddress]
		.filter(Boolean)
		.join(', ');

	const proxyReq = http.request(
		{
			socketPath: PB_SOCKET,
			method: req.method,
			path: url,
			headers
		},
		(proxyRes) => {
			if (!res.headersSent) {
				res.writeHead(proxyRes.statusCode || 502, cleanHeaders(proxyRes.headers));
			}
			proxyRes.pipe(res);
		}
	);

	proxyReq.on('error', (error) => {
		log('erreur de proxy:', error.message);
		lastHealthOk = 0;
		if (!res.headersSent) {
			res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
		}
		res.end('PocketBase est injoignable.\n');
	});

	req.on('aborted', () => proxyReq.destroy());
	req.pipe(proxyReq);
}

const server = http.createServer((req, res) => {
	handle(req, res).catch((error) => {
		log('erreur inattendue:', error?.stack || error);
		if (!res.headersSent) {
			res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
		}
		res.end('Erreur interne du proxy PocketBase.\n');
	});
});

const port = Number(process.env.PORT || 3000);
server.listen(port, () => {
	log(`proxy HTTP à l'écoute sur ${port}`);
	ensurePocketBase().catch((error) => log('pré-démarrage échoué:', error.message));
});

function shutdown() {
	log('arrêt du proxy');
	server.close(() => process.exit(0));
	setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('uncaughtException', (error) => log('uncaughtException', error?.stack || error));
process.on('unhandledRejection', (error) => log('unhandledRejection', error?.stack || error));
