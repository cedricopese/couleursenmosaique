import { browser } from '$app/environment';

const STORAGE_KEY = 'cem_cart_v1';
const CHECKOUT_KEY = 'cem_cart_checkout_v1';

export const cart = $state({
	items: [],
	loaded: false
});

function cleanQuantity(value) {
	const n = Math.floor(Number(value));
	return Number.isFinite(n) ? Math.max(1, Math.min(99, n)) : 1;
}

function sanitizeItem(raw) {
	if (!raw || typeof raw !== 'object') return null;
	const id = String(raw.id || raw.product_id || '').trim();
	const title = String(raw.title || '').trim().slice(0, 240);
	const price = Math.max(0, Math.round(Number(raw.price_cents) || 0));
	if (!id || !title) return null;
	return {
		id,
		slug: String(raw.slug || '').trim(),
		title,
		price_cents: price,
		currency: String(raw.currency || 'eur').trim() || 'eur',
		image_url: String(raw.image_url || '').trim(),
		quantity: cleanQuantity(raw.quantity)
	};
}

function persist() {
	if (!browser) return;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(cart.items));
	} catch {
		// stockage indisponible
	}
}

export function loadCart() {
	if (!browser) return;
	if (cart.loaded) return;
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		const parsed = raw ? JSON.parse(raw) : [];
		const items = [];
		for (const entry of Array.isArray(parsed) ? parsed : []) {
			const item = sanitizeItem(entry);
			if (!item) continue;
			const existing = items.find((row) => row.id === item.id);
			if (existing) existing.quantity = cleanQuantity(existing.quantity + item.quantity);
			else items.push(item);
		}
		cart.items = items;
	} catch {
		cart.items = [];
	}
	cart.loaded = true;
}

export function addToCart(product, quantity = 1) {
	loadCart();
	const item = sanitizeItem({ ...product, quantity });
	if (!item) return;
	const existing = cart.items.find((row) => row.id === item.id);
	if (existing) {
		cart.items = cart.items.map((row) =>
			row.id === item.id
				? {
						...row,
						...item,
						quantity: cleanQuantity(row.quantity + item.quantity)
					}
				: row
		);
	} else {
		cart.items = [...cart.items, item];
	}
	persist();
}

export function removeFromCart(productId) {
	const id = String(productId || '');
	cart.items = cart.items.filter((row) => row.id !== id);
	persist();
}

export function setCartQuantity(productId, quantity) {
	const id = String(productId || '');
	const qty = Math.floor(Number(quantity));
	if (!Number.isFinite(qty) || qty <= 0) {
		removeFromCart(id);
		return;
	}
	cart.items = cart.items.map((row) =>
		row.id === id ? { ...row, quantity: cleanQuantity(qty) } : row
	);
	persist();
}

export function clearCart() {
	cart.items = [];
	persist();
}

/** Mémorise la commande en cours de paiement pour ne vider le panier qu'à sa réussite. */
export function setCartCheckoutReference(reference) {
	if (!browser) return;
	try {
		const ref = String(reference || '').trim();
		if (ref) window.localStorage.setItem(CHECKOUT_KEY, ref);
		else window.localStorage.removeItem(CHECKOUT_KEY);
	} catch {
		// stockage indisponible
	}
}

/** Vide le panier uniquement si la commande payée correspond au paiement en cours. */
export function clearCartForOrder(reference) {
	if (!browser) return false;
	const ref = String(reference || '').trim();
	if (!ref) return false;
	let pending = '';
	try {
		pending = window.localStorage.getItem(CHECKOUT_KEY) || '';
	} catch {
		return false;
	}
	if (!pending || pending !== ref) return false;
	clearCart();
	try {
		window.localStorage.removeItem(CHECKOUT_KEY);
	} catch {
		// stockage indisponible
	}
	return true;
}

export function cartCount(items = cart.items) {
	return (items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
}

export function cartTotalCents(items = cart.items) {
	return (items || []).reduce(
		(sum, item) => sum + (Number(item.price_cents) || 0) * (Number(item.quantity) || 0),
		0
	);
}
