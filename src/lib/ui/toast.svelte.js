export const toastState = $state({
	items: []
});

let counter = 0;

export function toast(message, type = 'success', duration = 5000) {
	const id = ++counter;
	const item = { id, message: String(message), type, duration };
	toastState.items = [...toastState.items, item];
	if (duration > 0) {
		setTimeout(() => dismissToast(id), duration);
	}
	return id;
}

export function dismissToast(id) {
	toastState.items = toastState.items.filter((item) => item.id !== id);
}

export const notify = {
	success: (message, duration = 5000) => toast(message, 'success', duration),
	error: (message, duration = 5000) => toast(message, 'error', duration),
	info: (message, duration = 5000) => toast(message, 'info', duration),
	warning: (message, duration = 5000) => toast(message, 'warning', duration)
};
