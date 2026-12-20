<script>
	import { onMount, onDestroy, tick, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import gsap from 'gsap';
	import { isMobileViewportNow, resolveColorValue } from '$lib/edit/editor.svelte.js';
	import { HARMONY_OFFSETS, harmonyBaseHsla } from '$lib/edit/harmony.js';
	import { hslToRgb, hslaToHex, normalizeHsla } from '$lib/edit/color.js';
	import { resolveMosaicLogoConfig } from '$lib/mosaic-logo/mosaic-logo-config.js';
	import { createMosaicPieces, mulberry32 } from '$lib/mosaic-logo/mosaic-geometry.js';
	import { mosaicLogoView, closeMosaicLogoView } from '$lib/mosaic-logo/mosaic-logo-view.svelte.js';
	import { setRollyPaused } from '$lib/scroll/rolly-store.js';

	let { site = null } = $props();

	const uid = `cem-mosaic-${Math.random().toString(36).slice(2, 8)}`;
	const identity = $derived(site?.identity || {});
	const theme = $derived(site?.theme || {});
	const config = $derived(resolveMosaicLogoConfig(theme));
	const logoLines = $derived(
		[identity.logo_line1 || '', identity.logo_line2 || '']
			.map((line) => String(line).trim())
			.filter(Boolean)
	);

	let viewportMobile = $state(false);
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
	const signature = $derived(JSON.stringify({ lines: logoLines, config, logoSize }));

	let viewBox = $state({ width: 1, height: 1 });
	let textLines = $state([]);
	let pieces = $state([]);
	let rootEl = $state(null);
	let svgEl = $state(null);

	let disposed = false;
	let buildSeq = 0;
	let timeline = null;
	let pieceEls = [];
	let hoverQuickTos = [];
	let hoverPieces = [];
	let hoverCfg = null;
	let hoverReady = false;
	let pointerFrame = 0;
	let lastPointer = null;
	let viewportCleanup = null;

	function nextFrame() {
		return new Promise((resolve) => requestAnimationFrame(() => resolve()));
	}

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

	// Mesure les lignes du logo avec la police et la graisse du thème (via un
	// texte SVG temporaire) pour construire le viewBox et les positions exactes.
	function measureLogoText(lines, size) {
		const ns = 'http://www.w3.org/2000/svg';
		const svg = document.createElementNS(ns, 'svg');
		svg.setAttribute('width', '10');
		svg.setAttribute('height', '10');
		svg.style.cssText =
			'position:absolute;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none;';
		document.body.appendChild(svg);
		const rootStyle = getComputedStyle(document.documentElement);
		const fontFamily =
			rootStyle.getPropertyValue('--cem-font-accent').trim() ||
			"'Poppins', Poppins, sans-serif";
		const weight = rootStyle.getPropertyValue('--cem-logo-weight').trim() || '800';
		const measurements = [];
		for (const text of lines) {
			const node = document.createElementNS(ns, 'text');
			node.setAttribute('x', '0');
			node.setAttribute('y', '0');
			node.style.fontFamily = fontFamily;
			node.style.fontWeight = weight;
			node.style.fontSize = `${size}px`;
			node.style.letterSpacing = '-0.03em';
			node.style.whiteSpace = 'nowrap';
			node.textContent = text;
			svg.appendChild(node);
			const box = node.getBBox();
			svg.removeChild(node);
			measurements.push({
				text,
				x: box.x,
				y: box.y,
				width: Math.max(1, box.width),
				height: Math.max(1, box.height)
			});
		}
		svg.remove();
		if (!measurements.length) return { viewBox: { width: size * 2, height: size }, lines: [] };
		const padding = Math.max(8, size * 0.16);
		const lineStep = size * 1.03;
		const maxWidth = Math.max(...measurements.map((item) => item.width));
		const baseline0 = padding - measurements[0].y;
		const bottom = Math.max(
			...measurements.map((item, index) => baseline0 + index * lineStep + item.y + item.height)
		);
		const width = maxWidth + padding * 2;
		const height = bottom + padding;
		const laidOut = measurements.map((item, index) => ({
			text: item.text,
			x: padding + (maxWidth - item.width) / 2 - item.x,
			y: baseline0 + index * lineStep
		}));
		return { viewBox: { width, height }, lines: laidOut };
	}

	function stopAnimations() {
		buildSeq += 1;
		if (timeline) {
			timeline.kill();
			timeline = null;
		}
		if (pointerFrame) {
			cancelAnimationFrame(pointerFrame);
			pointerFrame = 0;
		}
		if (pieceEls.length) {
			gsap.killTweensOf(pieceEls);
			pieceEls = [];
		}
		hoverQuickTos = [];
		hoverPieces = [];
		hoverCfg = null;
		hoverReady = false;
		lastPointer = null;
	}

	function setupHover(list, cfg) {
		hoverPieces = list;
		hoverCfg = cfg;
		if (!cfg.hover_enabled || !pieceEls.length) {
			hoverQuickTos = [];
			return;
		}
		const duration = Math.max(0.04, (Number(cfg.hover_duration) || 450) / 1000);
		hoverQuickTos = pieceEls.map((el) => ({
			x: gsap.quickTo(el, 'x', { duration, ease: 'power2.out' }),
			y: gsap.quickTo(el, 'y', { duration, ease: 'power2.out' }),
			rotation: gsap.quickTo(el, 'rotation', { duration, ease: 'power2.out' }),
			scale: gsap.quickTo(el, 'scale', { duration, ease: 'power2.out' })
		}));
	}

	function runAssembly(seq, cfg, list) {
		const els = rootEl ? Array.from(rootEl.querySelectorAll('.cem-mosaic-piece')) : [];
		if (!els.length) return;
		pieceEls = els;
		gsap.killTweensOf(els);
		const duration = Math.max(0.05, (Number(cfg.assemble_duration) || 900) / 1000);
		const ease = cfg.assemble_ease || 'back.out(1.7)';
		for (let index = 0; index < els.length; index += 1) {
			const piece = list[index];
			if (!piece) continue;
			gsap.set(els[index], {
				x: piece.startX,
				y: piece.startY,
				rotation: piece.startRotation,
				scale: piece.startScale,
				opacity: piece.startOpacity,
				svgOrigin: `${piece.cx} ${piece.cy}`
			});
		}
		timeline?.kill();
		timeline = gsap.timeline({
			onComplete: () => {
				if (seq !== buildSeq) return;
				hoverReady = true;
				setupHover(list, cfg);
			}
		});
		for (let index = 0; index < els.length; index += 1) {
			const piece = list[index];
			if (!piece) continue;
			timeline.to(
				els[index],
				{
					x: 0,
					y: 0,
					rotation: 0,
					scale: 1,
					opacity: 1,
					duration,
					ease
				},
				piece.delay
			);
		}
	}

	async function buildAndPlay({ cfg, lines, size, themeValue }) {
		const seq = ++buildSeq;
		if (timeline) {
			timeline.kill();
			timeline = null;
		}
		if (pointerFrame) {
			cancelAnimationFrame(pointerFrame);
			pointerFrame = 0;
		}
		if (pieceEls.length) {
			gsap.killTweensOf(pieceEls);
			pieceEls = [];
		}
		hoverQuickTos = [];
		hoverPieces = [];
		hoverCfg = null;
		hoverReady = false;
		lastPointer = null;

		try {
			await document.fonts?.ready;
		} catch {
			// police indisponible : mesure avec la police de repli
		}
		await nextFrame();
		if (seq !== buildSeq || !mosaicLogoView.active || disposed) return;

		const measured = measureLogoText(
			lines.length ? lines : ['Couleurs En Mosaïque'],
			size
		);
		viewBox = measured.viewBox;
		textLines = measured.lines;

		const rng = mulberry32((Number(cfg.seed) || 1) * 7919 + 17);
		const palette = buildPalette(themeValue, cfg, rng);
		const geometry = createMosaicPieces({
			width: measured.viewBox.width,
			height: measured.viewBox.height,
			cutType: cfg.cut_type,
			pieceCount: cfg.piece_count,
			gap: cfg.piece_gap,
			jitter: cfg.voronoi_jitter,
			seed: cfg.seed
		});
		if (!geometry.length) {
			pieces = [];
			return;
		}

		const centerX = measured.viewBox.width / 2;
		const centerY = measured.viewBox.height / 2;
		const scatterDistance = Math.max(0, Number(cfg.scatter_distance) || 0);
		const scatterRotation = Math.max(0, Number(cfg.scatter_rotation) || 0);
		const scatterScale = Math.max(0.05, Number(cfg.scatter_scale) || 0.35);
		const startOpacity = clamp(Number(cfg.start_opacity) || 0, 0, 1);
		const orderMode = cfg.assemble_order;
		const styled = geometry.map((piece, index) => {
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
			const color = palette[Math.floor(rng() * palette.length)] || palette[0] || '#888888';
			return {
				...piece,
				index,
				color,
				startX: Math.cos(angle) * distance,
				startY: Math.sin(angle) * distance,
				startRotation: (rng() * 2 - 1) * scatterRotation,
				startScale: Math.max(0.05, scatterScale * (0.85 + rng() * 0.3)),
				startOpacity,
				hoverSign: rng() < 0.5 ? -1 : 1,
				orderValue
			};
		});
		const sorted = styled
			.map((_, index) => index)
			.sort((a, b) => styled[a].orderValue - styled[b].orderValue);
		const ranks = new Map();
		sorted.forEach((pieceIndex, rank) => ranks.set(pieceIndex, rank));
		const startDelay = Math.max(0, (Number(cfg.start_delay) || 0) / 1000);
		const stagger = Math.max(0, (Number(cfg.assemble_stagger) || 0) / 1000);
		styled.forEach((piece, index) => {
			piece.delay = startDelay + (ranks.get(index) || 0) * stagger;
		});

		pieces = styled.map((piece) => ({ ...piece }));
		await tick();
		if (seq !== buildSeq || !mosaicLogoView.active || disposed) return;
		runAssembly(seq, cfg, styled);
	}

	function clientToSvgPoint(clientX, clientY) {
		const svg = svgEl;
		if (!svg) return null;
		const ctm = svg.getScreenCTM();
		if (!ctm) return null;
		const inverse = ctm.inverse();
		if (typeof DOMPoint !== 'undefined') {
			const point = new DOMPoint(clientX, clientY).matrixTransform(inverse);
			return { x: point.x, y: point.y };
		}
		const point = svg.createSVGPoint();
		point.x = clientX;
		point.y = clientY;
		const transformed = point.matrixTransform(inverse);
		return { x: transformed.x, y: transformed.y };
	}

	function applyPointer(point) {
		if (!hoverReady || !hoverCfg || !hoverCfg.hover_enabled || !hoverQuickTos.length) return;
		const radius = Math.max(1, Number(hoverCfg.hover_radius) || 130);
		const maxDistance = Math.max(0, Number(hoverCfg.hover_distance) || 0);
		const maxRotation = Math.max(0, Number(hoverCfg.hover_rotation) || 0);
		const maxScale = Math.max(0.5, Number(hoverCfg.hover_scale) || 1);
		for (let index = 0; index < hoverPieces.length; index += 1) {
			const piece = hoverPieces[index];
			const quick = hoverQuickTos[index];
			if (!piece || !quick) continue;
			const dx = piece.cx - point.x;
			const dy = piece.cy - point.y;
			const distance = Math.hypot(dx, dy);
			if (distance > 0.001 && distance < radius) {
				const falloff = 1 - distance / radius;
				const strength = falloff * falloff * (3 - 2 * falloff);
				const nx = dx / distance;
				const ny = dy / distance;
				quick.x(nx * maxDistance * strength);
				quick.y(ny * maxDistance * strength);
				quick.rotation(piece.hoverSign * maxRotation * strength);
				quick.scale(1 + (maxScale - 1) * strength);
			} else {
				quick.x(0);
				quick.y(0);
				quick.rotation(0);
				quick.scale(1);
			}
		}
	}

	function onPointerMove(event) {
		if (!hoverReady || !config.hover_enabled) return;
		lastPointer = { x: event.clientX, y: event.clientY };
		if (pointerFrame) return;
		pointerFrame = requestAnimationFrame(() => {
			pointerFrame = 0;
			if (!lastPointer) return;
			const point = clientToSvgPoint(lastPointer.x, lastPointer.y);
			if (point) applyPointer(point);
		});
	}

	function onPointerLeave() {
		lastPointer = null;
		if (pointerFrame) {
			cancelAnimationFrame(pointerFrame);
			pointerFrame = 0;
		}
		if (!hoverQuickTos.length) return;
		for (const quick of hoverQuickTos) {
			quick.x(0);
			quick.y(0);
			quick.rotation(0);
			quick.scale(1);
		}
	}

	$effect(() => {
		if (!browser) return;
		const active = mosaicLogoView.active;
		const version = mosaicLogoView.version;
		const sig = signature;
		if (!active) {
			untrack(() => stopAnimations());
			return;
		}
		void version;
		void sig;
		untrack(() => {
			void buildAndPlay({
				cfg: config,
				lines: logoLines,
				size: logoSize,
				themeValue: theme
			});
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
		stopAnimations();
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
		bind:this={rootEl}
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
		{#if textLines.length && pieces.length}
			<svg
				bind:this={svgEl}
				class="cem-mosaic-logo-svg"
				viewBox={`0 0 ${viewBox.width} ${viewBox.height}`}
				style={`width:${viewBox.width}px;`}
				role="img"
				aria-label={logoLines.join(' ')}
			>
				<defs>
					{#each pieces as piece (piece.id)}
						<clipPath id={`${uid}-clip-${piece.id}`} clipPathUnits="userSpaceOnUse">
							<polygon points={piece.pointsAttr} />
						</clipPath>
					{/each}
				</defs>
				{#each pieces as piece, index (piece.id)}
					<g class="cem-mosaic-piece" data-index={index}>
						<g clip-path={`url(#${uid}-clip-${piece.id})`}>
							{#each textLines as line, lineIndex (lineIndex)}
								<text
									class="cem-mosaic-text"
									x={line.x}
									y={line.y}
									font-size={logoSize}
									fill={piece.color}>{line.text}</text
								>
							{/each}
						</g>
					</g>
				{/each}
			</svg>
		{/if}
	</div>
{/if}
