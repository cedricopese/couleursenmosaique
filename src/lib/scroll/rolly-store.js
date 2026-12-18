/**
 * Shared Rolly state.
 *
 * Rolly owns the scroll in virtual mode (native: false): the view is fixed and
 * the page content is translated by a single scene. Components subscribe here
 * instead of listening to `window.scrollY` or using ScrollTrigger.
 */

const emptyState = {
	current: 0,
	previous: 0,
	target: 0,
	bounding: 0,
	progress: 0,
	ready: false
};

let instance = null;
let paused = false;
const pauseReasons = new Set();
let state = { ...emptyState };
const listeners = new Set();

function publish(next) {
	const bounding = Number(next?.bounding || 0);
	const current = Number(next?.current || 0);
	state = {
		current,
		previous: Number(next?.previous ?? state.current),
		target: Number(next?.target ?? current),
		bounding,
		progress: bounding > 0 ? Math.min(1, Math.max(0, current / bounding)) : 0,
		ready: Boolean(next?.ready)
	};

	for (const listener of listeners) listener(state);
	return state;
}

export function getRollyState() {
	return state;
}

export function registerRolly(next) {
	instance = next || null;
	if (instance?.state) publish(instance.state);
}

export function unregisterRolly(next) {
	if (instance === next) {
		instance = null;
		publish(emptyState);
	}
}

export function setRollyState(next) {
	return publish(next);
}

export function onRollyChange(listener) {
	listeners.add(listener);
	listener(state);
	return () => listeners.delete(listener);
}

export function scrollRollyToNumber(value) {
	const bounding = instance?.state?.bounding ?? 0;
	const target = Math.max(0, Math.min(Number(value) || 0, bounding));

	if (instance) {
		// Rolly's `scrollTo` always applies the "center" offset (its `start`
		// position is not implemented). Compensate so the requested value is
		// the exact top offset.
		const height = Number(instance.state?.height || 0);
		instance.scrollTo(target + height / 2, { position: 'center' });
		return;
	}

	if (typeof window !== 'undefined') window.scrollTo({ top: target, behavior: 'smooth' });
}

export function scrollRollyToElement(element, offset = 0) {
	if (!element) return;
	if (!instance) {
		element.scrollIntoView({ behavior: 'smooth', block: 'start' });
		return;
	}

	const rect = element.getBoundingClientRect();
	const target = instance.state.current + rect.top + offset;
	scrollRollyToNumber(target);
}

export function resetRollyScroll() {
	if (!instance) {
		if (typeof window !== 'undefined') window.scrollTo(0, 0);
		return;
	}

	const next = instance.state;
	next.current = 0;
	next.previous = 0;
	next.target = 0;
	next.changing = false;
	publish(next);
	instance.scenes?.forEach((scene) => scene.change(next));
}

/**
 * Animated return to the top with a slow acceleration and a slow deceleration.
 * Resolves once the page is exactly at 0, so navigation can start after it.
 */
export function smoothScrollToTop(duration = 650) {
	if (typeof window === 'undefined') return Promise.resolve();

	if (!instance) {
		window.scrollTo(0, 0);
		return Promise.resolve();
	}

	const start = Number(instance.state.current || 0);
	if (start <= 1) {
		resetRollyScroll();
		return Promise.resolve();
	}

	const startedAt = performance.now();

	return new Promise((resolve) => {
		const frame = (now) => {
			const t = Math.min(1, Math.max(0, (now - startedAt) / duration));
			const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
			const value = start * (1 - eased);

			instance.state.current = value;
			instance.state.target = value;
			instance.state.changing = false;
			instance.scrollBar?.change(instance.state);
			instance.scenes?.forEach((scene) => scene.change(instance.state));
			publish(instance.state);

			if (t < 1) {
				requestAnimationFrame(frame);
			} else {
				resetRollyScroll();
				resolve();
			}
		};

		requestAnimationFrame(frame);
	});
}

export function refreshRolly() {
	if (!instance) return;
	instance.update();
	publish(instance.state);
}

export function updateRollySettings({ ease, mouseMultiplier, touchMultiplier } = {}) {
	if (!instance) return;
	const nextEase = Number(ease);
	if (Number.isFinite(nextEase) && nextEase > 0 && instance.options) {
		instance.options.ease = nextEase;
	}
	const nextMouse = Number(mouseMultiplier);
	const nextTouch = Number(touchMultiplier);
	const vsOptions = instance.virtualScroll?.options;
	if (vsOptions) {
		if (Number.isFinite(nextMouse) && nextMouse > 0) vsOptions.mouseMultiplier = nextMouse;
		if (Number.isFinite(nextTouch) && nextTouch > 0) vsOptions.touchMultiplier = nextTouch;
	}
	refreshRolly();
}

export function setRollyPaused(value, reason = 'default') {
	const next = Boolean(value);
	if (next) pauseReasons.add(reason);
	else pauseReasons.delete(reason);
	const nextPaused = pauseReasons.size > 0;
	if (paused === nextPaused) return;
	paused = nextPaused;
	if (!instance) return;
	if (paused) instance.off(true);
	else instance.on(true);
}

export function isRollyPaused() {
	return paused;
}
