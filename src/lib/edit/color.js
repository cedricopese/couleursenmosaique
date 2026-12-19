function clamp(value, min, max) {
	return Math.max(min, Math.min(max, value));
}

function number(value, fallback = 0) {
	const parsed = Number.parseFloat(String(value).replace('%', ''));
	return Number.isFinite(parsed) ? parsed : fallback;
}

function rgbToHsl(r, g, b) {
	const red = clamp(r, 0, 255) / 255;
	const green = clamp(g, 0, 255) / 255;
	const blue = clamp(b, 0, 255) / 255;
	const max = Math.max(red, green, blue);
	const min = Math.min(red, green, blue);
	const delta = max - min;
	let h = 0;
	let s = 0;
	const l = (max + min) / 2;
	if (delta !== 0) {
		s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
		if (max === red) h = (green - blue) / delta + (green < blue ? 6 : 0);
		else if (max === green) h = (blue - red) / delta + 2;
		else h = (red - green) / delta + 4;
		h *= 60;
	}
	return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100), a: 1 };
}

export function hslToRgb(h, s, l) {
	const hue = ((Number(h) % 360) + 360) % 360;
	const sat = clamp(Number(s), 0, 100) / 100;
	const light = clamp(Number(l), 0, 100) / 100;
	const c = (1 - Math.abs(2 * light - 1)) * sat;
	const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
	const m = light - c / 2;
	let r = 0;
	let g = 0;
	let b = 0;
	if (hue < 60) [r, g, b] = [c, x, 0];
	else if (hue < 120) [r, g, b] = [x, c, 0];
	else if (hue < 180) [r, g, b] = [0, c, x];
	else if (hue < 240) [r, g, b] = [0, x, c];
	else if (hue < 300) [r, g, b] = [x, 0, c];
	else [r, g, b] = [c, 0, x];
	return {
		r: Math.round((r + m) * 255),
		g: Math.round((g + m) * 255),
		b: Math.round((b + m) * 255)
	};
}

function hexToRgba(raw) {
	let hex = String(raw || '').trim().replace(/^#/, '');
	if (!/^[0-9a-f]+$/i.test(hex)) return null;
	if (hex.length === 3 || hex.length === 4) {
		hex = hex
			.split('')
			.map((char) => char + char)
			.join('');
	}
	if (hex.length !== 6 && hex.length !== 8) return null;
	const r = parseInt(hex.slice(0, 2), 16);
	const g = parseInt(hex.slice(2, 4), 16);
	const b = parseInt(hex.slice(4, 6), 16);
	const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
	return { r, g, b, a };
}

function parseFunctionalColor(raw) {
	const str = String(raw || '').trim();
	const match = /^(rgba?|hsla?)\(([^)]+)\)$/i.exec(str);
	if (!match) return null;
	const type = match[1].toLowerCase();
	const parts = match[2]
		.replace(/\//g, ' ')
		.split(/[\s,]+/)
		.map((part) => part.trim())
		.filter(Boolean);
	if (parts.length < 3) return null;
	const alphaRaw = parts[3];
	const alpha =
		alphaRaw === undefined
			? 1
			: alphaRaw.endsWith('%')
				? clamp(number(alphaRaw) / 100, 0, 1)
				: clamp(number(alphaRaw, 1), 0, 1);
	if (type.startsWith('rgb')) {
		const r = number(parts[0]);
		const g = number(parts[1]);
		const b = number(parts[2]);
		return { ...rgbToHsl(r, g, b), a: Math.round(alpha * 100) / 100 };
	}
	const h = number(parts[0]);
	const s = clamp(number(parts[1]), 0, 100);
	const l = clamp(number(parts[2]), 0, 100);
	return {
		h: Math.round(((h % 360) + 360) % 360),
		s: Math.round(s),
		l: Math.round(l),
		a: Math.round(alpha * 100) / 100
	};
}

export function parseColorHsla(value, fallback = '#16120f', depth = 0) {
	const raw = String(value ?? '').trim();
	if (!raw || raw === 'auto' || raw === 'inherit') {
		if (fallback && raw !== fallback && depth < 2) return parseColorHsla(fallback, '#16120f', depth + 1);
		return { h: 0, s: 0, l: 0, a: 1 };
	}
	if (raw === 'transparent') return { h: 0, s: 0, l: 0, a: 0 };
	if (raw === 'white' || raw === '#fff' || raw === '#ffffff') return { h: 0, s: 0, l: 100, a: 1 };
	if (raw === 'black' || raw === '#000' || raw === '#000000') return { h: 0, s: 0, l: 0, a: 1 };
	const rgba = hexToRgba(raw);
	if (rgba) return { ...rgbToHsl(rgba.r, rgba.g, rgba.b), a: Math.round(rgba.a * 100) / 100 };
	const functional = parseFunctionalColor(raw);
	if (functional) return functional;
	if (fallback && raw !== fallback && depth < 2) return parseColorHsla(fallback, '#16120f', depth + 1);
	return { h: 0, s: 0, l: 0, a: 1 };
}

export function normalizeHexString(raw) {
	let hex = String(raw ?? '').trim();
	if (!hex) return null;
	if (!hex.startsWith('#')) hex = `#${hex}`;
	let body = hex.slice(1);
	if (!/^[0-9a-f]+$/i.test(body)) return null;
	if (body.length === 3 || body.length === 4) {
		body = body
			.split('')
			.map((char) => char + char)
			.join('');
	}
	if (body.length !== 6 && body.length !== 8) return null;
	body = body.toLowerCase();
	if (body.length === 8 && body.slice(6) === 'ff') return `#${body.slice(0, 6)}`;
	return `#${body}`;
}

export function parseHexInput(raw) {
	let hex = String(raw ?? '').trim();
	if (!hex) return null;
	if (!hex.startsWith('#')) hex = `#${hex}`;
	const rgba = hexToRgba(hex);
	if (!rgba) return null;
	return { ...rgbToHsl(rgba.r, rgba.g, rgba.b), a: Math.round(rgba.a * 100) / 100 };
}

function channelHex(value) {
	return Math.round(clamp(value, 0, 255)).toString(16).padStart(2, '0');
}

export function hslaToHex(hsla) {
	const h = ((Number(hsla.h) % 360) + 360) % 360;
	const s = clamp(Number(hsla.s), 0, 100);
	const l = clamp(Number(hsla.l), 0, 100);
	const a = clamp(Number(hsla.a), 0, 1);
	const { r, g, b } = hslToRgb(h, s, l);
	const base = `#${channelHex(r)}${channelHex(g)}${channelHex(b)}`;
	if (a >= 0.995) return base;
	return `${base}${channelHex(a * 255)}`;
}

export function normalizeHsla(hsla) {
	return {
		h: Math.round((((Number(hsla.h) || 0) % 360) + 360) % 360),
		s: Math.round(clamp(Number(hsla.s) || 0, 0, 100)),
		l: Math.round(clamp(Number(hsla.l) || 0, 0, 100)),
		a: Math.round(clamp(Number(hsla.a) ?? 1, 0, 1) * 100) / 100
	};
}
