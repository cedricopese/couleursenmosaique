import { env } from '$env/dynamic/private';
import { mkdir, readFile, writeFile, stat, rm } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import {
	fontByName,
	normalizeFontId,
	googleFontsUrl,
	fontshareUrl
} from '$lib/edit/fonts.js';
// Les polices sont téléchargées et servies localement par /fonts/... : le navigateur
// ne contacte jamais directement Google Fonts ou Fontshare.

const UA =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const pending = new Map();
const metaCache = new Map();
const LATIN_SUBSETS = new Set(['latin', 'latin-ext']);

export function fontsRoot() {
	const configured = env.FONTS_DIR ? String(env.FONTS_DIR) : '';
	return path.resolve(configured || path.join(process.cwd(), 'data', 'fonts'));
}

function safeFolder(id) {
	return String(id || 'font')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

function fetchWithTimeout(url, options = {}) {
	return fetch(url, {
		...options,
		headers: { 'user-agent': UA, ...(options.headers || {}) },
		signal: AbortSignal.timeout(options.timeout || 25_000)
	});
}

function parseFontFaces(css) {
	const blocks = [];
	const regex = /(?:\/\*\s*([^*]+?)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g;
	let match;
	while ((match = regex.exec(css))) {
		blocks.push({
			comment: (match[1] || '').trim().toLowerCase(),
			body: match[2].trim()
		});
	}
	return blocks;
}

function normalizeRemoteUrl(raw, cssUrl) {
	let value = String(raw || '').trim();
	if (value.startsWith('//')) value = `https:${value}`;
	return new URL(value, cssUrl).href;
}

function pickWoff2Source(body, cssUrl) {
	const srcMatch = /src\s*:\s*([^;]+);/i.exec(body);
	if (!srcMatch) return null;
	const regex = /url\(\s*(['"]?)([^)'"]+)\1\s*\)(?:\s*format\(\s*(['"]?)([^)'"]+)\3\s*\))?/g;
	let choice = null;
	let match;
	while ((match = regex.exec(srcMatch[1]))) {
		const url = normalizeRemoteUrl(match[2], cssUrl);
		const format = String(match[4] || '').toLowerCase();
		const item = { url, format };
		if (!choice) choice = item;
		if (format === 'woff2' || /\.woff2(?:$|\?)/i.test(url)) {
			choice = item;
			break;
		}
	}
	return choice;
}

function readWeight(body) {
	const match = /font-weight\s*:\s*([^;]+);/i.exec(body);
	if (!match) return 400;
	const numbers = match[1].match(/\d+/g);
	return numbers?.length ? Number(numbers[0]) : 400;
}

function readStyle(body) {
	const match = /font-style\s*:\s*([^;]+);/i.exec(body);
	return (match?.[1] || 'normal').trim().toLowerCase() || 'normal';
}

function extensionFor(source) {
	if (source.format === 'woff' || /\.woff(?:$|\?)/i.test(source.url)) return 'woff';
	if (source.format === 'truetype' || /\.ttf(?:$|\?)/i.test(source.url)) return 'ttf';
	if (source.format === 'opentype' || /\.otf(?:$|\?)/i.test(source.url)) return 'otf';
	return 'woff2';
}

function formatForExtension(ext) {
	if (ext === 'woff') return 'woff';
	if (ext === 'ttf') return 'truetype';
	if (ext === 'otf') return 'opentype';
	return 'woff2';
}

export function mimeForFontFile(file) {
	const ext = path.extname(String(file || '')).toLowerCase();
	if (ext === '.css') return 'text/css; charset=utf-8';
	if (ext === '.woff2') return 'font/woff2';
	if (ext === '.woff') return 'font/woff';
	if (ext === '.ttf') return 'font/ttf';
	if (ext === '.otf') return 'font/otf';
	return 'application/octet-stream';
}

export function fontPreloadType(file) {
	const format = String(file || '').split('.').pop();
	if (format === 'woff') return 'font/woff';
	if (format === 'ttf') return 'font/ttf';
	if (format === 'otf') return 'font/otf';
	return 'font/woff2';
}

async function loadCached(folder) {
	const cachedMeta = metaCache.get(folder);
	if (cachedMeta) return { ...cachedMeta, cssUrl: `/fonts/${folder}/fonts.css`, cached: true };
	const dir = path.join(fontsRoot(), folder);
	try {
		const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'));
		if (!meta || !Array.isArray(meta.files) || !meta.files.length) return null;
		if (!(await stat(path.join(dir, 'fonts.css'))).size) return null;
		for (const file of meta.files) {
			const info = await stat(path.join(dir, file.file));
			if (!info.size) return null;
		}
		metaCache.set(folder, meta);
		return {
			...meta,
			cssUrl: `/fonts/${folder}/fonts.css`,
			cached: true
		};
	} catch {
		return null;
	}
}

async function downloadFamily(font) {
	const folder = safeFolder(font.id);
	const dir = path.join(fontsRoot(), folder);
	const cached = await loadCached(folder);
	if (cached) return cached;

	const remoteCssUrl =
		font.source === 'google' ? googleFontsUrl(font) : font.source === 'fontshare' ? fontshareUrl(font) : '';
	if (!remoteCssUrl) return null;

	await rm(dir, { recursive: true, force: true });
	await mkdir(dir, { recursive: true });
	try {
		const cssResponse = await fetchWithTimeout(remoteCssUrl, {
			headers: { accept: 'text/css,*/*;q=0.1' }
		});
		if (!cssResponse.ok) {
			throw new Error(`Téléchargement de la typo ${font.name} impossible (${cssResponse.status}).`);
		}
		const remoteCss = await cssResponse.text();
		const blocks = parseFontFaces(remoteCss);
		if (!blocks.length) throw new Error(`Aucune police trouvée pour ${font.name}.`);

		const faceEntries = [];
		const filesByUrl = new Map();
		const files = [];

		for (const block of blocks) {
			const isGoogle = font.source === 'google';
			const hasUnicodeRange = /unicode-range\s*:/i.test(block.body);
			const subset = isGoogle ? block.comment || 'latin' : 'latin';
			if (isGoogle && hasUnicodeRange && !LATIN_SUBSETS.has(block.comment)) continue;
			if (isGoogle && !hasUnicodeRange && block.comment && !LATIN_SUBSETS.has(block.comment)) continue;

			const source = pickWoff2Source(block.body, remoteCssUrl);
			if (!source) continue;
			const weight = readWeight(block.body);
			const style = readStyle(block.body);
			let entry = filesByUrl.get(source.url);
			if (!entry) {
				const ext = extensionFor(source);
				const suffix = createHash('sha1').update(source.url).digest('hex').slice(0, 8);
				const filename = `${subset}-${style}-${weight}-${suffix}.${ext}`;
				entry = {
					sourceUrl: source.url,
					file: filename,
					url: `/fonts/${folder}/${filename}`,
					weights: [weight],
					style,
					subset,
					format: ext,
					ext,
					bytes: 0
				};
				filesByUrl.set(source.url, entry);
				files.push(entry);
			} else if (!entry.weights.includes(weight)) {
				entry.weights.push(weight);
			}
			faceEntries.push({ body: block.body, file: entry.file, ext: entry.ext });
		}

		if (!faceEntries.length) throw new Error(`Aucune police exploitable trouvée pour ${font.name}.`);

		const queue = [...files];
		const worker = async () => {
			while (queue.length) {
				const entry = queue.shift();
				const fileResponse = await fetchWithTimeout(entry.sourceUrl, {
					headers: { accept: 'font/woff2,font/woff,*/*;q=0.1' }
				});
				if (!fileResponse.ok) {
					throw new Error(`Téléchargement du fichier ${font.name} impossible (${fileResponse.status}).`);
				}
				const buffer = Buffer.from(await fileResponse.arrayBuffer());
				if (!buffer.length) throw new Error(`Fichier de police vide pour ${font.name}.`);
				await writeFile(path.join(dir, entry.file), buffer);
				entry.bytes = buffer.length;
			}
		};
		await Promise.all(Array.from({ length: Math.min(6, files.length) }, () => worker()));

		const localBlocks = faceEntries.map(({ body, file, ext }) => {
			let next = body
				.replace(
					/src\s*:\s*[^;]+;/i,
					`src: url('/fonts/${folder}/${file}') format('${formatForExtension(ext)}');`
				)
				.replace(/font-display\s*:\s*[^;]+;/i, 'font-display: block;');
			if (!/font-display\s*:/i.test(next)) next += '\n  font-display: block;';
			return next;
		});
		for (const entry of files) {
			entry.weights.sort((a, b) => a - b);
			delete entry.sourceUrl;
			delete entry.ext;
		}
		const localCss = localBlocks.map((body) => `@font-face {\n  ${body}\n}`).join('\n');
		await writeFile(path.join(dir, 'fonts.css'), localCss, 'utf8');
		const meta = {
			id: font.id,
			name: font.name,
			source: font.source,
			folder,
			downloadedAt: new Date().toISOString(),
			files
		};
		await writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
		metaCache.set(folder, meta);
		return { ...meta, cssUrl: `/fonts/${folder}/fonts.css`, cached: false };
	} catch (error) {
		metaCache.delete(folder);
		await rm(dir, { recursive: true, force: true }).catch(() => {});
		throw error;
	}
}

export function ensureFontFamily(font) {
	if (!font || font.source === 'system') return Promise.resolve(null);
	const folder = safeFolder(font.id);
	if (pending.has(folder)) return pending.get(folder);
	const promise = downloadFamily(font).finally(() => pending.delete(folder));
	pending.set(folder, promise);
	return promise;
}

export function themeFontIds(theme) {
	const ids = [theme?.font_display, theme?.font_body, theme?.font_accent]
		.filter(Boolean)
		.map((value) => normalizeFontId(value));
	return [...new Set(ids)];
}

export async function ensureSiteFonts(theme) {
	const jobs = [];
	for (const id of themeFontIds(theme)) {
		const font = fontByName(id);
		if (!font || font.source === 'system') continue;
		jobs.push(ensureFontFamily(font));
	}
	const results = await Promise.all(jobs);
	return results.filter(Boolean);
}

function choosePreloads(metas, theme) {
	const usedWeights = [
		theme?.heading_weight,
		theme?.body_font_weight,
		theme?.paragraph_weight,
		theme?.menu_font_weight,
		theme?.logo_weight,
		400
	]
		.map((value) => Number(value))
		.filter((value) => Number.isFinite(value) && value >= 100 && value <= 1000);
	const preloads = [];
	const seen = new Set();
	for (const meta of metas) {
		if (!meta?.files?.length) continue;
		for (const requested of usedWeights) {
			let best = null;
			let bestScore = Infinity;
			for (const file of meta.files) {
				if ((file.style || 'normal') !== 'normal') continue;
				const weights = Array.isArray(file.weights) && file.weights.length ? file.weights : [400];
				const distance = Math.min(...weights.map((weight) => Math.abs(Number(weight) - requested)));
				const subsetScore = file.subset === 'latin' ? 0 : file.subset === 'latin-ext' ? 8 : 4;
				const score = distance * 10 + subsetScore;
				if (score < bestScore) {
					bestScore = score;
					best = file;
				}
			}
			if (!best || seen.has(best.url)) continue;
			seen.add(best.url);
			preloads.push({ href: best.url, type: fontPreloadType(best.file) });
			if (preloads.length >= 16) return preloads;
		}
	}
	return preloads;
}

export async function getThemeFontAssets(theme) {
	const ids = themeFontIds(theme);
	const metas = [];
	let local = true;
	for (const id of ids) {
		const font = fontByName(id);
		if (!font || font.source === 'system') continue;
		try {
			const meta = await ensureFontFamily(font);
			if (meta) metas.push(meta);
		} catch (error) {
			local = false;
			console.warn(`[fonts] typo locale indisponible pour ${font.name}:`, error?.message || error);
		}
	}
	return {
		cssUrls: metas.map((meta) => meta.cssUrl),
		preloads: choosePreloads(metas, theme),
		local
	};
}
