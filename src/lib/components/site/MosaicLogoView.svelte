<script>
	import { onMount, onDestroy, tick, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import gsap from 'gsap';
	import { resolveColorValue } from '$lib/edit/editor.svelte.js';
	import { HARMONY_OFFSETS, harmonyBaseHsla } from '$lib/edit/harmony.js';
	import { hslToRgb, hslaToHex, normalizeHsla } from '$lib/edit/color.js';
	import { resolveMosaicLogoConfig } from '$lib/mosaic-logo/mosaic-logo-config.js';
	import {
		createLetterTiles,
		mulberry32,
		pointInPolygon
	} from '$lib/mosaic-logo/mosaic-geometry.js';
	import {
		measureMosaicLogo,
		polygonHasGlyphInk
	} from '$lib/mosaic-logo/mosaic-logo-measure.js';
	import { mosaicLogoView, closeMosaicLogoView } from '$lib/mosaic-logo/mosaic-logo-view.svelte.js';
	import { setRollyPaused } from '$lib/scroll/rolly-store.js';

	let { site = null } = $props();

	const identity = $derived(site?.identity || {});
	const theme = $derived(site?.theme || {});
	const config = $derived(resolveMosaicLogoConfig(theme));
	const logoLines = $derived(
		[identity.logo_line1 || '', identity.logo_line2 || '']
			.map((line) => String(line).trim())
			.filter(Boolean)
	);

	let viewportMobile = $state(false);
	let viewport = $state({ width: 0, height: 0 });
	const logoSize = $derived(
		Math.max(
			20,
			Number(viewportMobile ? config.logo_size_mobile : config.logo_size) ||
				(viewportMobile ? 170 : 340)
		)
	);
	const background = $derived(
		resolveColorValue(theme, config.background_color, '#f4efe7') || '#f4efe7'
	);

	// Seuls les réglages qui modifient la géométrie, les couleurs ou la taille
	// affichée reconstruisent les morceaux ; l'assemblage et le survol sont lus
	// en direct sans rejouer la dispersion.
	const buildSignature = $derived(
		JSON.stringify({
			lines: logoLines,
			size: logoSize,
			viewport_width: viewport.width,
			viewport_height: viewport.height,
			cut_type: config.cut_type,
			piece_count: config.piece_count,
			voronoi_jitter: config.voronoi_jitter,
			piece_gap: config.piece_gap,
			seed: config.seed,
			color_mode: config.color_mode,
			base_color: config.base_color,
			base_resolved: resolveColorValue(theme, config.base_color, ''),
			harmony: config.harmony,
			color_count: config.color_count,
			custom_color_1: config.custom_color_1,
			custom_color_2: config.custom_color_2,
			custom_color_3: config.custom_color_3,
			custom_color_4: config.custom_color_4,
			theme_colors: theme?.theme_colors || null
		})
	);

	const hoverKey = $derived(
		JSON.stringify({
			enabled: config.hover_enabled,
			radius: config.hover_radius,
			distance: config.hover_distance,
			rotation: config.hover_rotation,
			scale: config.hover_scale,
			duration: config.hover_duration
		})
	);

	let viewBox = $state({ width: 1, height: 1 });
	let canvasPixels = $state({ width: 1, height: 1 });
	let canvasEl = $state(null);

	let disposed = false;
	let buildSeq = 0;
	let runtimePieces = [];
	let runtimeLetterNeighbors = new Map();
	let renderRes = 1;
	let renderFitCss = 1;
	let renderOffsetCssX = 0;
	let renderOffsetCssY = 0;
	let renderOffsetDeviceX = 0;
	let renderOffsetDeviceY = 0;
	let timeline = null;
	let timelineActive = false;
	let rafId = 0;
	let lastFrameTime = 0;
	let pointerFrame = 0;
	let lastPointer = null;
	let lastPointSvg = null;
	let pointerMapper = null;
	let pxToSvg = 1;
	let hoverCfg = null;
	let hoverReady = false;
	let lastPlayVersion = -1;
	let builtSignature = null;
	let pendingTimer = 0;
	let pendingSnapshot = null;
	let lastHoverKey = null;
	let viewportCleanup = null;

	function clamp(value, min, max) {
		return Math.max(min, Math.min(max, value));
	}

	function buildPalette(themeValue, cfg, rng) {
		if (cfg.color_mode === 'custom') {
			return [
				cfg.custom_color_1,
				cfg.custom_color_2,
				cfg.custom_color_3,
				cfg.custom_color_4
			]
				.map((color) => resolveColorValue(themeValue, color, color))
				.filter(Boolean);
		}
		if (cfg.color_mode === 'theme') {
			const themeColors = Array.isArray(themeValue?.theme_colors)
				? themeValue.theme_colors
						.map((item) => resolveColorValue(themeValue, item?.value, ''))
						.filter(Boolean)
				: [];
			if (themeColors.length) return themeColors;
		}
		const base = harmonyBaseHsla(themeValue, { base_color: cfg.base_color });
		const offsets = HARMONY_OFFSETS[cfg.harmony] || HARMONY_OFFSETS.analogous;
		const count = clamp(Math.round(Number(cfg.color_count) || 6), 2, 12);
		const palette = [];
		for (let index = 0; index < count; index += 1) {
			const offset = offsets[index % offsets.length] || 0;
			const hue = (((base.h + offset + (rng() * 14 - 7)) % 360) + 360) % 360;
			const sat = clamp((base.s + (rng() * 14 - 7)) / 100, 0.3, 1);
			const light = clamp((base.l + (rng() * 16 - 8)) / 100, 0.24, 0.82);
			const alpha = base.a ?? 1;
			if (alpha < 0.995) {
				palette.push(
					hslaToHex({ ...normalizeHsla({ h: hue, s: sat * 100, l: light * 100, a: alpha }) })
				);
			} else {
				const rgb = hslToRgb(hue, sat * 100, light * 100);
				palette.push(
					`#${[rgb.r, rgb.g, rgb.b]
						.map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
						.join('')}`
				);
			}
		}
		return palette.length ? palette : ['#e4572e'];
	}

	function allocateCounts(letterCount, total, weights) {
		const counts = new Array(letterCount).fill(1);
		const remaining = Math.max(0, total - letterCount);
		if (!remaining) return counts;
		const sum = weights.reduce((acc, value) => acc + value, 0) || letterCount;
		const raw = weights.map((weight) => (weight / sum) * remaining);
		const floors = raw.map((value) => Math.floor(value));
		let used = 0;
		for (let index = 0; index < letterCount; index += 1) {
			counts[index] += floors[index];
			used += floors[index];
		}
		const left = remaining - used;
		const remainders = raw
			.map((value, index) => ({ index, fraction: value - floors[index] }))
			.sort((a, b) => b.fraction - a.fraction);
		let cursor = 0;
		let toDistribute = left;
		while (toDistribute > 0) {
			counts[remainders[cursor % letterCount].index] += 1;
			cursor += 1;
			toDistribute -= 1;
		}
		return counts;
	}

	function pointToPolygonDistance(points, px, py) {
		if (pointInPolygon(points, px, py)) return 0;
		let minSq = Infinity;
		for (let index = 0; index < points.length; index += 1) {
			const current = points[index];
			const next = points[(index + 1) % points.length];
			const dx = next[0] - current[0];
			const dy = next[1] - current[1];
			const lengthSq = dx * dx + dy * dy;
			let t = lengthSq > 0 ? ((px - current[0]) * dx + (py - current[1]) * dy) / lengthSq : 0;
			if (t < 0) t = 0;
			else if (t > 1) t = 1;
			const qx = current[0] + dx * t;
			const qy = current[1] + dy * t;
			const ddx = px - qx;
			const ddy = py - qy;
			const distSq = ddx * ddx + ddy * ddy;
			if (distSq < minSq) minSq = distSq;
		}
		return Math.sqrt(minSq);
	}

	function updatePointerMapping() {
		if (!canvasEl) {
			pointerMapper = null;
			pxToSvg = 1;
			return;
		}
		const rect = canvasEl.getBoundingClientRect();
		if (!rect.width || !rect.height) {
			pointerMapper = null;
			pxToSvg = 1;
			return;
		}
		const scale = renderFitCss > 0.0001 ? 1 / renderFitCss : 1;
		pointerMapper = {
			left: rect.left + renderOffsetCssX,
			top: rect.top + renderOffsetCssY,
			sx: scale,
			sy: scale
		};
		pxToSvg = scale;
	}

	function cancelPendingBuild() {
		if (pendingTimer) {
			clearTimeout(pendingTimer);
			pendingTimer = 0;
		}
		pendingSnapshot = null;
	}

	function resetMotion() {
		if (timeline) {
			timeline.kill();
			timeline = null;
		}
		timelineActive = false;
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
		lastFrameTime = 0;
		if (pointerFrame) {
			cancelAnimationFrame(pointerFrame);
			pointerFrame = 0;
		}
		hoverCfg = null;
		hoverReady = false;
		lastPointer = null;
		lastPointSvg = null;
		pointerMapper = null;
		pxToSvg = 1;
	}

	function resetHoverGoals() {
		let changed = false;
		for (const piece of runtimePieces) {
			const goal = piece.goal;
			if (goal.x || goal.y || goal.r || goal.s !== 1) {
				goal.x = 0;
				goal.y = 0;
				goal.r = 0;
				goal.s = 1;
				changed = true;
			}
		}
		return changed;
	}

	function renderCanvas() {
		const canvas = canvasEl;
		if (!canvas) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const width = canvas.width;
		const height = canvas.height;
		if (!width || !height) return;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = 1;
		ctx.clearRect(0, 0, width, height);
		const res = renderRes;
		const toRad = Math.PI / 180;
		for (let index = 0; index < runtimePieces.length; index += 1) {
			const piece = runtimePieces[index];
			const sprite = piece.sprite;
			const anim = piece.anim;
			const hover = piece.hover;
			if (!sprite || anim.opacity <= 0.001) continue;
			const scale = anim.scale * hover.s;
			if (scale <= 0.001) continue;
			const tx = renderOffsetDeviceX + (piece.cx + anim.x + hover.x) * res;
			const ty = renderOffsetDeviceY + (piece.cy + anim.y + hover.y) * res;
			const rotation = (anim.rotation + hover.r) * toRad;
			ctx.save();
			ctx.globalAlpha = anim.opacity > 1 ? 1 : anim.opacity < 0 ? 0 : anim.opacity;
			ctx.translate(tx, ty);
			if (rotation) ctx.rotate(rotation);
			const factor = scale * res;
			ctx.scale(factor, factor);
			ctx.drawImage(sprite.canvas, sprite.dx, sprite.dy, sprite.dw, sprite.dh);
			ctx.restore();
		}
	}

	function stepHover(dt) {
		if (!hoverReady) return { changed: false, moving: false };
		const duration = Math.max(0.04, (Number(hoverCfg?.hover_duration) || 450) / 1000);
		const rate = 1 - Math.exp(-dt / Math.max(0.012, duration / 4));
		let changed = false;
		let moving = false;
		for (let index = 0; index < runtimePieces.length; index += 1) {
			const piece = runtimePieces[index];
			const hover = piece.hover;
			const goal = piece.goal;
			const dx = goal.x - hover.x;
			const dy = goal.y - hover.y;
			const dr = goal.r - hover.r;
			const ds = goal.s - hover.s;
			if (
				Math.abs(dx) < 0.01 &&
				Math.abs(dy) < 0.01 &&
				Math.abs(dr) < 0.02 &&
				Math.abs(ds) < 0.0005
			) {
				if (dx || dy || dr || ds) {
					hover.x = goal.x;
					hover.y = goal.y;
					hover.r = goal.r;
					hover.s = goal.s;
					changed = true;
				}
				continue;
			}
			hover.x += dx * rate;
			hover.y += dy * rate;
			hover.r += dr * rate;
			hover.s += ds * rate;
			changed = true;
			moving = true;
		}
		return { changed, moving };
	}

	function renderFrame(now) {
		rafId = 0;
		const dt = lastFrameTime
			? Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000))
			: 1 / 60;
		lastFrameTime = now;
		const hoverState = stepHover(dt);
		if (timelineActive || hoverState.changed) renderCanvas();
		if (timelineActive || hoverState.moving) {
			rafId = requestAnimationFrame(renderFrame);
		} else {
			lastFrameTime = 0;
		}
	}

	function startRenderLoop() {
		if (rafId) return;
		if (!lastFrameTime) lastFrameTime = performance.now();
		rafId = requestAnimationFrame(renderFrame);
	}

	function createSprite(piece, fontFamily, fontWeight, spriteScale, fontSize) {
		const points = piece.localPoints;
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
		const pad = 2;
		const width = Math.max(2, Math.ceil((maxX - minX) * spriteScale) + pad * 2);
		const height = Math.max(2, Math.ceil((maxY - minY) * spriteScale) + pad * 2);
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext('2d');
		if (!ctx) return null;
		const mapX = (x) => (x - minX) * spriteScale + pad;
		const mapY = (y) => (y - minY) * spriteScale + pad;
		ctx.beginPath();
		for (let index = 0; index < points.length; index += 1) {
			const px = mapX(points[index][0]);
			const py = mapY(points[index][1]);
			if (index === 0) ctx.moveTo(px, py);
			else ctx.lineTo(px, py);
		}
		ctx.closePath();
		ctx.clip();
		ctx.font = `${fontWeight} ${fontSize * spriteScale}px ${fontFamily}`;
		ctx.textBaseline = 'alphabetic';
		ctx.fillStyle = piece.color;
		ctx.fillText(piece.char, mapX(piece.localX), mapY(piece.localY));
		return {
			canvas,
			dx: minX - pad / spriteScale,
			dy: minY - pad / spriteScale,
			dw: width / spriteScale,
			dh: height / spriteScale
		};
	}

	function setAssembled(list) {
		for (const piece of list) {
			piece.anim.x = 0;
			piece.anim.y = 0;
			piece.anim.rotation = 0;
			piece.anim.scale = 1;
			piece.anim.opacity = 1;
			piece.hover.x = 0;
			piece.hover.y = 0;
			piece.hover.r = 0;
			piece.hover.s = 1;
			piece.goal.x = 0;
			piece.goal.y = 0;
			piece.goal.r = 0;
			piece.goal.s = 1;
		}
		hoverReady = true;
		hoverCfg = resolveMosaicLogoConfig(theme);
		renderCanvas();
	}

	function computeScatterTargets(cfg, list, orderMode = 'random') {
		const centerX = viewBox.width / 2;
		const centerY = viewBox.height / 2;
		const seed = Math.round(Number(cfg.seed) || 7);
		const rng = mulberry32(((seed * 2654435761) ^ 101) >>> 0);
		const scatterDistance = Math.max(0, Number(cfg.scatter_distance) || 0);
		const scatterRotation = Math.max(0, Number(cfg.scatter_rotation) || 0);
		const scatterScale = Math.max(0.05, Number(cfg.scatter_scale) || 0.35);
		return list.map((piece) => {
			const dx = piece.cx - centerX;
			const dy = piece.cy - centerY;
			const radial = Math.hypot(dx, dy);
			const angle =
				(radial < 1 ? rng() * Math.PI * 2 : Math.atan2(dy, dx)) + (rng() - 0.5) * 0.55;
			const distance = scatterDistance * (0.55 + rng() * 0.75);
			let orderValue;
			if (orderMode === 'center') orderValue = radial;
			else if (orderMode === 'edges') orderValue = -radial;
			else if (orderMode === 'bottom') orderValue = -piece.cy;
			else if (orderMode === 'top') orderValue = piece.cy;
			else if (orderMode === 'left') orderValue = piece.cx;
			else if (orderMode === 'right') orderValue = -piece.cx;
			else orderValue = rng();
			if (orderMode !== 'random') orderValue += (rng() - 0.5) * 0.5;
			return {
				startX: Math.cos(angle) * distance,
				startY: Math.sin(angle) * distance,
				startRotation: (rng() * 2 - 1) * scatterRotation,
				startScale: Math.max(0.05, scatterScale * (0.85 + rng() * 0.3)),
				orderValue
			};
		});
	}

	function resetPieceMotion(list, opacity = 1) {
		for (const piece of list) {
			piece.anim.x = 0;
			piece.anim.y = 0;
			piece.anim.rotation = 0;
			piece.anim.scale = 1;
			piece.anim.opacity = opacity;
			piece.hover.x = 0;
			piece.hover.y = 0;
			piece.hover.r = 0;
			piece.hover.s = 1;
			piece.goal.x = 0;
			piece.goal.y = 0;
			piece.goal.r = 0;
			piece.goal.s = 1;
		}
	}

	function finishPlayback(seq, list) {
		if (seq !== buildSeq || disposed) return;
		timeline = null;
		timelineActive = false;
		resetPieceMotion(list, 1);
		hoverReady = true;
		hoverCfg = resolveMosaicLogoConfig(theme);
		renderCanvas();
	}

	function playAssembly(seq, cfg, list) {
		if (!list.length) return;
		const prepared = computeScatterTargets(cfg, list, cfg.assemble_order);
		const ranks = new Array(list.length);
		const sorted = prepared
			.map((_, index) => index)
			.sort((a, b) => prepared[a].orderValue - prepared[b].orderValue);
		sorted.forEach((pieceIndex, rank) => {
			ranks[pieceIndex] = rank;
		});
		const startDelay = Math.max(0, (Number(cfg.start_delay) || 0) / 1000);
		const stagger = Math.max(0, (Number(cfg.assemble_stagger) || 0) / 1000);
		const duration = Math.max(0.05, (Number(cfg.assemble_duration) || 900) / 1000);
		const startOpacity = clamp(Number(cfg.start_opacity) || 0, 0, 1);
		const ease = cfg.assemble_ease || 'back.out(1.7)';

		resetPieceMotion(list, 1);
		for (let index = 0; index < list.length; index += 1) {
			const piece = list[index];
			const start = prepared[index];
			piece.anim.x = start.startX;
			piece.anim.y = start.startY;
			piece.anim.rotation = start.startRotation;
			piece.anim.scale = start.startScale;
			piece.anim.opacity = startOpacity;
		}
		timelineActive = true;
		timeline = gsap.timeline({
			onComplete: () => finishPlayback(seq, list)
		});
		for (let index = 0; index < list.length; index += 1) {
			const delay = startDelay + (ranks[index] || 0) * stagger;
			timeline.to(
				list[index].anim,
				{ x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration, ease },
				delay
			);
		}
		renderCanvas();
		startRenderLoop();
	}

	// Battement de cœur : le logo assemblé se disperse d'un coup comme un feu
	// d'artifice (élastique), marque un léger délai, puis tous les morceaux
	// reviennent se rassembler (élastique).
	function playHeartbeat(seq, cfg, list) {
		if (!list.length) return;
		const prepared = computeScatterTargets(cfg, list, 'random');
		const startDelay = Math.max(0, (Number(cfg.start_delay) || 0) / 1000);
		const explodeDuration = Math.max(0.08, (Number(cfg.explode_duration) || 750) / 1000);
		const explodeEase = cfg.explode_ease || 'elastic.out(1, 0.55)';
		const hold = Math.max(0, (Number(cfg.heartbeat_hold) || 0) / 1000);
		const returnDuration = Math.max(
			0.08,
			(Number(cfg.heartbeat_return_duration) || 900) / 1000
		);
		const returnEase = cfg.heartbeat_return_ease || 'elastic.out(1, 0.65)';
		const beats = clamp(Math.round(Number(cfg.heartbeat_beats) || 1), 1, 10);

		resetPieceMotion(list, 1);
		timelineActive = true;
		timeline = gsap.timeline({
			onComplete: () => finishPlayback(seq, list)
		});
		let cursor = startDelay;
		for (let beat = 0; beat < beats; beat += 1) {
			for (let index = 0; index < list.length; index += 1) {
				const target = prepared[index];
				timeline.to(
					list[index].anim,
					{
						x: target.startX,
						y: target.startY,
						rotation: target.startRotation,
						scale: target.startScale,
						opacity: 1,
						duration: explodeDuration,
						ease: explodeEase
					},
					cursor
				);
			}
			cursor += explodeDuration + hold;
			for (let index = 0; index < list.length; index += 1) {
				timeline.to(
					list[index].anim,
					{
						x: 0,
						y: 0,
						rotation: 0,
						scale: 1,
						opacity: 1,
						duration: returnDuration,
						ease: returnEase
					},
					cursor
				);
			}
			cursor += returnDuration;
			if (beat < beats - 1) cursor += hold;
		}
		renderCanvas();
		startRenderLoop();
	}

	function playIntroAnimation(seq, cfg, list) {
		if ((cfg.animation_type || 'heartbeat') === 'assembly') {
			playAssembly(seq, cfg, list);
		} else {
			playHeartbeat(seq, cfg, list);
		}
	}

	async function startBuild(snapshot, play) {
		const seq = ++buildSeq;
		resetMotion();
		try {
			await document.fonts?.ready;
		} catch {
			// police indisponible : mesure avec la police de repli
		}
		if (seq !== buildSeq || !mosaicLogoView.active || disposed) return;

		const cfg = snapshot.cfg;
		const lines = snapshot.lines.length ? snapshot.lines : ['Couleurs En Mosaïque'];
		const measured = measureMosaicLogo(lines, snapshot.size);
		if (!measured.letters.length) {
			runtimePieces = [];
			return;
		}

		const paletteRng = mulberry32(((Number(cfg.seed) || 1) * 7919 + 17) >>> 0);
		const palette = buildPalette(snapshot.themeValue, cfg, paletteRng);
		const totalTarget = Math.max(8, Math.round(Number(cfg.piece_count) || 90));
		const effectiveTotal = Math.max(totalTarget, measured.letters.length);
		const weights = measured.letters.map((letter) =>
			Math.max(4, letter.bbox.width * letter.bbox.height)
		);
		const counts = allocateCounts(measured.letters.length, effectiveTotal, weights);
		const baseSeed = Math.round(Number(cfg.seed) || 7);
		// Lettres voisines : précédente / suivante sur la même ligne (le champ
		// magnétique peut ainsi traverser les espaces entre mots).
		const letterNeighbors = new Map();
		const lineBuckets = new Map();
		for (const letter of measured.letters) {
			if (!lineBuckets.has(letter.lineIndex)) lineBuckets.set(letter.lineIndex, []);
			lineBuckets.get(letter.lineIndex).push(letter);
		}
		for (const lineLetters of lineBuckets.values()) {
			lineLetters.forEach((letter, index) => {
				const set = new Set([letter.id]);
				const prev = lineLetters[index - 1];
				const next = lineLetters[index + 1];
				if (prev) set.add(prev.id);
				if (next) set.add(next.id);
				letterNeighbors.set(letter.id, set);
			});
		}
		const nextPieces = [];
		let pieceIndex = 0;
		for (let letterIndex = 0; letterIndex < measured.letters.length; letterIndex += 1) {
			const letter = measured.letters[letterIndex];
			const letterSeed = ((baseSeed * 7919 + letterIndex * 131 + 17) >>> 0) || 1;
			const hasInk = letter.mask
				? (polygon) =>
						polygonHasGlyphInk(polygon, letter.bbox, letter.mask, pointInPolygon)
				: null;
			const tiles = createLetterTiles({
				bbox: letter.bbox,
				count: counts[letterIndex],
				cutType: cfg.cut_type,
				gap: cfg.piece_gap,
				jitter: cfg.voronoi_jitter,
				seed: letterSeed,
				hasInk
			});
			for (const tile of tiles) {
				nextPieces.push({
					cx: tile.cx,
					cy: tile.cy,
					letterId: letter.id,
					char: letter.char,
					localX: letter.charX - tile.cx,
					localY: letter.baselineY - tile.cy,
					localPoints: tile.points.map(([x, y]) => [x - tile.cx, y - tile.cy]),
					color: palette[0] || '#888888',
					hoverSign: ((pieceIndex * 7 + baseSeed) & 1) === 0 ? -1 : 1
				});
				pieceIndex += 1;
			}
		}

		// Répartition équilibrée des couleurs de la palette.
		const colorRng = mulberry32(((baseSeed * 104729 + 31) >>> 0) || 1);
		const order = nextPieces.map((_, index) => index);
		for (let index = order.length - 1; index > 0; index -= 1) {
			const swap = Math.floor(colorRng() * (index + 1));
			const temp = order[index];
			order[index] = order[swap];
			order[swap] = temp;
		}
		order.forEach((colorIndex, index) => {
			nextPieces[index].color = palette[colorIndex % palette.length] || '#888888';
		});

		const vw = measured.viewBox.width;
		const vh = measured.viewBox.height;
		const viewportW = snapshot.viewportWidth || window.innerWidth || 1440;
		const viewportH = snapshot.viewportHeight || window.innerHeight || 900;
		const availableW = Math.max(80, viewportW - 64);
		const availableH = Math.max(80, viewportH - 64);
		// Le canvas occupe toute la surface disponible de l'écran : le logo garde
		// sa taille (marges de 32 px) mais les morceaux peuvent se disperser
		// dans tout le viewport sans être rognés par la boîte du logo.
		const fit = Math.min(1, availableW / vw, availableH / vh);
		const cssWidth = Math.max(1, viewportW);
		const cssHeight = Math.max(1, viewportH);
		const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
		const pixelWidth = Math.max(2, Math.round(cssWidth * dpr));
		const pixelHeight = Math.max(2, Math.round(cssHeight * dpr));
		const resolution = fit * dpr;
		const offsetCssX = (cssWidth - vw * fit) / 2;
		const offsetCssY = (cssHeight - vh * fit) / 2;
		const spriteScale = Math.min(2.5, Math.max(0.35, resolution * 1.25));

		for (const piece of nextPieces) {
			piece.sprite = createSprite(
				piece,
				measured.fontFamily,
				measured.fontWeight,
				spriteScale,
				snapshot.size
			);
			delete piece.localX;
			delete piece.localY;
			delete piece.char;
			piece.anim = { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1 };
			piece.hover = { x: 0, y: 0, r: 0, s: 1 };
			piece.goal = { x: 0, y: 0, r: 0, s: 1 };
		}

		renderRes = resolution;
		renderFitCss = fit;
		renderOffsetCssX = offsetCssX;
		renderOffsetCssY = offsetCssY;
		renderOffsetDeviceX = offsetCssX * dpr;
		renderOffsetDeviceY = offsetCssY * dpr;
		viewBox = measured.viewBox;
		if (canvasPixels.width !== pixelWidth || canvasPixels.height !== pixelHeight) {
			canvasPixels = { width: pixelWidth, height: pixelHeight };
		}
		runtimePieces = nextPieces;
		runtimeLetterNeighbors = letterNeighbors;
		builtSignature = snapshot.sig;
		await tick();
		if (seq !== buildSeq || !mosaicLogoView.active || disposed) return;
		updatePointerMapping();
		if (play) playIntroAnimation(seq, cfg, runtimePieces);
		else setAssembled(runtimePieces);
	}

	function scheduleRestBuild(snapshot) {
		pendingSnapshot = snapshot;
		if (pendingTimer) clearTimeout(pendingTimer);
		pendingTimer = window.setTimeout(() => {
			pendingTimer = 0;
			const next = pendingSnapshot;
			pendingSnapshot = null;
			if (!next || disposed || !mosaicLogoView.active) return;
			if (builtSignature === next.sig && runtimePieces.length) return;
			void startBuild(next, false);
		}, 70);
	}

	function clientToSvgPoint(clientX, clientY) {
		if (!pointerMapper) updatePointerMapping();
		const m = pointerMapper;
		if (!m) return null;
		return {
			x: (clientX - m.left) * m.sx,
			y: (clientY - m.top) * m.sy
		};
	}

	function applyPointer(point) {
		if (!hoverReady || !hoverCfg || hoverCfg.hover_enabled === false || !runtimePieces.length) {
			return;
		}
		// Réglages de survol exprimés en pixels d'écran, convertis dans les unités
		// du viewBox pour un ressenti identique quelle que soit la taille affichée.
		const radius = Math.max(1, Number(hoverCfg.hover_radius) || 130) * pxToSvg;
		const maxDistance = Math.max(0, Number(hoverCfg.hover_distance) || 0) * pxToSvg;
		const maxRotation = Math.max(0, Number(hoverCfg.hover_rotation) || 0);
		const maxScale = Math.max(0.5, Number(hoverCfg.hover_scale) || 1);

		// Aimant répulsif : la force dépend de la distance réelle du pointeur au
		// contour de chaque morceau (0 dans un morceau, continue dans les joints
		// et les espaces vides), sans test de collision ponctuel.
		const distances = new Float32Array(runtimePieces.length);
		let nearestIndex = -1;
		let nearestDistance = Infinity;
		for (let index = 0; index < runtimePieces.length; index += 1) {
			const piece = runtimePieces[index];
			const distance = pointToPolygonDistance(
				piece.localPoints,
				point.x - piece.cx,
				point.y - piece.cy
			);
			distances[index] = distance;
			if (distance < nearestDistance) {
				nearestDistance = distance;
				nearestIndex = index;
			}
		}
		const inRange = nearestIndex >= 0 && nearestDistance <= radius;
		const allowedLetters = inRange
			? runtimeLetterNeighbors.get(runtimePieces[nearestIndex].letterId) ||
				new Set([runtimePieces[nearestIndex].letterId])
			: null;

		let changed = false;
		for (let index = 0; index < runtimePieces.length; index += 1) {
			const piece = runtimePieces[index];
			const distance = distances[index];
			let targetX = 0;
			let targetY = 0;
			let targetRotation = 0;
			let targetScale = 1;
			if (allowedLetters && distance <= radius && allowedLetters.has(piece.letterId)) {
				const falloff = clamp(1 - distance / radius, 0, 1);
				const strength = falloff * falloff * (3 - 2 * falloff);
				const dx = piece.cx - point.x;
				const dy = piece.cy - point.y;
				const length = Math.hypot(dx, dy);
				const nx = length > 0.0001 ? dx / length : 0;
				const ny = length > 0.0001 ? dy / length : 0;
				targetX = nx * maxDistance * strength;
				targetY = ny * maxDistance * strength;
				targetRotation = piece.hoverSign * maxRotation * strength;
				targetScale = 1 + (maxScale - 1) * strength;
			}
			const goal = piece.goal;
			if (
				Math.abs(goal.x - targetX) > 0.01 ||
				Math.abs(goal.y - targetY) > 0.01 ||
				Math.abs(goal.r - targetRotation) > 0.01 ||
				Math.abs(goal.s - targetScale) > 0.0005
			) {
				goal.x = targetX;
				goal.y = targetY;
				goal.r = targetRotation;
				goal.s = targetScale;
				changed = true;
			}
		}
		if (changed) startRenderLoop();
	}

	function onPointerMove(event) {
		if (!hoverReady || !hoverCfg?.hover_enabled) return;
		lastPointer = { x: event.clientX, y: event.clientY };
		if (pointerFrame) return;
		pointerFrame = requestAnimationFrame(() => {
			pointerFrame = 0;
			if (!lastPointer) return;
			const point = clientToSvgPoint(lastPointer.x, lastPointer.y);
			if (!point) return;
			lastPointSvg = point;
			applyPointer(point);
		});
	}

	function onPointerLeave() {
		lastPointer = null;
		lastPointSvg = null;
		if (pointerFrame) {
			cancelAnimationFrame(pointerFrame);
			pointerFrame = 0;
		}
		if (resetHoverGoals()) startRenderLoop();
	}

	// Reconstruit les morceaux quand la géométrie, les couleurs ou la taille
	// changent ; la dispersion n'est rejouée qu'à l'ouverture ou via « Rejouer ».
	$effect(() => {
		if (!browser) return;
		const active = mosaicLogoView.active;
		const version = mosaicLogoView.version;
		const sig = buildSignature;
		if (!active) {
			untrack(() => {
				buildSeq += 1;
				cancelPendingBuild();
				resetMotion();
				runtimePieces = [];
				runtimeLetterNeighbors = new Map();
				builtSignature = null;
				lastPlayVersion = -1;
				lastHoverKey = null;
			});
			return;
		}
		untrack(() => {
			const snapshot = {
				sig,
				cfg: resolveMosaicLogoConfig(theme),
				lines: [...logoLines],
				size: logoSize,
				viewportWidth: viewport.width,
				viewportHeight: viewport.height,
				themeValue: theme
			};
			if (version !== lastPlayVersion) {
				lastPlayVersion = version;
				cancelPendingBuild();
				if (runtimePieces.length && builtSignature === sig) {
					// Rejouer réutilise les sprites déjà prêts : aucun recalcul ni
					// clignotement, l'assemblage redémarre immédiatement.
					const seq = ++buildSeq;
					resetMotion();
					updatePointerMapping();
					playIntroAnimation(seq, snapshot.cfg, runtimePieces);
				} else {
					void startBuild(snapshot, true);
				}
			} else if (builtSignature !== sig) {
				scheduleRestBuild(snapshot);
			}
		});
	});

	// Applique en direct les réglages de survol sans reconstruire la mosaïque.
	$effect(() => {
		if (!browser) return;
		const active = mosaicLogoView.active;
		const key = hoverKey;
		if (!active) {
			lastHoverKey = null;
			return;
		}
		untrack(() => {
			if (lastHoverKey === key) return;
			lastHoverKey = key;
			if (!hoverReady) return;
			const latest = resolveMosaicLogoConfig(theme);
			hoverCfg = latest;
			if (latest.hover_enabled === false) {
				lastPointSvg = null;
				if (resetHoverGoals()) startRenderLoop();
				return;
			}
			if (lastPointSvg) applyPointer(lastPointSvg);
		});
	});

	$effect(() => {
		if (!browser) return;
		const active = mosaicLogoView.active;
		document.documentElement.classList.toggle('cem-mosaic-view-active', active);
		setRollyPaused(active, 'mosaic-view');
		if (!active) return;
		const onKeyDown = (event) => {
			if (event.key !== 'Escape') return;
			const target = event.target;
			if (target instanceof Element && target.closest('.cem-settings-root')) return;
			event.preventDefault();
			closeMosaicLogoView();
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	});

	onMount(() => {
		disposed = false;
		const media = window.matchMedia('(max-width: 1023px), (max-height: 767px)');
		const updateViewport = () => {
			viewportMobile = media.matches;
			viewport = { width: window.innerWidth, height: window.innerHeight };
			updatePointerMapping();
		};
		updateViewport();
		if (media.addEventListener) media.addEventListener('change', updateViewport);
		else media.addListener?.(updateViewport);
		window.addEventListener('resize', updateViewport);
		viewportCleanup = () => {
			if (media.removeEventListener) media.removeEventListener('change', updateViewport);
			else media.removeListener?.(updateViewport);
			window.removeEventListener('resize', updateViewport);
		};
	});

	onDestroy(() => {
		disposed = true;
		buildSeq += 1;
		cancelPendingBuild();
		resetMotion();
		runtimePieces = [];
		runtimeLetterNeighbors = new Map();
		viewportCleanup?.();
		if (browser) {
			setRollyPaused(false, 'mosaic-view');
			document.documentElement.classList.remove('cem-mosaic-view-active');
		}
	});
</script>

{#if mosaicLogoView.active}
	<div
		class="cem-mosaic-view"
		style={`background:${background};`}
		role="dialog"
		aria-modal="true"
		tabindex="-1"
		aria-label="Vue Mosaïque du logo"
		onpointermove={onPointerMove}
		onpointerleave={onPointerLeave}
		onpointercancel={onPointerLeave}
	>
		<button
			type="button"
			class="cem-mosaic-close"
			onclick={closeMosaicLogoView}
			aria-label="Fermer la vue Mosaïque du logo"
			title="Fermer"
		>
			×
		</button>
		<canvas
			bind:this={canvasEl}
			class="cem-mosaic-logo-canvas"
			width={canvasPixels.width}
			height={canvasPixels.height}
			aria-hidden="true"
		></canvas>
	</div>
{/if}
