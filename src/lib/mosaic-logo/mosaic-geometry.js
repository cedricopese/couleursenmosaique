/**
 * Génération géométrique des morceaux de mosaïque du logo (coordonnées SVG).
 * Découpes disponibles : Voronoï (sites sur grille perturbée + découpe par
 * demi-plans), grille régulière, briques décalées et triangles.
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

function polygonCentroid(points) {
	let x = 0;
	let y = 0;
	for (const point of points) {
		x += point[0];
		y += point[1];
	}
	const length = points.length || 1;
	return [x / length, y / length];
}

function polygonArea(points) {
	let area = 0;
	for (let index = 0; index < points.length; index += 1) {
		const current = points[index];
		const next = points[(index + 1) % points.length];
		area += current[0] * next[1] - next[0] * current[1];
	}
	return Math.abs(area / 2);
}

// Conserve la partie du polygone où a*x + b*y <= c (algorithme de Sutherland-Hodgman).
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

function clipToBounds(points, width, height) {
	let polygon = points;
	polygon = clipHalfPlane(polygon, -1, 0, 0); // x >= 0
	polygon = clipHalfPlane(polygon, 1, 0, width); // x <= width
	polygon = clipHalfPlane(polygon, 0, -1, 0); // y >= 0
	polygon = clipHalfPlane(polygon, 0, 1, height); // y <= height
	return polygon;
}

function gridDimensions(count, aspect, minimum = 2) {
	const safeCount = Math.max(2, Math.round(count));
	const cols = Math.max(minimum, Math.round(Math.sqrt(safeCount * aspect)));
	const rows = Math.max(minimum, Math.round(safeCount / cols));
	return { cols, rows };
}

function rectPolygon(x0, y0, x1, y1) {
	return [
		[x0, y0],
		[x1, y0],
		[x1, y1],
		[x0, y1]
	];
}

function voronoiRawPolygons(width, height, pieceCount, jitter, rng) {
	const aspect = width / Math.max(1, height);
	const { cols, rows } = gridDimensions(pieceCount, aspect, 2);
	const cellWidth = width / cols;
	const cellHeight = height / rows;
	const sites = [];
	const jitterAmount = Math.max(0, Math.min(0.95, jitter));
	for (let row = 0; row < rows; row += 1) {
		for (let col = 0; col < cols; col += 1) {
			const jx = (rng() - 0.5) * jitterAmount * cellWidth;
			const jy = (rng() - 0.5) * jitterAmount * cellHeight;
			sites.push([
				Math.max(0, Math.min(width, (col + 0.5) * cellWidth + jx)),
				Math.max(0, Math.min(height, (row + 0.5) * cellHeight + jy))
			]);
		}
	}
	const polygons = [];
	for (let i = 0; i < sites.length; i += 1) {
		const [sx, sy] = sites[i];
		let cell = [
			[0, 0],
			[width, 0],
			[width, height],
			[0, height]
		];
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
		if (cell.length >= 3 && polygonArea(cell) > 0.25) polygons.push(cell);
	}
	return polygons;
}

function gridRawPolygons(width, height, pieceCount) {
	const aspect = width / Math.max(1, height);
	const { cols, rows } = gridDimensions(pieceCount, aspect, 2);
	const polygons = [];
	const cellWidth = width / cols;
	const cellHeight = height / rows;
	for (let row = 0; row < rows; row += 1) {
		for (let col = 0; col < cols; col += 1) {
			polygons.push(
				rectPolygon(
					col * cellWidth,
					row * cellHeight,
					(col + 1) * cellWidth,
					(row + 1) * cellHeight
				)
			);
		}
	}
	return polygons;
}

function brickRawPolygons(width, height, pieceCount) {
	const aspect = width / Math.max(1, height);
	const { cols, rows } = gridDimensions(pieceCount, aspect, 2);
	const brickWidth = width / cols;
	const brickHeight = height / rows;
	const polygons = [];
	for (let row = 0; row < rows; row += 1) {
		const offset = row % 2 === 0 ? 0 : brickWidth / 2;
		for (let x = -offset; x < width; x += brickWidth) {
			const polygon = clipToBounds(
				rectPolygon(x, row * brickHeight, x + brickWidth, (row + 1) * brickHeight),
				width,
				height
			);
			if (polygon.length >= 3 && polygonArea(polygon) > 0.25) polygons.push(polygon);
		}
	}
	return polygons;
}

function triangleRawPolygons(width, height, pieceCount) {
	const aspect = width / Math.max(1, height);
	const cells = Math.max(2, Math.round(pieceCount / 2));
	const { cols, rows } = gridDimensions(cells, aspect, 2);
	const cellWidth = width / cols;
	const cellHeight = height / rows;
	const polygons = [];
	for (let row = 0; row < rows; row += 1) {
		for (let col = 0; col < cols; col += 1) {
			const x0 = col * cellWidth;
			const y0 = row * cellHeight;
			const x1 = x0 + cellWidth;
			const y1 = y0 + cellHeight;
			if ((row + col) % 2 === 0) {
				polygons.push([
					[x0, y0],
					[x1, y0],
					[x0, y1]
				]);
				polygons.push([
					[x1, y0],
					[x1, y1],
					[x0, y1]
				]);
			} else {
				polygons.push([
					[x0, y0],
					[x1, y0],
					[x1, y1]
				]);
				polygons.push([
					[x0, y0],
					[x1, y1],
					[x0, y1]
				]);
			}
		}
	}
	return polygons;
}

export function createMosaicPieces({
	width,
	height,
	cutType = 'voronoi',
	pieceCount = 90,
	gap = 0.06,
	jitter = 0.42,
	seed = 7
} = {}) {
	const safeWidth = Math.max(1, Number(width) || 1);
	const safeHeight = Math.max(1, Number(height) || 1);
	const rng = mulberry32(seed);
	let raw = [];
	if (cutType === 'grid') raw = gridRawPolygons(safeWidth, safeHeight, pieceCount);
	else if (cutType === 'brick') raw = brickRawPolygons(safeWidth, safeHeight, pieceCount);
	else if (cutType === 'triangles') raw = triangleRawPolygons(safeWidth, safeHeight, pieceCount);
	else raw = voronoiRawPolygons(safeWidth, safeHeight, pieceCount, jitter, rng);

	const shrink = Math.max(0.05, 1 - Math.max(0, Math.min(0.8, Number(gap) || 0)));
	const pieces = [];
	for (let index = 0; index < raw.length; index += 1) {
		const polygon = raw[index];
		if (!Array.isArray(polygon) || polygon.length < 3) continue;
		if (polygonArea(polygon) < 0.25) continue;
		const [cx, cy] = polygonCentroid(polygon);
		const points = polygon.map(([x, y]) => [cx + (x - cx) * shrink, cy + (y - cy) * shrink]);
		pieces.push({
			id: pieces.length,
			points,
			pointsAttr: points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' '),
			cx,
			cy,
			area: polygonArea(points)
		});
	}
	return pieces;
}
