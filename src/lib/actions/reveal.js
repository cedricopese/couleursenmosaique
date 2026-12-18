import { browser } from '$app/environment';
import { registerMotion } from '$lib/scroll/motion.js';

/**
 * Scroll-driven reveal. The element (or its selected children) moves and fades
 * progressively with the Rolly scroll position: the scroll controls the
 * animation, there is no time-based tween running while the page moves.
 */
export function reveal(node, params = {}) {
	if (!browser) return;

	const options = {
		y: 54,
		x: 0,
		scale: 1,
		opacity: 0,
		stagger: 0.075,
		start: 0.8,
		end: 0.3,
		selector: '',
		...params
	};

	node.dataset.revealManaged = 'true';
	const targets = options.selector
		? Array.from(node.querySelectorAll(options.selector))
		: [node];

	const cleanups = targets.map((target, index) =>
		registerMotion(target, {
			mode: 'enter',
			y: options.y,
			x: options.x,
			scale: options.scale,
			opacity: options.opacity,
			start: options.start,
			end: options.end,
			stagger: options.stagger * index
		})
	);

	return {
		destroy() {
			cleanups.forEach((cleanup) => cleanup());
		}
	};
}

export function staggerReveal(node, params = {}) {
	return reveal(node, { selector: ':scope > *', stagger: 0.1, ...params });
}
