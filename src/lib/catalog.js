import { SLOT_LABELS } from './appointment-labels.js';

/**
 * Catalogue des cours, créneaux et jeux de créneaux.
 * Module pur partagé entre le site, l'administration, les e-mails et l'IA.
 */

export const DEFAULT_COURSE_PRICE_CENTS = 2800;
export const DEFAULT_SATURDAY_MORNING_SURCHARGE_CENTS = 600;

export const DEFAULT_CATALOG = {
	slots: [
		{ id: 'matin', label: 'Matin en semaine (9h30 – 12h)', price_cents: 0, active: true },
		{
			id: 'samedi_matin',
			label: 'Samedi matin (9h30 – 12h)',
			price_cents: DEFAULT_SATURDAY_MORNING_SURCHARGE_CENTS,
			active: true
		},
		{ id: 'samedi_apresmidi', label: 'Samedi après-midi (14h – 17h)', price_cents: 0, active: true }
	],
	slot_sets: [
		{
			id: 'standard',
			label: 'Créneaux standard',
			slot_ids: ['matin', 'samedi_matin', 'samedi_apresmidi']
		}
	],
	courses: [
		{
			id: 'cours-adulte',
			label: 'Cours adulte',
			price_cents: DEFAULT_COURSE_PRICE_CENTS,
			slot_set_ids: ['standard'],
			active: true
		},
		{
			id: 'cours-enfant',
			label: 'Cours enfant (à partir de 7 ans)',
			price_cents: DEFAULT_COURSE_PRICE_CENTS,
			slot_set_ids: ['standard'],
			active: true
		},
		{
			id: 'cours-duo-famille',
			label: 'Cours duo / famille',
			price_cents: DEFAULT_COURSE_PRICE_CENTS,
			slot_set_ids: ['standard'],
			active: true
		},
		{
			id: 'groupe',
			label: 'Groupe (sur demande)',
			price_cents: DEFAULT_COURSE_PRICE_CENTS,
			slot_set_ids: ['standard'],
			active: true
		}
	]
};

export const DEFAULT_SLOT_VALUES = ['matin', 'samedi_matin', 'samedi_apresmidi'];

const SATURDAY_MORNING_SLOT_IDS = new Set(['samedi_matin', 'samedi-matin']);

function parsePriceCents(value, fallback, min = 0, max = 1000000) {
	if (value === undefined || value === null || value === '') return fallback;
	const cents = Math.round(Number(value));
	if (!Number.isFinite(cents)) return fallback;
	return Math.max(min, Math.min(max, cents));
}

export function defaultSlotSurchargeCents(slotId) {
	return SATURDAY_MORNING_SLOT_IDS.has(String(slotId || '').trim())
		? DEFAULT_SATURDAY_MORNING_SURCHARGE_CENTS
		: 0;
}

export function formatCatalogPrice(cents) {
	const amount = Math.max(0, Math.round(Number(cents) || 0)) / 100;
	return `${amount.toFixed(2).replace('.', ',')} €`;
}

function cleanText(value, max = 200) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

export function slugifyCatalogId(value, fallback = 'element') {
	const slug = String(value ?? '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
	return slug || fallback;
}

function uniqueId(base, used) {
	const root = slugifyCatalogId(base, 'element');
	let candidate = root;
	let counter = 2;
	while (used.has(candidate)) {
		candidate = `${root}-${counter}`;
		counter += 1;
	}
	used.add(candidate);
	return candidate;
}

export function normalizeCatalog(input) {
	const src = input && typeof input === 'object' ? input : {};
	const inputSlots = Array.isArray(src.slots) ? src.slots : DEFAULT_CATALOG.slots;
	const usedSlots = new Set();
	const slots = [];
	for (const item of inputSlots.slice(0, 100)) {
		if (!item || typeof item !== 'object') continue;
		const label = cleanText(item.label, 160);
		if (!label) continue;
		const id = uniqueId(cleanText(item.id, 80) || label, usedSlots);
		const priceCents = parsePriceCents(item.price_cents, defaultSlotSurchargeCents(id), 0);
		slots.push({ id, label, price_cents: priceCents, active: item.active !== false });
	}
	const normalizedSlots = slots.length
		? slots
		: structuredClone(DEFAULT_CATALOG.slots);
	const validSlotIds = new Set(normalizedSlots.map((slot) => slot.id));

	const inputSets = Array.isArray(src.slot_sets) ? src.slot_sets : DEFAULT_CATALOG.slot_sets;
	const usedSets = new Set();
	const slotSets = [];
	for (const item of inputSets.slice(0, 100)) {
		if (!item || typeof item !== 'object') continue;
		const label = cleanText(item.label, 160);
		if (!label) continue;
		const id = uniqueId(cleanText(item.id, 80) || label, usedSets);
		const slotIds = Array.isArray(item.slot_ids)
			? Array.from(
					new Set(
						item.slot_ids
							.map((slotId) => cleanText(slotId, 80))
							.filter((slotId) => validSlotIds.has(slotId))
					)
				)
			: [];
		slotSets.push({ id, label, slot_ids: slotIds });
	}
	const validSetIds = new Set(slotSets.map((set) => set.id));

	const inputCourses = Array.isArray(src.courses) ? src.courses : DEFAULT_CATALOG.courses;
	const usedCourses = new Set();
	const courses = [];
	for (const item of inputCourses.slice(0, 100)) {
		if (!item || typeof item !== 'object') continue;
		const label = cleanText(item.label, 160);
		if (!label) continue;
		const id = uniqueId(cleanText(item.id, 80) || label, usedCourses);
		const setIds = Array.isArray(item.slot_set_ids)
			? Array.from(
					new Set(
						item.slot_set_ids
							.map((setId) => cleanText(setId, 80))
							.filter((setId) => validSetIds.has(setId))
					)
				)
			: [];
		const priceCents = parsePriceCents(
			item.price_cents,
			DEFAULT_COURSE_PRICE_CENTS,
			100,
			1000000
		);
		courses.push({
			id,
			label,
			price_cents: priceCents,
			slot_set_ids: setIds,
			active: item.active !== false
		});
	}
	const normalizedCourses = courses.length
		? courses
		: structuredClone(DEFAULT_CATALOG.courses);

	return {
		slots: normalizedSlots,
		slot_sets: slotSets,
		courses: normalizedCourses
	};
}

export function getActiveSlots(catalog) {
	const normalized = normalizeCatalog(catalog);
	return normalized.slots.filter((slot) => slot.active !== false);
}

export function getActiveCourses(catalog) {
	const normalized = normalizeCatalog(catalog);
	return normalized.courses.filter((course) => course.active !== false);
}

export function getSlotById(catalog, slotId) {
	const normalized = normalizeCatalog(catalog);
	return normalized.slots.find((slot) => slot.id === slotId) || null;
}

export function getSlotLabel(catalog, slotId, fallbackLabels = null) {
	const slot = getSlotById(catalog, slotId);
	if (slot?.label) return slot.label;
	const fallback = fallbackLabels || SLOT_LABELS;
	if (fallback && fallback[slotId]) return fallback[slotId];
	return String(slotId || '');
}

export function appointmentSlotId(appointment) {
	if (!appointment || typeof appointment !== 'object') return String(appointment || '').trim();
	return String(appointment.slot_key || appointment.slot || '').trim();
}

export function legacySlotValue(slotId) {
	const id = String(slotId || '').trim();
	return Object.prototype.hasOwnProperty.call(SLOT_LABELS, id) ? id : '';
}

export function getCourse(catalog, value) {
	const normalized = normalizeCatalog(catalog);
	const key = String(value ?? '').trim();
	if (!key) return null;
	return (
		normalized.courses.find((course) => course.label === key) ||
		normalized.courses.find((course) => course.id === key) ||
		null
	);
}

export function getSlotsForCourse(catalog, courseValue) {
	const normalized = normalizeCatalog(catalog);
	const activeSlots = normalized.slots.filter((slot) => slot.active !== false);
	const course = getCourse(normalized, courseValue);
	if (course) {
		const allowedSlotIds = new Set();
		for (const setId of course.slot_set_ids || []) {
			const set = normalized.slot_sets.find((item) => item.id === setId);
			for (const slotId of set?.slot_ids || []) allowedSlotIds.add(slotId);
		}
		if (allowedSlotIds.size) {
			return activeSlots.filter((slot) => allowedSlotIds.has(slot.id));
		}
	}
	return activeSlots;
}

export function isSlotAllowedForCourse(catalog, courseValue, slotId) {
	const slots = getSlotsForCourse(catalog, courseValue);
	return slots.some((slot) => slot.id === slotId);
}

export function getCoursePriceCents(catalog, courseValue, fallback = DEFAULT_COURSE_PRICE_CENTS) {
	const course = getCourse(catalog, courseValue);
	const price = Math.round(Number(course?.price_cents));
	if (course && Number.isFinite(price) && price > 0) return Math.max(100, Math.min(1000000, price));
	const fallbackPrice = Math.round(Number(fallback));
	return Number.isFinite(fallbackPrice) && fallbackPrice > 0 ? fallbackPrice : DEFAULT_COURSE_PRICE_CENTS;
}

export function getSlotSurchargeCents(catalog, slotId) {
	const slot = getSlotById(catalog, slotId);
	const price = Math.round(Number(slot?.price_cents));
	if (slot && Number.isFinite(price)) return Math.max(0, Math.min(1000000, price));
	return 0;
}

/**
 * Prix de départ du catalogue (cours actif le moins cher). Utilisé comme
 * affichage par défaut des formulaires de réservation tant qu'aucun cours
 * n'est sélectionné, afin de ne jamais retomber sur un ancien tarif codé en dur.
 */
export function getStartingCoursePriceCents(catalog, fallback = DEFAULT_COURSE_PRICE_CENTS) {
	const prices = getActiveCourses(catalog)
		.map((course) => Math.round(Number(course?.price_cents)))
		.filter((price) => Number.isFinite(price) && price > 0)
		.map((price) => Math.max(100, Math.min(1000000, price)));
	if (prices.length) return Math.min(...prices);
	const fallbackPrice = Math.round(Number(fallback));
	return Number.isFinite(fallbackPrice) && fallbackPrice > 0
		? Math.max(100, Math.min(1000000, fallbackPrice))
		: DEFAULT_COURSE_PRICE_CENTS;
}

export function getActiveCoursePriceRange(catalog) {
	const prices = getActiveCourses(catalog)
		.map((course) => Math.round(Number(course?.price_cents)))
		.filter((price) => Number.isFinite(price) && price > 0)
		.map((price) => Math.max(100, Math.min(1000000, price)));
	if (!prices.length) return { min: 0, max: 0, varies: false };
	const min = Math.min(...prices);
	const max = Math.max(...prices);
	return { min, max, varies: min !== max };
}

export function resolveBookingPrice(
	catalog,
	{ course = '', slot = '', gift = false, fallbackCoursePriceCents = DEFAULT_COURSE_PRICE_CENTS } = {}
) {
	const basePriceCents = getCoursePriceCents(catalog, course, fallbackCoursePriceCents);
	const slotSurchargeCents = gift ? 0 : getSlotSurchargeCents(catalog, slot);
	return {
		basePriceCents,
		slotSurchargeCents,
		unitPriceCents: basePriceCents + slotSurchargeCents
	};
}

export function catalogPromptText(catalog) {
	const normalized = normalizeCatalog(catalog);
	const slotById = new Map(normalized.slots.map((slot) => [slot.id, slot]));
	const setById = new Map(normalized.slot_sets.map((set) => [set.id, set]));
	const lines = [];
	const activeCourses = normalized.courses.filter((course) => course.active !== false);
	lines.push('Cours proposés (prix par personne, hors supplément de créneau) :');
	for (const course of activeCourses) {
		const slots = [];
		for (const setId of course.slot_set_ids || []) {
			const set = setById.get(setId);
			if (!set) continue;
			const names = (set.slot_ids || [])
				.map((slotId) => slotById.get(slotId)?.label)
				.filter(Boolean);
			if (names.length) slots.push(`${set.label} : ${names.join(', ')}`);
		}
		lines.push(
			`- ${course.label} : ${formatCatalogPrice(course.price_cents)} par personne${slots.length ? ` — ${slots.join(' ; ')}` : ''}`
		);
	}
	lines.push('Jeux de créneaux :');
	for (const set of normalized.slot_sets) {
		const names = (set.slot_ids || [])
			.map((slotId) => slotById.get(slotId)?.label)
			.filter(Boolean);
		lines.push(`- ${set.label} : ${names.join(', ') || 'aucun créneau'}`);
	}
	lines.push('Créneaux (supplément ajouté au prix du cours, par personne) :');
	for (const slot of normalized.slots) {
		const surcharge = Math.round(Number(slot.price_cents) || 0);
		lines.push(
			`- ${slot.id} : ${slot.label} — ${surcharge > 0 ? `supplément ${formatCatalogPrice(surcharge)}` : 'sans supplément'}${slot.active === false ? ' (inactif)' : ''}`
		);
	}
	lines.push('Bon cadeau : prix du cours choisi, sans supplément de créneau.');
	return lines.join('\n');
}
