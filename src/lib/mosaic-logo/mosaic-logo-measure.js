/**
 * Mesure du logo pour la vue Mosaïque : chaque lettre (hors espaces) est
 * mesurée indépendamment avec sa position exacte dans la ligne (césure et
 * interlettrage du thème conservés) et un masque d'encre Canvas permet de ne
 * garder que les morceaux qui recouvrent réellement un glyphe.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function createGlyphMask(char, metrics, font) {
	const pad = 3;
	const inkWidth = Math.max(1, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight);
	const inkHeight = Math.max(1, metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent);
	const width = Math.max(2, Math.ceil(inkWidth) + pad * 2);
	const height = Math.max(2, Math.ceil(inkHeight) + pad * 2);
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) return null;
	ctx.font = font;
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = '#ffffff';
	ctx.clearRect(0, 0, width, height);
	ctx.fillText(
		char,
		pad + metrics.actualBoundingBoxLeft,
		pad + metrics.actualBoundingBoxAscent
	);
	const data = ctx.getImageData(0, 0, width, height).data;
	return { width, height, pad, data };
}

export function measureMosaicLogo(rawLines, size) {
	const lines = rawLines.length ? rawLines : ['Couleurs En Mosaïque'];
	const rootStyle = getComputedStyle(document.documentElement);
	const fontFamily =
		rootStyle.getPropertyValue('--cem-font-accent').trim() || "'Poppins', Poppins, sans-serif";
	const fontWeight = rootStyle.getPropertyValue('--cem-logo-weight').trim() || '800';
	const font = `${fontWeight} ${size}px ${fontFamily}`;

	const measureCanvas = document.createElement('canvas');
	const measureCtx = measureCanvas.getContext('2d');
	if (measureCtx) measureCtx.font = font;

	const svg = document.createElementNS(SVG_NS, 'svg');
	svg.setAttribute('width', '10');
	svg.setAttribute('height', '10');
	svg.style.cssText =
		'position:absolute;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none;';
	document.body.appendChild(svg);

	const lineData = [];
	for (const text of lines) {
		const node = document.createElementNS(SVG_NS, 'text');
		node.setAttribute('x', '0');
		node.setAttribute('y', '0');
		node.style.fontFamily = fontFamily;
		node.style.fontWeight = fontWeight;
		node.style.fontSize = `${size}px`;
		node.style.letterSpacing = '-0.03em';
		node.style.whiteSpace = 'nowrap';
		node.textContent = text;
		svg.appendChild(node);
		const box = node.getBBox();
		const chars = [];
		let wordIndex = 0;
		Array.from(text).forEach((char, index) => {
			if (/\s/.test(char)) {
				wordIndex += 1;
				chars.push(null);
				return;
			}
			let startX = 0;
			try {
				startX = node.getStartPositionOfChar(index).x;
			} catch {
				startX = 0;
			}
			const metrics = measureCtx
				? measureCtx.measureText(char)
				: {
						actualBoundingBoxLeft: 0,
						actualBoundingBoxRight: size * 0.6,
						actualBoundingBoxAscent: size * 0.75,
						actualBoundingBoxDescent: size * 0.2
					};
			chars.push({ char, index, startX, metrics, wordIndex });
		});
		svg.removeChild(node);
		lineData.push({
			text,
			box,
			width: Math.max(1, box.width),
			height: Math.max(1, box.height),
			chars
		});
	}
	svg.remove();

	if (!lineData.length) {
		return {
			viewBox: { width: size * 2, height: size },
			letters: [],
			fontFamily,
			fontWeight
		};
	}

	const padding = Math.max(8, size * 0.16);
	const lineStep = size * 1.03;
	const maxWidth = Math.max(...lineData.map((item) => item.width));
	const baseline0 = padding - lineData[0].box.y;
	const bottom = Math.max(
		...lineData.map(
			(item, index) => baseline0 + index * lineStep + item.box.y + item.box.height
		)
	);
	const width = maxWidth + padding * 2;
	const height = bottom + padding;

	const letters = [];
	let letterId = 0;
	lineData.forEach((line, lineIndex) => {
		const lineX = padding + (maxWidth - line.width) / 2 - line.box.x;
		const baseline = baseline0 + lineIndex * lineStep;
		for (const entry of line.chars) {
			if (!entry) continue;
			const { char, startX, metrics, wordIndex } = entry;
			const charX = lineX + startX;
			const bbox = {
				x: charX - metrics.actualBoundingBoxLeft,
				y: baseline - metrics.actualBoundingBoxAscent,
				width: Math.max(1, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight),
				height: Math.max(1, metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent)
			};
			const mask = createGlyphMask(char, metrics, font);
			letters.push({
				id: letterId,
				char,
				lineIndex,
				wordIndex,
				charX,
				baselineY: baseline,
				bbox,
				mask
			});
			letterId += 1;
		}
	});

	return { viewBox: { width, height }, letters, fontFamily, fontWeight };
}

/**
 * Teste si un polygone (coordonnées SVG absolues) recouvre de l'encre du
 * glyphe en échantillonnant une petite grille dans son intersection avec le
 * masque de la lettre.
 */
export function polygonHasGlyphInk(polygon, bbox, mask, pointInPolygon) {
	if (!mask || !polygon?.length) return true;
	const maskMinX = bbox.x;
	const maskMinY = bbox.y;
	const maskMaxX = bbox.x + bbox.width;
	const maskMaxY = bbox.y + bbox.height;
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const [x, y] of polygon) {
		if (x < minX) minX = x;
		if (y < minY) minY = y;
		if (x > maxX) maxX = x;
		if (y > maxY) maxY = y;
	}
	const x0 = Math.max(maskMinX, minX);
	const x1 = Math.min(maskMaxX, maxX);
	const y0 = Math.max(maskMinY, minY);
	const y1 = Math.min(maskMaxY, maxY);
	if (x0 > x1 || y0 > y1) return false;
	const steps = 5;
	for (let iy = 0; iy < steps; iy += 1) {
		const y = y0 + ((iy + 0.5) / steps) * (y1 - y0);
		for (let ix = 0; ix < steps; ix += 1) {
			const x = x0 + ((ix + 0.5) / steps) * (x1 - x0);
			if (!pointInPolygon(polygon, x, y)) continue;
			const cx = Math.round(x - bbox.x + mask.pad);
			const cy = Math.round(y - bbox.y + mask.pad);
			if (cx < 0 || cy < 0 || cx >= mask.width || cy >= mask.height) continue;
			if (mask.data[(cy * mask.width + cx) * 4 + 3] > 20) return true;
		}
	}
	return false;
}
