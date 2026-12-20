/**
 * Génération géométrique des morceaux de mosaïque, **lettre par lettre**.
 * Chaque lettre est découpée indépendamment (Voronoï, grille régulière,
 * briques décalées ou triangles) : un morceau ne contient donc jamais qu'une
 * seule lettre. Les cellules sont prolongées au-delà de la boîte de la lettre
 * puis rétractées de l'épaisseur du joint, ce qui évite d'éroder le contour
 * des glyphes tout en gardant des joints réguliers.
 */

export function mulberry32(seed) {
	let a = (Number(seed) || 1) >>> 0;
	return function random() {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function rectPolygon(x0, y0, x1, y1) {
	return [
		[x0, y0],
		[x1, y0],
		[x1, y1],
		[x0, y1]
	];
}

export function polygonArea(points) {
	let area = 0;
	for (let index = 0; index < points.length; index += 1) {
		const current = points[index];
		const next = points[(index + 1) % points.length];
		area += current[0] * next[1] - next[0] * current[1];
	}
	return Math.abs(area / 2);
}

export function polygonAreaCentroid(points) {
	let twiceArea = 0;
	let cx = 0;
	let cy = 0;
	for (let index = 0; index < points.length; index += 1) {
		const current = points[index];
		const next = points[(index + 1) % points.length];
		const cross = current[0] * next[1] - next[0] * current[1];
		twiceArea += cross;
		cx += (current[0] + next[0]) * cross;
		cy += (current[1] + next[1]) * cross;
	}
	if (Math.abs(twiceArea) < 1e-9) {
		let x = 0;
		let y = 0;
		for (const point of points) {
			x += point[0];
			y += point[1];
		}
		const length = points.length || 1;
		return [x / length, y / length];
	}
	return [cx / (3 * twiceArea), cy / (3 * twiceArea)];
}

export function polygonBounds(points) {
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const [x, y] of points) {
		if (x < minX) minX = x;
		if (y < minY) minY = y;
		if (x > maxX) maxX = x;
		if (y > maxY) maxY = y;
	}
	return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function pointInPolygon(points, x, y) {
	let inside = false;
	for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
		const xi = points[i][0];
		const yi = points[i][1];
		const xj = points[j][0];
		const yj = points[j][1];
		const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
		if (intersects) inside = !inside;
	}
	return inside;
}

// Conserve la partie du polygone où a*x + b*y <= c (Sutherland-Hodgman).
function clipHalfPlane(points, a, b, c) {
	if (!points.length) return [];
	const out = [];
	const epsilon = 1e-7;
	for (let index = 0; index < points.length; index += 1) {
		const current = points[index];
		const next = points[(index + 1) % points.length];
		const dc = a * current[0] + b * current[1] - c;
		const dn = a * next[0] + b * next[1] - c;
		const currentInside = dc <= epsilon;
		const nextInside = dn <= epsilon;
		if (currentInside) out.push(current);
		if (currentInside !== nextInside) {
			const t = dc / (dc - dn);
			out.push([
				current[0] + (next[0] - current[0]) * t,
				current[1] + (next[1] - current[1]) * t
			]);
		}
	}
	return out;
}

function clipToRect(points, minX, minY, maxX, maxY) {
	let poly = points;
	poly = clipHalfPlane(poly, -1, 0, -minX);
	if (poly.length < 3) return [];
	poly = clipHalfPlane(poly, 1, 0, maxX);
	if (poly.length < 3) return [];
	poly = clipHalfPlane(poly, 0, -1, -minY);
	if (poly.length < 3) return [];
	return clipHalfPlane(poly, 0, 1, maxY);
}

// Rétracte un polygone convexe de `delta` pixels sur chacune de ses arêtes.
function insetConvexPolygon(points, delta) {
	if (delta <= 0 || points.length < 3) return points;
	const [cx, cy] = polygonAreaCentroid(points);
	let poly = points;
	for (let index = 0; index < points.length; index += 1) {
		const p = points[index];
		const q = points[(index + 1) % points.length];
		const dx = q[0] - p[0];
		const dy = q[1] - p[1];
		const length = Math.hypot(dx, dy);
		if (length < 1e-6) continue;
		let nx = -dy / length;
		let ny = dx / length;
		// Normale orientée vers l'intérieur (le centroïde est du bon côté).
		if ((cx - p[0]) * nx + (cy - p[1]) * ny < 0) {
			nx = -nx;
			ny = -ny;
		}
		// n·(x - p) >= delta  <=>  -n·x <= -(n·p) - delta
		poly = clipHalfPlane(
			poly,
			-nx,
			-ny,
			-(nx * p[0] + ny * p[1]) - delta
		);
		if (poly.length < 3) return [];
	}
	return poly;
}

// Cherche la grille cols×rows la plus proche d'un nombre de cellules cible
// en respectant au mieux le rapport largeur/hauteur de la zone.
function gridShape(count, aspect) {
	const target = Math.max(1, Math.round(count));
	const safeAspect = Math.max(0.05, aspect || 1);
	let best = null;
	const maxCols = Math.max(1, Math.round(target * 2));
	for (let cols = 1; cols <= maxCols; cols += 1) {
		const rows = Math.max(1, Math.round(cols / safeAspect));
		const product = cols * rows;
		const diff = Math.abs(product - target);
		const aspectPenalty = Math.abs(Math.log((cols / rows) / safeAspect));
		const score = diff * 3 + aspectPenalty;
		if (!best || score < best.score) best = { cols, rows, score };
	}
	return best;
}

function gridCandidatePolygons(bbox, count, delta) {
	const { cols, rows } = gridShape(count, bbox.width / bbox.height);
	const cellW = bbox.width / cols;
	const cellH = bbox.height / rows;
	const pad = Math.max(cellW, cellH) * 0.1 + delta * 1.5 + 1;
	const xMax = bbox.x + bbox.width;
	const yMax = bbox.y + bbox.height;
	const polys = [];
	for (let row = 0; row < rows; row += 1) {
		const y0 = row === 0 ? bbox.y - pad : bbox.y + row * cellH;
		const y1 = row === rows - 1 ? yMax + pad : bbox.y + (row + 1) * cellH;
		for (let col = 0; col < cols; col += 1) {
			const x0 = col === 0 ? bbox.x - pad : bbox.x + col * cellW;
			const x1 = col === cols - 1 ? xMax + pad : bbox.x + (col + 1) * cellW;
			polys.push(rectPolygon(x0, y0, x1, y1));
		}
	}
	return polys;
}

function brickCandidatePolygons(bbox, count, delta) {
	// Briques environ 1,8 fois plus larges que hautes.
	const { cols, rows } = gridShape(count, bbox.width / bbox.height / 1.8);
	const brickW = bbox.width / cols;
	const brickH = bbox.height / rows;
	const pad = Math.max(brickW, brickH) * 0.1 + delta * 1.5 + 1;
	const xMax = bbox.x + bbox.width;
	const yMax = bbox.y + bbox.height;
	const polys = [];
	for (let row = 0; row < rows; row += 1) {
		const y0 = row === 0 ? bbox.y - pad : bbox.y + row * brickH;
		const y1 = row === rows - 1 ? yMax + pad : bbox.y + (row + 1) * brickH;
		const offset = row % 2 === 0 ? 0 : brickW / 2;
		let x = bbox.x - offset;
		while (x < xMax - 0.001) {
			const end = x + brickW;
			if (end > bbox.x && x < xMax) {
				const x0 = x <= bbox.x + 0.001 ? bbox.x - pad : x;
				const x1 = end >= xMax - 0.001 ? xMax + pad : end;
				polys.push(rectPolygon(x0, y0, x1, y1));
			}
			x += brickW;
		}
	}
	return polys;
}

function triangleCandidatePolygons(bbox, count, delta) {
	const cells = Math.max(1, Math.round(count / 2));
	const { cols, rows } = gridShape(cells, bbox.width / bbox.height);
	const cellW = bbox.width / cols;
	const cellH = bbox.height / rows;
	const pad = Math.max(cellW, cellH) * 0.1 + delta * 1.5 + 1;
	const xMax = bbox.x + bbox.width;
	const yMax = bbox.y + bbox.height;
	const polys = [];
	for (let row = 0; row < rows; row += 1) {
		const y0 = row === 0 ? bbox.y - pad : bbox.y + row * cellH;
		const y1 = row === rows - 1 ? yMax + pad : bbox.y + (row + 1) * cellH;
		for (let col = 0; col < cols; col += 1) {
			const x0 = col === 0 ? bbox.x - pad : bbox.x + col * cellW;
			const x1 = col === cols - 1 ? xMax + pad : bbox.x + (col + 1) * cellW;
			if ((row + col) % 2 === 0) {
				polys.push([
					[x0, y0],
					[x1, y0],
					[x0, y1]
				]);
				polys.push([
					[x1, y0],
					[x1, y1],
					[x0, y1]
				]);
			} else {
				polys.push([
					[x0, y0],
					[x1, y0],
					[x1, y1]
				]);
				polys.push([
					[x0, y0],
					[x1, y1],
					[x0, y1]
				]);
			}
		}
	}
	return polys;
}

function voronoiCandidatePolygons(bbox, count, jitter, rng) {
	const target = Math.max(2, Math.round(count));
	const aspect = bbox.width / bbox.height;
	const { cols, rows } = gridShape(target, aspect);
	const cellW = bbox.width / cols;
	const cellH = bbox.height / rows;
	const jitterAmount = Math.max(0, Math.min(0.95, Number(jitter) || 0));
	const sites = [];
	for (let row = 0; row < rows; row += 1) {
		for (let col = 0; col < cols; col += 1) {
			const jx = (rng() - 0.5) * jitterAmount * cellW;
			const jy = (rng() - 0.5) * jitterAmount * cellH;
			sites.push([
				Math.max(bbox.x, Math.min(bbox.x + bbox.width, bbox.x + (col + 0.5) * cellW + jx)),
				Math.max(bbox.y, Math.min(bbox.y + bbox.height, bbox.y + (row + 0.5) * cellH + jy))
			]);
		}
	}
	// Ajuste le nombre de sites au nombre demandé (ajout/retrait aléatoire).
	while (sites.length < target) {
		sites.push([
			bbox.x + rng() * bbox.width,
			bbox.y + rng() * bbox.height
		]);
	}
	while (sites.length > target) {
		sites.splice(Math.floor(rng() * sites.length), 1);
	}
	const pad = Math.max(bbox.width, bbox.height) * 1.5 + Math.max(cellW, cellH);
	const domain = rectPolygon(
		bbox.x - pad,
		bbox.y - pad,
		bbox.x + bbox.width + pad,
		bbox.y + bbox.height + pad
	);
	const cells = [];
	for (let i = 0; i < sites.length; i += 1) {
		const [sx, sy] = sites[i];
		let cell = domain.map((point) => [point[0], point[1]]);
		const sLen = sx * sx + sy * sy;
		for (let j = 0; j < sites.length; j += 1) {
			if (i === j) continue;
			const [tx, ty] = sites[j];
			const a = 2 * (tx - sx);
			const b = 2 * (ty - sy);
			const c = tx * tx + ty * ty - sLen;
			cell = clipHalfPlane(cell, a, b, c);
			if (cell.length < 3) break;
		}
		if (cell.length >= 3 && polygonArea(cell) > 0.1) cells.push(cell);
	}
	return cells;
}

/**
 * Découpe une lettre en morceaux de mosaïque.
 * @param {object} options
 * @param {{x:number,y:number,width:number,height:number}} options.bbox Boîte d'encre de la lettre (coordonnées SVG).
 * @param {number} options.count Nombre de morceaux visés pour cette lettre.
 * @param {(polygon:number[][])=>boolean} [options.hasInk] Filtre les cellules sans encre.
 * @returns {{points:number[][],cx:number,cy:number,area:number}[]}
 */
export function createLetterTiles({
	bbox,
	count = 1,
	cutType = 'voronoi',
	gap = 0.06,
	jitter = 0.42,
	seed = 1,
	hasInk = null
} = {}) {
	const width = Math.max(1, Number(bbox?.width) || 1);
	const height = Math.max(1, Number(bbox?.height) || 1);
	const safeBbox = { x: Number(bbox?.x) || 0, y: Number(bbox?.y) || 0, width, height };
	const target = Math.max(1, Math.round(Number(count) || 1));
	const cellSize = Math.sqrt((width * height) / target);
	const gapValue = Math.max(0, Math.min(0.9, Number(gap) || 0));
	const delta = gapValue * cellSize * 0.5;
	const rng = mulberry32(seed);
	let raw = [];
	if (target === 1) {
		const pad = delta + Math.max(width, height) * 0.05 + 1;
		raw = [
			rectPolygon(
				safeBbox.x - pad,
				safeBbox.y - pad,
				safeBbox.x + width + pad,
				safeBbox.y + height + pad
			)
		];
	} else if (cutType === 'grid') {
		raw = gridCandidatePolygons(safeBbox, target, delta);
	} else if (cutType === 'brick') {
		raw = brickCandidatePolygons(safeBbox, target, delta);
	} else if (cutType === 'triangles') {
		raw = triangleCandidatePolygons(safeBbox, target, delta);
	} else {
		raw = voronoiCandidatePolygons(safeBbox, target, jitter, rng);
	}

	const pieces = [];
	const xMax = safeBbox.x + width;
	const yMax = safeBbox.y + height;
	for (const rawPolygon of raw) {
		const inset = insetConvexPolygon(rawPolygon, delta);
		if (inset.length < 3) continue;
		// Les cellules extérieures débordent de la boîte de la lettre après
		// rétractation : on les recadre autour du glyphe pour que chaque morceau
		// (et son centre) reste au contact réel de la lettre.
		const polygon = clipToRect(inset, safeBbox.x - 2, safeBbox.y - 2, xMax + 2, yMax + 2);
		if (polygon.length < 3) continue;
		const area = polygonArea(polygon);
		if (area < 0.05) continue;
		const bounds = polygonBounds(polygon);
		if (
			bounds.maxX < safeBbox.x - 1 ||
			bounds.minX > xMax + 1 ||
			bounds.maxY < safeBbox.y - 1 ||
			bounds.minY > yMax + 1
		) {
			continue;
		}
		if (hasInk && !hasInk(polygon)) continue;
		const [cx, cy] = polygonAreaCentroid(polygon);
		pieces.push({ points: polygon, cx, cy, area });
	}

	if (!pieces.length) {
		const polygon = rectPolygon(safeBbox.x - 2, safeBbox.y - 2, xMax + 2, yMax + 2);
		const [cx, cy] = polygonAreaCentroid(polygon);
		pieces.push({ points: polygon, cx, cy, area: polygonArea(polygon) });
	}
	return pieces;
}
