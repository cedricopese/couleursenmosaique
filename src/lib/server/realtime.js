import http from 'node:http';
import { env } from '$env/dynamic/private';
import { adminToken, pbRequest, PB_BASE } from './pb.js';
import { invalidateContentCache, effectiveSiteValue } from './content.js';
import { getThemeFontAssets, themeFontIds } from './fonts.js';
import { broadcastLive } from './live-bus.js';

/**
 * Souscription PocketBase Realtime unique côté serveur.
 *
 * PocketBase expose `/api/realtime` en Server-Sent Events : on ouvre un flux
 * authentifié, PocketBase envoie `PB_CONNECT` avec un clientId, puis on
 * souscrit aux collections via POST `/api/realtime`. Chaque modification
 * (create/update/delete) est ensuite diffusée aux visiteurs connectés par SSE.
 */

const SUBSCRIPTIONS = [
	'pages/*',
	'site_data/*',
	'site_themes/*',
	'media/*',
	'appointments/*',
	'contact_messages/*'
];

function state() {
	if (!globalThis.__cem_pb_realtime__) {
		globalThis.__cem_pb_realtime__ = {
			started: false,
			connecting: false,
			controller: null,
			reconnectTimer: null,
			attempts: 0,
			connectedOnce: false,
			lastFontSignature: null
		};
	}
	return globalThis.__cem_pb_realtime__;
}

function proxyKey() {
	return env.PB_PROXY_KEY ? String(env.PB_PROXY_KEY).trim() : '';
}

function parseBlock(block) {
	let event = 'message';
	let data = '';
	let id = '';
	for (const line of block.split(/\r?\n/)) {
		if (!line || line.startsWith(':')) continue;
		if (line.startsWith('event:')) event = line.slice(6).trim();
		else if (line.startsWith('data:')) data += line.slice(5).trim();
		else if (line.startsWith('id:')) id = line.slice(3).trim();
	}
	let parsed = null;
	if (data) {
		try {
			parsed = JSON.parse(data);
		} catch {
			parsed = null;
		}
	}
	return { event, id, data: parsed };
}

async function* iterateBody(body) {
	if (!body) return;
	if (typeof body.getReader === 'function') {
		const reader = body.getReader();
		while (true) {
			const { value, done } = await reader.read();
			if (done) break;
			if (value) yield value;
		}
		return;
	}
	for await (const chunk of body) {
		if (chunk) yield chunk;
	}
}

function socketPath() {
	const raw = env.PB_SOCKET_PATH ? String(env.PB_SOCKET_PATH).trim() : '';
	return raw || '';
}

function openSocketStream(token, signal) {
	const key = proxyKey();
	const headers = {
		accept: 'text/event-stream',
		authorization: token,
		host: 'localhost',
		...(key ? { 'x-cem-pb-key': key } : {})
	};
	return new Promise((resolve, reject) => {
		const req = http.request(
			{
				socketPath: socketPath(),
				method: 'GET',
				path: '/api/realtime',
				headers
			},
			(res) => {
				if ((res.statusCode || 500) >= 400) {
					res.resume();
					reject(new Error(`Realtime PocketBase HTTP ${res.statusCode}`));
					return;
				}
				resolve(res);
			}
		);
		req.on('error', reject);
		if (signal) {
			const abort = () => req.destroy(new DOMException('Aborted', 'AbortError'));
			if (signal.aborted) abort();
			else signal.addEventListener('abort', abort, { once: true });
		}
		req.end();
	});
}

function postSocketSubscribe(clientId, token) {
	const key = proxyKey();
	const payload = JSON.stringify({ clientId, subscriptions: SUBSCRIPTIONS });
	const headers = {
		accept: 'application/json',
		'content-type': 'application/json',
		'content-length': Buffer.byteLength(payload),
		authorization: token,
		host: 'localhost',
		...(key ? { 'x-cem-pb-key': key } : {})
	};
	return new Promise((resolve, reject) => {
		const req = http.request(
			{ socketPath: socketPath(), method: 'POST', path: '/api/realtime', headers },
			(res) => {
				res.resume();
				res.on('end', () => {
					if ((res.statusCode || 500) >= 400) reject(new Error(`Abonnement realtime HTTP ${res.statusCode}`));
					else resolve();
				});
			}
		);
		req.on('error', reject);
		req.end(payload);
	});
}

async function subscribe(clientId, token) {
	if (socketPath()) {
		await postSocketSubscribe(clientId, token);
		return;
	}
	await pbRequest('/api/realtime', {
		method: 'POST',
		body: { clientId, subscriptions: SUBSCRIPTIONS }
	});
}

function publishThemeFonts(theme) {
	const signature = themeFontIds(theme).join('|');
	const s = state();
	if (signature === s.lastFontSignature) return;
	s.lastFontSignature = signature;
	getThemeFontAssets(theme)
		.then((fonts) => {
			if (fonts?.cssUrls?.length) broadcastLive({ type: 'site-fonts', cssUrls: fonts.cssUrls });
		})
		.catch(() => {});
}

function handleTopicEvent(eventName, payload) {
	const record = payload?.record;
	if (!record) return;
	const action = payload?.action || 'update';
	const collection = String(eventName || '').split('/')[0];
	invalidateContentCache();

	if (collection === 'pages') {
		if (action === 'delete') {
			broadcastLive({ type: 'page-delete', slug: record.slug });
			return;
		}
		const doc = record.published || { title: record.title || record.slug, blocks: [] };
		broadcastLive({
			type: 'page',
			slug: record.slug,
			title: record.title || doc.title || record.slug,
			doc
		});
		return;
	}

	if (collection === 'site_data') {
		const key = record.key;
		if (!key) return;
		// Réglages privés : jamais diffusés aux visiteurs du site.
		if (
			key === 'ai' ||
			key === 'admin_mfa' ||
			key === 'admin_users' ||
			key === 'role_permissions' ||
			key === 'editor_ai_history'
		) {
			return;
		}
		const value = effectiveSiteValue(key, action === 'delete' ? null : record.published ?? null);
		broadcastLive({ type: 'site', key, value });
		if (key === 'theme' && value && typeof value === 'object') publishThemeFonts(value);
		return;
	}

	if (collection === 'site_themes') {
		broadcastLive({ type: 'themes' });
		return;
	}

	if (collection === 'media') {
		broadcastLive({ type: 'media' });
		return;
	}

	if (collection === 'appointments') {
		broadcastLive({ type: 'appointments' });
		return;
	}

	if (collection === 'contact_messages') {
		broadcastLive({ type: 'messages' });
	}
}

async function readStream(body, token, controller) {
	const decoder = new TextDecoder();
	const stream = iterateBody(body);
	let buffer = '';

	for await (const chunk of stream) {
		buffer += decoder.decode(chunk, { stream: true });
		let match;
		while ((match = /\r?\n\r?\n/.exec(buffer))) {
			const block = buffer.slice(0, match.index);
			buffer = buffer.slice(match.index + match[0].length);
			const { event, id, data } = parseBlock(block);
			if (!event) continue;
			if (event === 'PB_CONNECT') {
				const clientId = id || data?.clientId || '';
				if (!clientId) continue;
				await subscribe(clientId, token);
				const s = state();
				s.attempts = 0;
				// Après une coupure, les visiteurs rechargent les données manquées.
				if (s.connectedOnce) broadcastLive({ type: 'resync' });
				s.connectedOnce = true;
				continue;
			}
			handleTopicEvent(event, data);
		}
	}
}

async function connectLoop() {
	const s = state();
	if (s.connecting) return;
	s.connecting = true;
	try {
		const token = await adminToken();
		const controller = new AbortController();
		s.controller = controller;

		if (socketPath()) {
			const res = await openSocketStream(token, controller.signal);
			await readStream(res, token, controller);
		} else {
			const key = proxyKey();
			const res = await fetch(`${PB_BASE}/api/realtime`, {
				headers: {
					accept: 'text/event-stream',
					authorization: token,
					...(key ? { 'x-cem-pb-key': key } : {})
				},
				signal: controller.signal
			});
			if (!res.ok || !res.body) throw new Error(`Realtime PocketBase HTTP ${res.status}`);
			await readStream(res.body, token, controller);
		}
	} catch (error) {
		if (error?.name !== 'AbortError') {
			console.warn('[realtime] flux PocketBase interrompu:', error?.message || error);
		}
	} finally {
		s.connecting = false;
		s.controller = null;
		const delay = Math.min(8000, 500 * 2 ** Math.min(4, s.attempts));
		s.attempts += 1;
		if (s.reconnectTimer) clearTimeout(s.reconnectTimer);
		s.reconnectTimer = setTimeout(() => {
			s.reconnectTimer = null;
			void connectLoop();
		}, delay);
		if (typeof s.reconnectTimer?.unref === 'function') s.reconnectTimer.unref();
	}
}

/** Démarre la souscription PocketBase Realtime (idempotent). */
export function initRealtime() {
	const s = state();
	if (s.started) return;
	s.started = true;
	void connectLoop();
}
