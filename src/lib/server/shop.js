import { env } from '$env/dynamic/private';
import { pbCreate, pbDelete, pbGetOne, pbList, pbUpdate } from './pb.js';
import { getSiteSettings } from './content.js';
import { generatePaymentToken, isStripeConfigured, parisTodayIso, stripeApi } from './payments.js';
import { deliveryProfileFromRecord, normalizeDeliveryProfile } from '$lib/member-profile.js';
import { ORDER_FULFILLMENT_OPTIONS } from '$lib/shop/order-status.js';
import { sendShopOrderEmail } from './email.js';

const ORDER_FULFILLMENT_EMAIL_TEMPLATES = {
	preparing: 'shop_order_preparing',
	shipped: 'shop_order_shipped',
	delivered: 'shop_order_delivered',
	cancelled: 'shop_order_cancelled'
};
import { cleanImageUrl, cleanImageUrlList, productImageUrls } from '$lib/shop/product-images.js';

function cleanText(value, max = 5000) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function cleanBool(value, fallback = true) {
	if (typeof value === 'boolean') return value;
	if (value === 'true' || value === 1 || value === '1') return true;
	if (value === 'false' || value === 0 || value === '0') return false;
	return fallback;
}

function slugify(value, fallback = 'produit') {
	const slug = String(value ?? '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 80);
	return slug || fallback;
}

function httpError(message, status = 400) {
	const error = new Error(message);
	error.status = status;
	return error;
}

async function fetchAll(collection, query = {}) {
	const items = [];
	let page = 1;
	for (;;) {
		const res = await pbList(collection, { ...query, page, perPage: 500 });
		const batch = res?.items || [];
		items.push(...batch);
		if (!batch.length || page >= Number(res?.totalPages || 1)) break;
		page += 1;
	}
	return items;
}

export function normalizeShopProductInput(input = {}) {
	const title = cleanText(input.title, 200);
	if (!title) throw httpError('Le titre du produit est obligatoire.');
	const priceRaw = Math.round(Number(input.price_cents));
	if (!Number.isFinite(priceRaw) || priceRaw < 100 || priceRaw > 1000000) {
		throw httpError('Le prix doit être compris entre 1 € et 10 000 €.');
	}
	const sortRaw = Math.round(Number(input.sort_order));
	let imageUrl = cleanImageUrl(input.image_url);
	const extraImages = cleanImageUrlList(input.images);
	if (!imageUrl && extraImages.length) {
		imageUrl = extraImages[0];
	}
	return {
		title,
		slug: slugify(input.slug || title, 'produit'),
		description: cleanText(input.description, 20000),
		price_cents: priceRaw,
		currency: 'eur',
		image_url: imageUrl,
		images: extraImages.filter((url) => url !== imageUrl),
		hover_slideshow: cleanBool(input.hover_slideshow, false),
		active: cleanBool(input.active, true),
		sort_order: Number.isFinite(sortRaw) ? Math.max(0, Math.min(9999, sortRaw)) : 0
	};
}

async function uniqueSlug(baseSlug, excludeId = '') {
	const all = await fetchAll('shop_products');
	const used = new Set(
		all
			.filter((item) => item.id !== excludeId)
			.map((item) => String(item.slug || '').trim().toLowerCase())
			.filter(Boolean)
	);
	const root = slugify(baseSlug, 'produit');
	let candidate = root;
	let counter = 2;
	while (used.has(candidate)) {
		candidate = `${root}-${counter}`;
		counter += 1;
	}
	return candidate;
}

export async function listShopProducts({ activeOnly = false } = {}) {
	const items = await fetchAll('shop_products', { sort: 'sort_order,title' });
	const normalized = items.map((item) => {
		const gallery = productImageUrls(item);
		return {
			id: item.id,
			title: item.title || '',
			slug: item.slug || '',
			description: item.description || '',
			price_cents: Math.max(0, Math.round(Number(item.price_cents) || 0)),
			currency: item.currency || 'eur',
			image_url: gallery[0] || '',
			images: gallery.slice(1),
			hover_slideshow: cleanBool(item.hover_slideshow, false),
			active: item.active !== false,
			sort_order: Number(item.sort_order) || 0,
			stripe_product_id: item.stripe_product_id || '',
			stripe_price_id: item.stripe_price_id || '',
			stripe_synced_at: item.stripe_synced_at || '',
			created: item.created || '',
			updated: item.updated || ''
		};
	});
	normalized.sort(
		(a, b) =>
			(a.sort_order || 0) - (b.sort_order || 0) ||
			String(a.title).localeCompare(String(b.title), 'fr')
	);
	return activeOnly ? normalized.filter((item) => item.active) : normalized;
}

export async function getShopProductBySlug(slug) {
	const key = String(slug || '').trim();
	if (!key) return null;
	const rows = await pbList('shop_products', {
		perPage: 1,
		filter: `slug = "${key.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
	});
	return rows.items?.[0] || null;
}

function absoluteAssetUrl(value, base) {
	const raw = String(value || '').trim();
	if (!raw) return '';
	if (/^https?:\/\//i.test(raw)) return raw;
	if (raw.startsWith('/')) return `${base}${raw}`;
	return '';
}

async function syncProductToStripe(product, previous = null) {
	if (!isStripeConfigured()) {
		return { ok: false, skipped: true, reason: 'Stripe n’est pas configuré.' };
	}
	try {
		let settings = {};
		try {
			settings = await getSiteSettings();
		} catch {
			settings = {};
		}
		const siteUrl = String(
			env.PUBLIC_SITE_URL || settings?.seo?.canonical_base || 'https://couleursenmosaique.fr'
		).replace(/\/+$/, '');
		let stripeProductId = String(product.stripe_product_id || '').trim();
		const productParams = new URLSearchParams();
		productParams.set('name', product.title);
		productParams.set('description', product.description || '');
		productParams.set('active', product.active ? 'true' : 'false');
		const galleryUrls = productImageUrls(product)
			.map((url) => absoluteAssetUrl(url, siteUrl))
			.filter(Boolean)
			.slice(0, 8);
		galleryUrls.forEach((url, index) => productParams.set(`images[${index}]`, url));
		if (stripeProductId) {
			await stripeApi(`/products/${encodeURIComponent(stripeProductId)}`, {
				method: 'POST',
				body: productParams.toString()
			});
		} else {
			const created = await stripeApi('/products', {
				method: 'POST',
				body: productParams.toString()
			});
			stripeProductId = created.id;
		}

		let stripePriceId = String(product.stripe_price_id || '').trim();
		const needsPrice =
			!stripePriceId ||
			!previous ||
			Number(previous.price_cents) !== Number(product.price_cents) ||
			String(previous.currency || 'eur') !== String(product.currency || 'eur');
		if (needsPrice) {
			if (stripePriceId) {
				try {
					await stripeApi(`/prices/${encodeURIComponent(stripePriceId)}`, {
						method: 'POST',
						body: new URLSearchParams({ active: 'false' }).toString()
					});
				} catch {
					// ancien tarif déjà archivé ou introuvable
				}
			}
			const priceParams = new URLSearchParams({
				product: stripeProductId,
				unit_amount: String(product.price_cents),
				currency: product.currency || 'eur'
			});
			const price = await stripeApi('/prices', { method: 'POST', body: priceParams.toString() });
			stripePriceId = price.id;
			await stripeApi(`/products/${encodeURIComponent(stripeProductId)}`, {
				method: 'POST',
				body: new URLSearchParams({ default_price: stripePriceId }).toString()
			});
		}
		return { ok: true, productId: stripeProductId, priceId: stripePriceId };
	} catch (error) {
		return { ok: false, error: error?.message || String(error) };
	}
}

async function persistStripeSync(record, sync) {
	if (!sync?.ok) return record;
	try {
		return await pbUpdate('shop_products', record.id, {
			stripe_product_id: sync.productId,
			stripe_price_id: sync.priceId,
			stripe_synced_at: new Date().toISOString()
		});
	} catch (error) {
		console.warn('[boutique] identifiants Stripe non enregistrés :', error?.message || error);
		return record;
	}
}

export async function createShopProduct(input = {}) {
	const data = normalizeShopProductInput(input);
	data.slug = await uniqueSlug(data.slug);
	const record = await pbCreate('shop_products', data);
	const stripeSync = await syncProductToStripe(record, null);
	const finalRecord = await persistStripeSync(record, stripeSync);
	return { record: finalRecord, stripeSync };
}

export async function updateShopProduct(id, input = {}) {
	const current = await pbGetOne('shop_products', id).catch((error) => {
		if (error?.status === 404) return null;
		throw error;
	});
	if (!current) throw httpError('Produit introuvable.', 404);
	const data = normalizeShopProductInput({
		...current,
		...input,
		price_cents: input.price_cents !== undefined ? input.price_cents : current.price_cents
	});
	data.slug = await uniqueSlug(data.slug || current.slug || data.title, id);
	const record = await pbUpdate('shop_products', id, data);
	const stripeSync = await syncProductToStripe(record, current);
	const finalRecord = await persistStripeSync(record, stripeSync);
	return { record: finalRecord, stripeSync };
}

export async function deleteShopProduct(id) {
	const current = await pbGetOne('shop_products', id).catch((error) => {
		if (error?.status === 404) return null;
		throw error;
	});
	if (!current) throw httpError('Produit introuvable.', 404);
	if (isStripeConfigured() && current.stripe_product_id) {
		try {
			await stripeApi(`/products/${encodeURIComponent(current.stripe_product_id)}`, {
				method: 'POST',
				body: new URLSearchParams({ active: 'false' }).toString()
			});
		} catch (error) {
			console.warn('[boutique] archivage Stripe impossible :', error?.message || error);
		}
	}
	await pbDelete('shop_products', id);
	return { ok: true };
}

export async function listShopOrders() {
	const items = await fetchAll('shop_orders', { sort: '-created' });
	return items.map((item) => ({
		id: item.id,
		reference: item.reference || '',
		member_id: item.member_id || '',
		email: item.email || '',
		customer_name: item.customer_name || '',
		delivery: deliveryProfileFromRecord(item),
		items: Array.isArray(item.items) ? item.items : [],
		amount_cents: Math.max(0, Math.round(Number(item.amount_cents) || 0)),
		currency: item.currency || 'eur',
		status: item.status || 'pending',
		fulfillment_status: item.fulfillment_status || 'pending',
		stripe_session_id: item.stripe_session_id || '',
		stripe_payment_intent_id: item.stripe_payment_intent_id || '',
		paid_at: item.paid_at || '',
		tracking_number: item.tracking_number || '',
		tracking_url: item.tracking_url || '',
		fulfillment_updated_at: item.fulfillment_updated_at || '',
		created: item.created || '',
		updated: item.updated || ''
	}));
}

function makeOrderReference() {
	const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
	return `CMD-${parisTodayIso().replace(/-/g, '')}-${suffix}`;
}

export async function createShopOrder({ items = [], customer = null } = {}) {
	const requested = new Map();
	for (const raw of Array.isArray(items) ? items : []) {
		const id = String(raw?.product_id || raw?.id || '').trim();
		const quantity = Math.floor(Number(raw?.quantity ?? raw?.qty ?? 1));
		if (!id) continue;
		if (!Number.isFinite(quantity) || quantity < 1 || quantity > 50) {
			throw httpError('Quantité invalide dans le panier.');
		}
		requested.set(id, Math.min(99, (requested.get(id) || 0) + quantity));
	}
	if (!requested.size) throw httpError('Votre panier est vide.');

	const products = await listShopProducts({ activeOnly: true });
	const productById = new Map(products.map((product) => [product.id, product]));
	const lines = [];
	for (const [id, quantity] of requested) {
		const product = productById.get(id);
		if (!product) throw httpError('Un produit du panier n’est plus disponible.');
		lines.push({ product, quantity });
	}
	if (!lines.length) throw httpError('Votre panier est vide.');

	const amountCents = lines.reduce(
		(sum, line) => sum + line.product.price_cents * line.quantity,
		0
	);
	if (amountCents < 50) throw httpError('Montant du panier invalide.');
	const reference = makeOrderReference();
	const snapshot = lines.map((line) => ({
		product_id: line.product.id,
		title: line.product.title,
		slug: line.product.slug,
		price_cents: line.product.price_cents,
		currency: line.product.currency,
		image_url: line.product.image_url,
		quantity: line.quantity
	}));
	const profile = normalizeDeliveryProfile(customer?.profile || customer?.delivery || {});
	const email = String(customer?.email || '').trim().toLowerCase();
	const customerName = [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim();
	return pbCreate('shop_orders', {
		reference,
		member_id: String(customer?.member_id || customer?.memberId || ''),
		email,
		customer_name: customerName,
		delivery_first_name: profile.first_name,
		delivery_last_name: profile.last_name,
		delivery_phone: profile.phone,
		delivery_address_line1: profile.address_line1,
		delivery_address_line2: profile.address_line2,
		delivery_postal_code: profile.postal_code,
		delivery_city: profile.city,
		delivery_country: profile.country,
		delivery_notes: profile.delivery_notes,
		items: snapshot,
		amount_cents: amountCents,
		currency: 'eur',
		status: 'pending',
		fulfillment_status: 'pending',
		payment_token: generatePaymentToken()
	});
}

export async function updateShopOrderFulfillment(id, input = {}) {
	const key = String(id || '').trim();
	if (!key) throw httpError('Commande introuvable.', 404);
	const current = await pbGetOne('shop_orders', key).catch((error) => {
		if (error?.status === 404) return null;
		throw error;
	});
	if (!current) throw httpError('Commande introuvable.', 404);
	const allowed = new Set(ORDER_FULFILLMENT_OPTIONS.map(([value]) => value));
	const previousStatus = String(current.fulfillment_status || 'pending');
	const status = String(input.fulfillment_status || current.fulfillment_status || 'pending');
	if (!allowed.has(status)) throw httpError('Statut de préparation invalide.');
	const trackingNumber = cleanText(input.tracking_number ?? current.tracking_number, 160);
	const trackingUrl = cleanText(input.tracking_url ?? current.tracking_url, 500);
	const updated = await pbUpdate('shop_orders', key, {
		fulfillment_status: status,
		tracking_number: trackingNumber,
		tracking_url: trackingUrl,
		fulfillment_updated_at: new Date().toISOString()
	});
	const mailTemplate = ORDER_FULFILLMENT_EMAIL_TEMPLATES[status];
	if (
		mailTemplate &&
		status !== previousStatus &&
		updated?.status === 'paid' &&
		String(updated.email || '').trim()
	) {
		sendShopOrderEmail(mailTemplate, updated).catch((error) => {
			console.warn('[boutique] e-mail de suivi de commande non envoyé :', error?.message || error);
		});
	}
	return updated;
}

export async function createShopCheckoutSessionForOrder(order, { siteUrl = '' } = {}) {
	if (!isStripeConfigured()) {
		throw httpError('Le paiement en ligne n’est pas disponible pour le moment.', 503);
	}
	if (!order?.id) throw httpError('Commande introuvable.', 404);
	if (order.status === 'paid') {
		throw httpError('Cette commande est déjà payée.', 409);
	}
	if (order.status === 'cancelled' || order.status === 'refunded') {
		throw httpError('Cette commande ne peut pas être payée actuellement.', 409);
	}
	const items = (Array.isArray(order.items) ? order.items : [])
		.map((item) => ({
			product_id: String(item?.product_id || item?.id || '').trim(),
			title: String(item?.title || 'Article').trim() || 'Article',
			description: String(item?.description || '').trim(),
			price_cents: Math.max(0, Math.round(Number(item?.price_cents) || 0)),
			currency: String(item?.currency || order.currency || 'eur').trim() || 'eur',
			quantity: Math.max(1, Math.min(99, Math.floor(Number(item?.quantity) || 1)))
		}))
		.filter((item) => item.price_cents > 0);
	if (!items.length) throw httpError('Cette commande ne contient aucun article.', 400);

	const products = await listShopProducts().catch(() => []);
	const productById = new Map(products.map((product) => [product.id, product]));
	const reference = String(order.reference || '').trim();
	const token = String(order.payment_token || '').trim();
	const base = String(
		siteUrl || env.PUBLIC_SITE_URL || 'https://couleursenmosaique.fr'
	).replace(/\/+$/, '');
	const paymentPath = `${base}/paiement/${encodeURIComponent(reference)}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
	const params = new URLSearchParams();
	params.set('mode', 'payment');
	params.set(
		'success_url',
		`${paymentPath}${token ? '&' : '?'}session_id={CHECKOUT_SESSION_ID}`
	);
	params.set('cancel_url', `${base}/panier?canceled=1`);
	params.set('locale', 'fr');
	params.set('client_reference_id', reference);
	params.set('metadata[kind]', 'shop');
	params.set('metadata[order_id]', order.id);
	params.set('metadata[reference]', reference);
	params.set('payment_intent_data[metadata][order_id]', order.id);
	params.set('payment_intent_data[metadata][reference]', reference);
	items.forEach((item, index) => {
		const product = productById.get(item.product_id);
		const canUseStripePrice =
			Boolean(product?.stripe_price_id) &&
			Number(product.price_cents) === Number(item.price_cents) &&
			String(product.currency || 'eur') === String(item.currency || 'eur');
		if (canUseStripePrice) {
			params.set(`line_items[${index}][price]`, product.stripe_price_id);
		} else {
			params.set(`line_items[${index}][price_data][currency]`, item.currency || 'eur');
			params.set(`line_items[${index}][price_data][unit_amount]`, String(item.price_cents));
			params.set(`line_items[${index}][price_data][product_data][name]`, item.title);
			const description = item.description || String(product?.description || '').trim();
			if (description) {
				params.set(
					`line_items[${index}][price_data][product_data][description]`,
					description.slice(0, 500)
				);
			}
		}
		params.set(`line_items[${index}][quantity]`, String(item.quantity));
	});
	const rawBody = params
		.toString()
		.replace(/%7BCHECKOUT_SESSION_ID%7D/gi, '{CHECKOUT_SESSION_ID}');
	const session = await stripeApi('/checkout/sessions', { method: 'POST', body: rawBody });
	const updatedOrder = await pbUpdate('shop_orders', order.id, {
		stripe_session_id: session.id
	}).catch(() => order);
	return { session, order: updatedOrder };
}

export async function markShopOrderPaid(order, session = {}) {
	if (!order?.id) throw httpError('Commande introuvable.', 404);
	if (order.status === 'paid' && order.paid_at) return order;
	const amount = Math.round(Number(session.amount_total) || Number(order.amount_cents) || 0);
	const paymentIntent =
		typeof session.payment_intent === 'string'
			? session.payment_intent
			: session.payment_intent?.id || order.stripe_payment_intent_id || '';
	const updated = await pbUpdate('shop_orders', order.id, {
		status: 'paid',
		email: String(
			session.customer_details?.email || session.customer_email || order.email || ''
		).trim(),
		customer_name: String(session.customer_details?.name || order.customer_name || '').trim(),
		amount_cents: amount,
		currency: session.currency || order.currency || 'eur',
		stripe_payment_intent_id: paymentIntent,
		paid_at: new Date().toISOString()
	});
	if (String(updated?.email || '').trim()) {
		sendShopOrderEmail('shop_order_confirmation', updated).catch((error) => {
			console.warn('[boutique] e-mail de confirmation de commande non envoyé :', error?.message || error);
		});
	}
	return updated;
}

export async function syncShopCheckoutSession(sessionId) {
	if (!isStripeConfigured() || !sessionId) return null;
	const session = await stripeApi(`/checkout/sessions/${encodeURIComponent(sessionId)}`);
	if (!session || session.object !== 'checkout.session') return null;
	if (session.metadata?.kind !== 'shop' && !session.metadata?.order_id) return null;
	let order = null;
	if (session.metadata?.order_id) {
		order = await pbGetOne('shop_orders', session.metadata.order_id).catch(() => null);
	}
	if (!order) {
		const rows = await pbList('shop_orders', {
			perPage: 1,
			filter: `stripe_session_id = "${String(session.id || '').replace(/"/g, '')}"`
		});
		order = rows.items?.[0] || null;
	}
	if (!order) return null;
	if (session.payment_status === 'paid') {
		return markShopOrderPaid(order, session);
	}
	return order;
}
