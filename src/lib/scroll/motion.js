import { browser } from '$app/environment';
import { getRollyState, onRollyChange } from './rolly-store.js';

/**
 * Scroll-driven motion registry.
 *
 * Every animation is a pure function of the Rolly scroll position: there is no
 * time-based tween running while the page scrolls. Positions are measured once
 * (and refreshed on resize/content changes) so the per-frame loop only writes
 * transforms and opacity.
 */

const motions = new Set();
let unsubscribe = null;
let refreshFrame = 0;
let reduced = false;

if (browser) {
	reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clamp(value, min = 0, max = 1) {
	return value < min ? min : value > max ? max : value;
}

function easeOutCubic(value) {
	return 1 - Math.pow(1 - value, 3);
}

function absoluteTop(element) {
	let top = 0;
	let node = element;
	while (node && node !== document.body) {
		top += node.offsetTop || 0;
		node = node.offsetParent;
	}
	return top;
}

function measure(motion) {
	motion.top = absoluteTop(motion.element);
	motion.height = motion.element.offsetHeight || 0;
	motion.measured = true;
}

function write(motion, { x = 0, y = 0, scale = 1, rotate = 0, opacity = null }) {
	const nx = Math.round(x * 100) / 100;
	const ny = Math.round(y * 100) / 100;
	const ns = Math.round(scale * 1000) / 1000;
	const nr = Math.round(rotate * 1000) / 1000;

	let transform = `translate3d(${nx}px, ${ny}px, 0)`;
	if (ns !== 1) transform += ` scale(${ns})`;
	if (nr !== 0) transform += ` rotate(${nr}deg)`;

	if (motion.lastTransform !== transform) {
		motion.element.style.transform = transform;
		motion.lastTransform = transform;
	}

	if (opacity !== null) {
		const no = Math.round(opacity * 1000) / 1000;
		if (motion.lastOpacity !== no) {
			motion.element.style.opacity = String(no);
			motion.lastOpacity = no;
		}
	}
}

function apply(motion, state) {
	if (!motion.measured) measure(motion);

	const viewport = state.height || window.innerHeight;
	const current = Number(state.current || 0);
	const top = motion.top;
	const height = motion.height;
	const viewTop = current;
	const viewBottom = current + viewport;

	// Hero-style motion: driven by the first viewport of scrolling.
	if (motion.mode === 'top') {
		const distance = viewport * (motion.distance || 1);
		const raw = clamp(current / (distance || 1), 0, 1);
		if (raw >= 1 && motion.settled === 'end') return;
		motion.settled = raw >= 1 ? 'end' : null;
		const eased = easeOutCubic(raw);
		motion.active = raw > 0 && raw < 1;
		write(motion, {
			x: eased * (motion.x || 0),
			y: eased * (motion.y || 0),
			scale: 1 + eased * ((motion.scale || 1) - 1),
			rotate: eased * (motion.rotate || 0),
			opacity: motion.fade ? 1 - eased * motion.fade : null
		});
		return;
	}

	// Elements far outside the viewport keep their final state and cost nothing.
	const margin = motion.margin ?? viewport * 0.35;
	const below = top > viewBottom + margin;
	const above = top + height < viewTop - margin;

	if (below || above) {
		const settled = below ? 'below' : 'above';
		if (motion.settled === settled) return;
		motion.settled = settled;
		motion.active = false;

		if (motion.mode === 'center') {
			const p = below ? -1 : 1;
			write(motion, {
				x: p * (motion.x || 0),
				y: p * (motion.amount || 0),
				scale: motion.scale ?? 1,
				rotate: p * (motion.rotate || 0)
			});
		} else {
			const p = above ? 1 : 0;
			const eased = easeOutCubic(p);
			write(motion, {
				x: (1 - eased) * (motion.x || 0),
				y: (1 - eased) * (motion.y || 0),
				scale: 1 + (1 - eased) * ((motion.scale || 1) - 1),
				rotate: (1 - eased) * (motion.rotate || 0),
				opacity: (motion.opacity ?? 0) + (1 - (motion.opacity ?? 0)) * eased
			});
		}
		return;
	}

	motion.settled = null;

	if (motion.mode === 'center') {
		const center = top + height / 2;
		const range = viewport / 2 + height / 2 + (motion.range || 0);
		const p = clamp((current + viewport / 2 - center) / (range || 1), -1, 1);
		motion.active = Math.abs(p) < 1;
		write(motion, {
			x: p * (motion.x || 0),
			y: p * (motion.amount || 0),
			scale: motion.scale ?? 1,
			rotate: p * (motion.rotate || 0)
		});
		return;
	}

	// Reveal motion: enters at `start` of the viewport, completes at `end`.
	const start = top - viewport * (motion.start ?? 0.8);
	const naturalEnd = top - viewport * (motion.end ?? 0.3);
	const bounding = Number(state.bounding || 0);
	const end = bounding > 0 ? Math.min(naturalEnd, bounding) : naturalEnd;
	let progress = clamp((current - start) / Math.max(1, end - start), 0, 1);
	if (motion.stagger) progress = clamp(progress - motion.stagger, 0, 1);

	const eased = easeOutCubic(progress);
	motion.active = progress > 0 && progress < 1;
	write(motion, {
		x: (1 - eased) * (motion.x || 0),
		y: (1 - eased) * (motion.y || 0),
		scale: 1 + (1 - eased) * ((motion.scale || 1) - 1),
		rotate: (1 - eased) * (motion.rotate || 0),
		opacity: (motion.opacity ?? 0) + (1 - (motion.opacity ?? 0)) * eased
	});
}

function applyAll(state) {
	for (const motion of motions) apply(motion, state);
}

function ensureSubscription() {
	if (unsubscribe) return;
	unsubscribe = onRollyChange(applyAll);
}

export function registerMotion(element, options = {}) {
	if (!browser || !element || reduced) return () => {};

	const motion = {
		element,
		mode: 'enter',
		...options,
		measured: false,
		settled: null,
		active: false,
		lastTransform: '',
		lastOpacity: null,
		lastWillChange: ''
	};

	motions.add(motion);
	measure(motion);
	apply(motion, getRollyState());
	ensureSubscription();

	if (motion.mode === 'top') {
		element.style.willChange = 'transform, opacity';
	}

	return () => {
		motions.delete(motion);
		element.style.transform = '';
		element.style.opacity = '';
		element.style.willChange = '';
	};
}

let refreshTimer = 0;

export function refreshMotion() {
	if (!browser) return;
	cancelAnimationFrame(refreshFrame);
	clearTimeout(refreshTimer);
	refreshTimer = setTimeout(() => {
		const state = getRollyState();
		if (Math.abs((state.target ?? 0) - (state.current ?? 0)) > 2) {
			// Measuring forces layout; never do it while the page is scrolling.
			refreshMotion();
			return;
		}
		refreshFrame = requestAnimationFrame(() => {
			for (const motion of motions) measure(motion);
			applyAll(getRollyState());
		});
	}, 60);
}

/**
 * Slow parallax for images and visual blocks.
 * `amount` is the vertical travel in pixels, `scale` keeps the image oversized.
 */
export function parallax(node, params = {}) {
	const cleanup = registerMotion(node, {
		mode: 'center',
		amount: 28,
		scale: 1.08,
		...params
	});
	if (node) node.dataset.parallaxManaged = 'true';
	return () => {
		if (node?.dataset) delete node.dataset.parallaxManaged;
		cleanup();
	};
}

/**
 * Hero-style shift driven by the first viewport.
 */
export function scrollShift(node, params = {}) {
	return registerMotion(node, {
		mode: 'top',
		distance: 1,
		...params
	});
}
