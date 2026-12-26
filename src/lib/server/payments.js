import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { pbCreate, pbGetOne, pbList, pbUpdate } from './pb.js';
import { getSiteSettings, invalidateContentCache } from './content.js';
import { sendAppointmentEmail } from './email.js';
import {
	appointmentSlotId,
	getCourse,
	getSlotLabel,
	normalizeCatalog,
	resolveBookingPrice
} from '$lib/catalog.js';

export const PAYMENT_DEFAULTS = {
	price_cents: 2800,
	currency: 'eur',
	refund_days: 7,
	gift_refund_days: 14,
	product_course_id: '',
	product_gift_id: '',
	course_products: {},
	slot_products: {}
};

export const COURSE_PRODUCT_NAME = 'Cours de mosaïque — 2h30';
export const GIFT_PRODUCT_NAME = 'Bon cadeau — Cours de mosaïque 2h30';

function normalizeProductMap(value) {
	const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
	const out = {};
	for (const [rawKey, item] of Object.entries(source).slice(0, 200)) {
		const key = String(rawKey || '').trim().slice(0, 80);
		if (!key || !item || typeof item !== 'object') continue;
		const productId = String(item.product_id || '').trim().slice(0, 200);
		const priceId = String(item.price_id || '').trim().slice(0, 200);
		if (!productId && !priceId) continue;
		const priceCents = Math.round(Number(item.price_cents));
		out[key] = {
			product_id: productId,
			price_id: priceId,
			price_cents: Number.isFinite(priceCents) && priceCents > 0 ? priceCents : 0,
			synced_at: String(item.synced_at || '').trim().slice(0, 80)
		};
	}
	return out;
}

export function normalizePaymentConfig(input = {}) {
	const src = input && typeof input === 'object' ? input : {};
	const price = Math.round(Number(src.price_cents));
	const refundDays = Math.floor(Number(src.refund_days));
	const giftRefundDays = Math.floor(Number(src.gift_refund_days));
	return {
		price_cents: Number.isFinite(price) && price > 0 ? Math.max(100, Math.min(1000000, price)) : PAYMENT_DEFAULTS.price_cents,
		currency: 'eur',
		refund_days: Number.isFinite(refundDays)
			? Math.max(0, Math.min(365, refundDays))
			: PAYMENT_DEFAULTS.refund_days,
		gift_refund_days: Number.isFinite(giftRefundDays)
			? Math.max(0, Math.min(365, giftRefundDays))
			: PAYMENT_DEFAULTS.gift_refund_days,
		product_course_id: String(src.product_course_id || env.STRIPE_PRODUCT_COURSE_ID || '').trim(),
		product_gift_id: String(src.product_gift_id || env.STRIPE_PRODUCT_GIFT_ID || '').trim(),
		course_products: normalizeProductMap(src.course_products),
		slot_products: normalizeProductMap(src.slot_products)
	};
}

export function getPaymentConfig(settings = {}) {
	return normalizePaymentConfig(settings?.payment || {});
}

export function isStripeConfigured() {
	return Boolean(String(env.STRIPE_SECRET_KEY || '').trim());
}

function stripeSecret() {
	const secret = String(env.STRIPE_SECRET_KEY || '').trim();
	if (!secret) throw new Error('Stripe n’est pas configuré.');
	return secret;
}

export async function stripeApi(path, { method = 'GET', body = null } = {}) {
	const res = await fetch(`https://api.stripe.com/v1${path}`, {
		method,
		headers: {
			authorization: `Bearer ${stripeSecret()}`,
			...(body !== null ? { 'content-type': 'application/x-www-form-urlencoded' } : {})
		},
		body: body ?? undefined,
		signal: AbortSignal.timeout(15000)
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) {
		const error = new Error(data?.error?.message || `Erreur Stripe (${res.status}).`);
		error.status = res.status;
		error.stripe = data?.error || null;
		throw error;
	}
	return data;
}

export function parisTodayIso(date = new Date()) {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Paris',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(date);
}

export function shiftIsoDate(iso, days) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').slice(0, 10));
	if (!match) return '';
	const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
	d.setUTCDate(d.getUTCDate() + Number(days || 0));
	return d.toISOString().slice(0, 10);
}

export function computeRefundDeadline(appointment = {}, paymentConfig = {}, options = {}) {
	const config = normalizePaymentConfig(paymentConfig);
	if (appointment?.gift) {
		const paidAt = options.paidAt || appointment?.paid_at;
		if (!paidAt) return '';
		return shiftIsoDate(String(paidAt).slice(0, 10), config.gift_refund_days);
	}
	const day = String(appointment?.date || '').slice(0, 10);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
	return shiftIsoDate(day, -config.refund_days);
}

export function resolveAppointmentAmount(appointment = {}, paymentConfig = {}, catalog = null) {
	const config = normalizePaymentConfig(paymentConfig);
	const participants = Math.max(1, Math.floor(Number(appointment?.participants) || 1));
	const storedUnit = Math.round(Number(appointment?.unit_price_cents) || 0);
	const storedBase = Math.round(Number(appointment?.base_price_cents) || 0);
	const storedSurcharge = Math.round(Number(appointment?.slot_surcharge_cents) || 0);

	if (storedUnit > 0) {
		let basePriceCents = storedUnit;
		let slotSurchargeCents = 0;
		if (storedBase > 0 || storedSurcharge > 0) {
			slotSurchargeCents = Math.max(0, storedSurcharge);
			basePriceCents = storedBase > 0 ? storedBase : Math.max(0, storedUnit - slotSurchargeCents);
		} else if (catalog) {
			const priced = resolveBookingPrice(catalog, {
				course: appointment?.course,
				slot: appointmentSlotId(appointment),
				gift: Boolean(appointment?.gift),
				fallbackCoursePriceCents: config.price_cents
			});
			if (priced.unitPriceCents === storedUnit) {
				basePriceCents = priced.basePriceCents;
				slotSurchargeCents = priced.slotSurchargeCents;
			}
		}
		return {
			participants,
			basePriceCents,
			slotSurchargeCents,
			unitPriceCents: storedUnit,
			amountCents: storedUnit * participants
		};
	}

	const priced = catalog
		? resolveBookingPrice(catalog, {
				course: appointment?.course,
				slot: appointmentSlotId(appointment),
				gift: Boolean(appointment?.gift),
				fallbackCoursePriceCents: config.price_cents
			})
		: { basePriceCents: config.price_cents, slotSurchargeCents: 0, unitPriceCents: config.price_cents };
	return {
		participants,
		basePriceCents: priced.basePriceCents,
		slotSurchargeCents: priced.slotSurchargeCents,
		unitPriceCents: priced.unitPriceCents,
		amountCents: priced.unitPriceCents * participants
	};
}

export function generatePaymentToken() {
	return randomBytes(18).toString('base64url');
}

export function paymentTokenMatches(appointment, token) {
	const expected = String(appointment?.payment_token || '');
	const given = String(token || '');
	if (!expected || !given) return false;
	const a = Buffer.from(expected);
	const b = Buffer.from(given);
	return a.length === b.length && timingSafeEqual(a, b);
}

export function buildPaymentUrl(appointment, siteUrl = '') {
	const base = String(siteUrl || env.PUBLIC_SITE_URL || 'https://couleursenmosaique.fr').replace(/\/+$/, '');
	const reference = encodeURIComponent(String(appointment?.reference || '').trim());
	const token = encodeURIComponent(String(appointment?.payment_token || '').trim());
	return `${base}/paiement/${reference}${token ? `?token=${token}` : ''}`;
}

function escapeFilter(value) {
	return String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

async function postCheckoutSession(params) {
	const body = params.toString().replace(/%7BCHECKOUT_SESSION_ID%7D/gi, '{CHECKOUT_SESSION_ID}');
	return stripeApi('/checkout/sessions', { method: 'POST', body });
}

export async function createCheckoutSession(appointment, { siteUrl = '' } = {}) {
	if (!isStripeConfigured()) throw new Error('Stripe n’est pas configuré.');
	const settings = await getSiteSettings();
	const config = getPaymentConfig(settings);
	const catalog = normalizeCatalog(settings.catalog);
	const amount = resolveAppointmentAmount(appointment, config, catalog);
	const reference = String(appointment.reference || '').trim();
	const token = String(appointment.payment_token || '').trim();
	const base = String(siteUrl || env.PUBLIC_SITE_URL || 'https://couleursenmosaique.fr').replace(/\/+$/, '');
	const successUrl = `${base}/paiement/${encodeURIComponent(reference)}?token=${encodeURIComponent(token)}&session_id={CHECKOUT_SESSION_ID}`;
	const cancelUrl = `${base}/paiement/${encodeURIComponent(reference)}?token=${encodeURIComponent(token)}&canceled=1`;

	const courseRecord = getCourse(catalog, appointment.course);
	const courseId = courseRecord?.id || '';
	const courseLabel = courseRecord?.label || String(appointment.course || '').trim() || 'Cours de mosaïque';
	const mapping = courseId ? config.course_products?.[courseId] : null;
	const productName = appointment.gift
		? `Bon cadeau — ${courseLabel}`
		: `${courseLabel} — Couleurs En Mosaïque`;
	const slotLabel = appointment.gift
		? ''
		: getSlotLabel(catalog, appointmentSlotId(appointment), null) || 'créneau';
	const legacyProductId = appointment.gift
		? config.product_gift_id || config.product_course_id
		: config.product_course_id;

	const buildParams = ({ useStripeRefs }) => {
		const params = new URLSearchParams();
		params.set('mode', 'payment');
		params.set('success_url', successUrl);
		params.set('cancel_url', cancelUrl);
		params.set('customer_email', String(appointment.email || '').trim());
		params.set('client_reference_id', reference);
		params.set('locale', 'fr');
		params.set('metadata[appointment_id]', String(appointment.id || ''));
		params.set('metadata[reference]', reference);
		params.set('payment_intent_data[metadata][appointment_id]', String(appointment.id || ''));
		params.set('payment_intent_data[metadata][reference]', reference);

		const coursePriceId =
			useStripeRefs &&
			mapping?.price_id &&
			Number(mapping.price_cents) === Number(amount.basePriceCents)
				? mapping.price_id
				: '';
		const productId = useStripeRefs
			? String(mapping?.product_id || legacyProductId || '').trim()
			: '';
		params.set('line_items[0][quantity]', String(amount.participants));
		if (coursePriceId) {
			params.set('line_items[0][price]', coursePriceId);
		} else {
			params.set('line_items[0][price_data][currency]', config.currency);
			params.set('line_items[0][price_data][unit_amount]', String(amount.basePriceCents));
			if (productId) params.set('line_items[0][price_data][product]', productId);
			else params.set('line_items[0][price_data][product_data][name]', productName);
		}

		if (amount.slotSurchargeCents > 0) {
			params.set('line_items[1][quantity]', String(amount.participants));
			const slotId = appointmentSlotId(appointment);
			const slotMapping = slotId ? config.slot_products?.[slotId] : null;
			const slotPriceId =
				useStripeRefs &&
				slotMapping?.price_id &&
				Number(slotMapping.price_cents) === Number(amount.slotSurchargeCents)
					? slotMapping.price_id
					: '';
			if (slotPriceId) {
				params.set('line_items[1][price]', slotPriceId);
			} else {
				params.set('line_items[1][price_data][currency]', config.currency);
				params.set('line_items[1][price_data][unit_amount]', String(amount.slotSurchargeCents));
				params.set(
					'line_items[1][price_data][product_data][name]',
					`Supplément créneau — ${slotLabel}`
				);
			}
		}
		return params;
	};

	let session;
	try {
		session = await postCheckoutSession(buildParams({ useStripeRefs: true }));
	} catch (error) {
		// Si le produit ou le tarif Stripe n'existe plus (changement de mode test/live),
		// on retombe sur des lignes définies à la volée avec les tarifs du site.
		if (
			error?.stripe?.code === 'resource_missing' ||
			/No such (product|price)/i.test(error?.message || '')
		) {
			session = await postCheckoutSession(buildParams({ useStripeRefs: false }));
		} else {
			throw error;
		}
	}

	try {
		await pbUpdate('appointments', appointment.id, {
			stripe_session_id: session.id,
			base_price_cents: amount.basePriceCents,
			slot_surcharge_cents: amount.slotSurchargeCents,
			unit_price_cents: amount.unitPriceCents,
			amount_cents: amount.amountCents,
			currency: config.currency
		});
	} catch (error) {
		console.warn('[stripe] session créée mais non enregistrée sur le rendez-vous :', error?.message || error);
	}
	return { session, amount, config };
}

export async function syncCheckoutSession(sessionId) {
	if (!isStripeConfigured() || !sessionId) return { ok: false, paid: false, reason: 'not_configured' };
	const session = await stripeApi(`/checkout/sessions/${encodeURIComponent(sessionId)}`);
	if (!session || session.object !== 'checkout.session') {
		return { ok: false, paid: false, reason: 'invalid_session' };
	}
	const appointmentId = session.metadata?.appointment_id || '';
	const reference = session.client_reference_id || session.metadata?.reference || '';
	let appointment = null;
	if (appointmentId) {
		appointment = await pbGetOne('appointments', appointmentId).catch(() => null);
	}
	if (!appointment && reference) {
		const list = await pbList('appointments', {
			perPage: 1,
			filter: `reference = "${escapeFilter(reference)}"`
		});
		appointment = list.items?.[0] || null;
	}
	if (!appointment) return { ok: false, paid: false, reason: 'appointment_not_found' };
	if (session.payment_status === 'paid') {
		const record = await markAppointmentPaid(appointment, session);
		return { ok: true, paid: true, record, session };
	}
	return { ok: true, paid: false, appointment, session };
}

export async function markAppointmentPaid(appointment, session = {}) {
	if (!appointment?.id) throw new Error('Rendez-vous introuvable.');
	if (appointment.payment_status === 'paid' && appointment.status !== 'awaiting_payment') return appointment;
	const settings = await getSiteSettings();
	const config = getPaymentConfig(settings);
	const paidAt = new Date().toISOString();
	const paidDay = parisTodayIso(new Date(paidAt));
	const participants = Math.max(1, Math.floor(Number(appointment.participants) || 1));
	const sessionAmount = Math.round(Number(session.amount_total) || 0);
	const unitPriceCents =
		Number(appointment.unit_price_cents) > 0
			? Math.round(Number(appointment.unit_price_cents))
			: sessionAmount > 0
				? Math.round(sessionAmount / participants)
				: config.price_cents;
	const amountCents = sessionAmount > 0 ? sessionAmount : unitPriceCents * participants;
	const paymentIntent =
		typeof session.payment_intent === 'string'
			? session.payment_intent
			: session.payment_intent?.id || appointment.stripe_payment_intent_id || '';
	const cancelled = appointment.status === 'cancelled';
	const data = {
		status: cancelled ? 'cancelled' : 'confirmed',
		payment_status: 'paid',
		paid_at: paidAt,
		stripe_payment_intent_id: paymentIntent,
		stripe_session_id: session.id || appointment.stripe_session_id || '',
		unit_price_cents: unitPriceCents,
		amount_cents: amountCents,
		currency: session.currency || appointment.currency || config.currency,
		refund_deadline: computeRefundDeadline(
			{ ...appointment, gift: Boolean(appointment.gift) },
			config,
			{ paidAt: paidDay }
		)
	};
	if (!appointment.payment_token) data.payment_token = generatePaymentToken();
	const record = await pbUpdate('appointments', appointment.id, data);
	if (!cancelled) {
		sendAppointmentEmail('confirmed', record).catch(() => {});
		await maybeSendGiftNotification(record);
	}
	return record;
}

export async function maybeSendGiftNotification(appointment, { force = false } = {}) {
	if (!appointment?.gift || !appointment.notify_recipient || !appointment.recipient_email) {
		return { sent: false, skipped: true, reason: 'not_requested' };
	}
	if (!force && appointment.recipient_notified_at) {
		return { sent: false, skipped: true, reason: 'already_sent' };
	}
	if (!force && appointment.payment_status !== 'paid') {
		return { sent: false, skipped: true, reason: 'unpaid' };
	}
	const due = String(appointment.recipient_notify_date || '').slice(0, 10);
	if (!force && due && due > parisTodayIso()) {
		return { sent: false, skipped: true, reason: 'scheduled' };
	}
	const result = await sendAppointmentEmail('gift_notification', appointment);
	if (result?.sent) {
		const notifiedAt = new Date().toISOString();
		try {
			await pbUpdate('appointments', appointment.id, { recipient_notified_at: notifiedAt });
			appointment.recipient_notified_at = notifiedAt;
		} catch (error) {
			console.warn('[mail] notification cadeau envoyée mais non marquée :', error?.message || error);
		}
	}
	return result;
}

export function buildPaymentRequestUpdates(appointment, paymentConfig, catalog = null) {
	const config = normalizePaymentConfig(paymentConfig);
	const participants = Math.max(1, Math.floor(Number(appointment.participants) || 1));
	const priced = catalog
		? resolveBookingPrice(catalog, {
				course: appointment.course,
				slot: appointmentSlotId(appointment),
				gift: Boolean(appointment.gift),
				fallbackCoursePriceCents: config.price_cents
			})
		: { basePriceCents: config.price_cents, slotSurchargeCents: 0, unitPriceCents: config.price_cents };
	return {
		status: 'awaiting_payment',
		payment_status: appointment.payment_status === 'paid' ? 'paid' : 'unpaid',
		payment_token: appointment.payment_token || generatePaymentToken(),
		base_price_cents: priced.basePriceCents,
		slot_surcharge_cents: priced.slotSurchargeCents,
		unit_price_cents: priced.unitPriceCents,
		amount_cents: priced.unitPriceCents * participants,
		currency: config.currency,
		refund_deadline: computeRefundDeadline(appointment, config)
	};
}

export async function sendPaymentRequestEmail(appointment) {
	const mail = await sendAppointmentEmail('payment_request', appointment);
	if (mail?.sent) {
		try {
			const updated = await pbUpdate('appointments', appointment.id, {
				payment_request_sent_at: new Date().toISOString()
			});
			return { ...mail, record: updated };
		} catch (error) {
			console.warn('[mail] e-mail de paiement envoyé mais non horodaté :', error?.message || error);
		}
	}
	return mail;
}

export async function preparePaymentRequest(appointment) {
	const settings = await getSiteSettings();
	const config = getPaymentConfig(settings);
	const updates = buildPaymentRequestUpdates(appointment, config, settings.catalog);
	const record = await pbUpdate('appointments', appointment.id, updates);
	const mail = await sendPaymentRequestEmail(record);
	return { record, mail };
}

async function persistPaymentConfig(payment) {
	const rows = await pbList('site_data', { perPage: 1, filter: 'key = "payment"' });
	const row = rows.items?.[0] || null;
	if (row) {
		await pbUpdate('site_data', row.id, { key: 'payment', published: payment });
	} else {
		await pbCreate('site_data', { key: 'payment', published: payment });
	}
	invalidateContentCache();
}

/**
 * Crée ou met à jour un produit Stripe par cours (tarif de base) et par créneau
 * avec supplément, avec leurs prix par défaut. Les identifiants sont conservés
 * dans site_data.payment (course_products et slot_products).
 */
export async function syncStripeCatalogProducts(catalog, paymentConfig = null) {
	const normalizedCatalog = normalizeCatalog(catalog);
	const config = normalizePaymentConfig(
		paymentConfig || getPaymentConfig(await getSiteSettings())
	);
	if (!isStripeConfigured()) {
		return {
			synced: false,
			reason: 'not_configured',
			results: [],
			courseProducts: config.course_products,
			slotProducts: config.slot_products,
			config
		};
	}
	const siteUrl = String(env.PUBLIC_SITE_URL || 'https://couleursenmosaique.fr').replace(/\/+$/, '');
	let existingProducts = [];
	try {
		const list = await stripeApi('/products?limit=100');
		existingProducts = Array.isArray(list?.data) ? list.data : [];
	} catch (error) {
		console.warn('[stripe] liste des produits indisponible :', error?.message || error);
	}

	const courseMapping = { ...config.course_products };
	const slotMapping = { ...config.slot_products };
	const results = [];

	const archiveProduct = async (productId) => {
		const id = String(productId || '').trim();
		if (!id) return;
		try {
			await stripeApi(`/products/${encodeURIComponent(id)}`, {
				method: 'POST',
				body: new URLSearchParams({ active: 'false' }).toString()
			});
		} catch {
			// produit déjà archivé ou introuvable
		}
	};

	const syncEntity = async ({
		map,
		id,
		keyPrefix,
		metadataField,
		name,
		priceCents,
		active
	}) => {
		const key = `${keyPrefix}:${id}`;
		const entry = map[id] || {
			product_id: '',
			price_id: '',
			price_cents: 0,
			synced_at: ''
		};
		let productId = String(entry.product_id || '').trim();
		if (!productId) {
			const found = existingProducts.find((item) => item?.metadata?.cem_key === key);
			if (found?.id) productId = found.id;
		}

		const productParams = new URLSearchParams();
		productParams.set('name', name);
		productParams.set('metadata[cem_key]', key);
		productParams.set(`metadata[${metadataField}]`, id);
		productParams.set('metadata[site]', siteUrl);
		productParams.set('active', active ? 'true' : 'false');

		let product = null;
		if (productId) {
			try {
				product = await stripeApi(`/products/${encodeURIComponent(productId)}`, {
					method: 'POST',
					body: productParams.toString()
				});
			} catch (error) {
				if (
					error?.stripe?.code === 'resource_missing' ||
					error?.status === 404 ||
					/No such product/i.test(error?.message || '')
				) {
					productId = '';
				} else {
					throw error;
				}
			}
		}
		if (!product) {
			product = await stripeApi('/products', {
				method: 'POST',
				body: productParams.toString()
			});
			productId = product.id;
		}

		let priceId = String(entry.price_id || '').trim();
		const previousPriceId = priceId;
		const priceChanged =
			!priceId ||
			Number(entry.price_cents) !== Number(priceCents) ||
			String(entry.product_id || '') !== productId;
		if (priceChanged) {
			const priceParams = new URLSearchParams();
			priceParams.set('product', productId);
			priceParams.set('unit_amount', String(priceCents));
			priceParams.set('currency', config.currency);
			const price = await stripeApi('/prices', {
				method: 'POST',
				body: priceParams.toString()
			});
			priceId = price.id;
			await stripeApi(`/products/${encodeURIComponent(productId)}`, {
				method: 'POST',
				body: new URLSearchParams({ default_price: priceId }).toString()
			});
			if (previousPriceId && previousPriceId !== priceId) {
				try {
					// Un tarif par défaut ne peut être archivé qu'après le changement de default_price.
					await stripeApi(`/prices/${encodeURIComponent(previousPriceId)}`, {
						method: 'POST',
						body: new URLSearchParams({ active: 'false' }).toString()
					});
				} catch {
					// ancien tarif déjà archivé ou introuvable
				}
			}
		} else if (product.default_price !== priceId) {
			try {
				await stripeApi(`/products/${encodeURIComponent(productId)}`, {
					method: 'POST',
					body: new URLSearchParams({ default_price: priceId }).toString()
				});
			} catch {
				// le prix par défaut sera resynchronisé au prochain enregistrement
			}
		}

		map[id] = {
			product_id: productId,
			price_id: priceId,
			price_cents: priceCents,
			synced_at: new Date().toISOString()
		};
		return { productId, priceId };
	};

	const validCourseIds = new Set();
	for (const course of normalizedCatalog.courses) {
		validCourseIds.add(course.id);
		try {
			const synced = await syncEntity({
				map: courseMapping,
				id: course.id,
				keyPrefix: 'course',
				metadataField: 'cem_course_id',
				name: `${course.label} — Couleurs En Mosaïque`,
				priceCents: course.price_cents,
				active: course.active !== false
			});
			results.push({
				type: 'course',
				courseId: course.id,
				courseLabel: course.label,
				...synced,
				priceCents: course.price_cents,
				ok: true
			});
		} catch (error) {
			results.push({
				type: 'course',
				courseId: course.id,
				courseLabel: course.label,
				ok: false,
				error: error?.message || String(error)
			});
		}
	}
	for (const [courseId, entry] of Object.entries(courseMapping)) {
		if (validCourseIds.has(courseId)) continue;
		await archiveProduct(entry?.product_id);
		delete courseMapping[courseId];
	}

	const validSlotIds = new Set();
	for (const slot of normalizedCatalog.slots) {
		const surcharge = Math.max(0, Math.round(Number(slot.price_cents) || 0));
		if (surcharge <= 0) {
			if (slotMapping[slot.id]) {
				await archiveProduct(slotMapping[slot.id]?.product_id);
				delete slotMapping[slot.id];
			}
			continue;
		}
		validSlotIds.add(slot.id);
		try {
			const synced = await syncEntity({
				map: slotMapping,
				id: slot.id,
				keyPrefix: 'slot',
				metadataField: 'cem_slot_id',
				name: `Supplément créneau — ${slot.label}`,
				priceCents: surcharge,
				active: slot.active !== false
			});
			results.push({
				type: 'slot',
				slotId: slot.id,
				slotLabel: slot.label,
				...synced,
				priceCents: surcharge,
				ok: true
			});
		} catch (error) {
			results.push({
				type: 'slot',
				slotId: slot.id,
				slotLabel: slot.label,
				ok: false,
				error: error?.message || String(error)
			});
		}
	}
	for (const [slotId, entry] of Object.entries(slotMapping)) {
		if (validSlotIds.has(slotId)) continue;
		await archiveProduct(entry?.product_id);
		delete slotMapping[slotId];
	}

	const nextConfig = normalizePaymentConfig({
		...config,
		course_products: courseMapping,
		slot_products: slotMapping
	});
	try {
		await persistPaymentConfig(nextConfig);
	} catch (error) {
		console.warn('[stripe] identifiants des produits catalogue non enregistrés :', error?.message || error);
	}
	return {
		synced: results.every((item) => item.ok),
		results,
		courseProducts: nextConfig.course_products,
		slotProducts: nextConfig.slot_products,
		config: nextConfig
	};
}

export async function syncStripeCatalogPrice(priceCents, paymentConfig = null) {
	if (!isStripeConfigured()) return { synced: false, reason: 'not_configured', results: [] };
	const config = normalizePaymentConfig(
		paymentConfig || getPaymentConfig(await getSiteSettings())
	);
	const productIds = [config.product_course_id, config.product_gift_id].filter(Boolean);
	if (!productIds.length) return { synced: false, reason: 'no_products', results: [] };
	const results = [];
	for (const productId of productIds) {
		try {
			const priceParams = new URLSearchParams({
				product: productId,
				unit_amount: String(priceCents),
				currency: config.currency
			});
			const price = await stripeApi('/prices', { method: 'POST', body: priceParams.toString() });
			const updateParams = new URLSearchParams({ default_price: price.id });
			await stripeApi(`/products/${encodeURIComponent(productId)}`, {
				method: 'POST',
				body: updateParams.toString()
			});
			results.push({ productId, priceId: price.id, ok: true });
		} catch (error) {
			results.push({ productId, ok: false, error: error?.message || String(error) });
		}
	}
	return { synced: results.every((item) => item.ok), results };
}

export function verifyStripeWebhookSignature(payload, signatureHeader, secret) {
	const raw = String(payload || '');
	const header = String(signatureHeader || '');
	const expectedSecret = String(secret || '').trim();
	if (!raw || !header || !expectedSecret) return false;
	let timestamp = '';
	const signatures = [];
	for (const part of header.split(',')) {
		const [key, value] = part.split('=');
		if (key === 't') timestamp = value;
		if (key === 'v1' && value) signatures.push(value);
	}
	const ts = Number(timestamp);
	if (!Number.isFinite(ts) || !signatures.length) return false;
	if (Math.abs(Date.now() / 1000 - ts) > 300) return false;
	const expected = createHmac('sha256', expectedSecret).update(`${timestamp}.${raw}`).digest('hex');
	const expectedBuf = Buffer.from(expected);
	return signatures.some((sig) => {
		const buf = Buffer.from(String(sig));
		return buf.length === expectedBuf.length && timingSafeEqual(buf, expectedBuf);
	});
}
