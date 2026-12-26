/**
 * Configuration de l'assistant IA (admin uniquement).
 * Module pur partagé entre le serveur, l'administration et les scripts.
 */

export const AI_WEEKDAYS = [
	{ value: 1, label: 'Lun' },
	{ value: 2, label: 'Mar' },
	{ value: 3, label: 'Mer' },
	{ value: 4, label: 'Jeu' },
	{ value: 5, label: 'Ven' },
	{ value: 6, label: 'Sam' },
	{ value: 7, label: 'Dim' }
];

export const AI_WEEKDAY_LABELS = {
	1: 'lundi',
	2: 'mardi',
	3: 'mercredi',
	4: 'jeudi',
	5: 'vendredi',
	6: 'samedi',
	7: 'dimanche'
};

export const AI_SLOT_DAY_FIELDS = [
	{ slot: 'matin', key: 'matin_days', label: 'Matin en semaine (9h30 – 12h)' },
	{ slot: 'samedi_matin', key: 'samedi_matin_days', label: 'Samedi matin (9h30 – 12h)' },
	{
		slot: 'samedi_apresmidi',
		key: 'samedi_apresmidi_days',
		label: 'Samedi après-midi (14h – 17h)'
	}
];

export const DEFAULT_SLOT_DAYS = {
	matin: [1, 2, 3, 4, 5],
	samedi_matin: [6],
	samedi_apresmidi: [6]
};

export const FALLBACK_SLOT_DAYS = [1, 2, 3, 4, 5, 6];

export function defaultDaysForSlot(slotId) {
	const key = String(slotId || '').trim();
	if (Object.prototype.hasOwnProperty.call(DEFAULT_SLOT_DAYS, key)) {
		return [...DEFAULT_SLOT_DAYS[key]];
	}
	return [...FALLBACK_SLOT_DAYS];
}

export const AI_EDITOR_SKILLS = [
	{
		key: 'pages_content',
		label: 'Contenus des pages',
		description:
			'Modifier les titres, textes, paragraphes, FAQ, listes, SEO de page et champs des blocs existants.'
	},
	{
		key: 'pages_blocks',
		label: 'Structure des pages (blocs)',
		description:
			'Ajouter, supprimer ou remplacer des blocs entiers sur les pages (en plus des contenus).'
	},
	{
		key: 'site_identity',
		label: 'Identité du site',
		description: 'Slogan, adresse, téléphone, e-mail, textes de pied de page, crédits…'
	},
	{
		key: 'site_theme',
		label: 'Thème et couleurs',
		description: 'Couleurs, polices, espacements et réglages visuels du thème.'
	},
	{
		key: 'site_navigation',
		label: 'Navigation',
		description: 'Libellés et liens du menu.'
	},
	{
		key: 'site_reservation',
		label: 'Réservation',
		description: 'Texte d’introduction, note et nombre maximal de participants.'
	},
	{
		key: 'site_seo',
		label: 'SEO du site',
		description: 'Titre, description, mots-clés et références SEO globales.'
	},
	{
		key: 'pages_manage',
		label: 'Créer et supprimer des pages',
		description: 'Créer de nouvelles pages ou supprimer des pages existantes (en plus des contenus et blocs).'
	},
	{
		key: 'site_emails',
		label: 'Modèles d’e-mails',
		description: 'Textes et réglages des e-mails automatiques.'
	},
	{
		key: 'admin_catalog',
		label: 'Admin — Catalogue et tarifs',
		description:
			'Cours, créneaux, jeux de créneaux et prix (cours et suppléments de créneau), avec synchronisation Stripe.'
	},
	{
		key: 'admin_galleries',
		label: 'Admin — Galeries et médias',
		description:
			'Créer, modifier ou supprimer les galeries d’images et accéder à la médiathèque pour choisir les images.'
	},
	{
		key: 'admin_payment',
		label: 'Admin — Paiement et remboursements',
		description: 'Délais de remboursement des cours et des bons cadeaux (onglet Paiement).'
	},
	{
		key: 'admin_shop',
		label: 'Admin — Boutique',
		description:
			'Créer, modifier ou supprimer les produits de la boutique (avec synchronisation Stripe).'
	}
];

export const DEFAULT_EDITOR_SKILLS = Object.fromEntries(
	AI_EDITOR_SKILLS.map((skill) => [skill.key, true])
);

export const DEFAULT_AI_SETTINGS = {
	enabled: true,
	auto_confirm: true,
	auto_reschedule: true,
	base_url: 'https://api.openai.com/v1',
	model: 'gpt-4.1-mini',
	matin_days: [1, 2, 3, 4, 5],
	samedi_matin_days: [6],
	samedi_apresmidi_days: [6],
	slot_days: {
		matin: [1, 2, 3, 4, 5],
		samedi_matin: [6],
		samedi_apresmidi: [6]
	},
	min_lead_days: 1,
	max_lead_days: 0,
	capacity: 0,
	closures: [],
	refusal_reasons: [
		'Le nombre de participants dépasse la capacité de l’atelier.',
		'La date demandée est en dehors des périodes d’ouverture de l’atelier.',
		'La demande ne correspond pas aux cours ou prestations proposés.'
	],
	instructions: '',
	reply_instructions: '',
	reply_knowledge: '',
	editor_enabled: true,
	editor_skills: { ...DEFAULT_EDITOR_SKILLS },
	editor_instructions: '',
	editor_custom_skills: ''
};

function cleanText(value, max = 500) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function cleanBool(value, fallback) {
	if (value === true || value === 1 || value === '1' || value === 'true') return true;
	if (value === false || value === 0 || value === '0' || value === 'false') return false;
	return fallback;
}

function isValidIsoDate(value) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const d = new Date(`${value}T12:00:00Z`);
	return !Number.isNaN(d.getTime());
}

function normalizeDays(input, fallback) {
	const source = Array.isArray(input)
		? input
		: typeof input === 'string'
			? input.split(/[,\s;]+/)
			: null;
	if (!source) return [...fallback];
	const days = [];
	for (const raw of source) {
		const day = Math.floor(Number(raw));
		if (Number.isFinite(day) && day >= 1 && day <= 7 && !days.includes(day)) days.push(day);
	}
	return days.sort((a, b) => a - b);
}

/**
 * Accepte une liste structurée `{ start, end, label }` ou un texte multiligne
 * (« AAAA-MM-JJ », « AAAA-MM-JJ au AAAA-MM-JJ — libellé »).
 */
export function parseClosures(input) {
	let entries = [];
	if (Array.isArray(input)) {
		entries = input;
	} else if (typeof input === 'string') {
		entries = input
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean)
			.map((line) => {
				const dates = line.match(/\d{4}-\d{2}-\d{2}/g) || [];
				if (!dates.length) return null;
				const start = dates[0];
				const end = dates[1] || dates[0];
				let remainder = line
					.replace(/\d{4}-\d{2}-\d{2}/g, ' ')
					.replace(/^\s*(au|a|à|->|→|\.\.|–|—|-)\s*/i, '')
					.replace(/\s+/g, ' ')
					.trim();
				remainder = remainder.replace(/^[–—\-:·|,]+\s*/, '').trim();
				return { start, end, label: remainder };
			})
			.filter(Boolean);
	}
	const out = [];
	for (const entry of entries.slice(0, 200)) {
		let start = cleanText(entry?.start, 10);
		let end = cleanText(entry?.end, 10) || start;
		if (!isValidIsoDate(start) || !isValidIsoDate(end)) continue;
		if (end < start) {
			const swap = start;
			start = end;
			end = swap;
		}
		const label = cleanText(entry?.label, 120);
		if (out.some((item) => item.start === start && item.end === end && item.label === label)) continue;
		out.push({ start, end, label });
	}
	out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
	return out;
}

export function formatClosuresText(closures) {
	if (!Array.isArray(closures) || !closures.length) return '';
	return closures
		.map((item) => {
			const range =
				item.start === item.end ? item.start : `${item.start} au ${item.end}`;
			return item.label ? `${range} — ${item.label}` : range;
		})
		.join('\n');
}

export function parseLines(input) {
	if (Array.isArray(input)) {
		return input.map((item) => cleanText(item, 300)).filter(Boolean);
	}
	return String(input ?? '')
		.split(/\r?\n/)
		.map((line) => cleanText(line, 300))
		.filter(Boolean);
}

export function sanitizeAiSettings(input = {}) {
	const src = input && typeof input === 'object' ? input : {};
	const defaults = DEFAULT_AI_SETTINGS;

	const baseUrlRaw = cleanText(src.base_url, 300) || defaults.base_url;
	const baseUrl = /^https?:\/\/[^\s]+$/i.test(baseUrlRaw)
		? baseUrlRaw.replace(/\/+$/, '')
		: defaults.base_url;
	const model = cleanText(src.model, 100) || defaults.model;

	const minLeadRaw = Math.floor(Number(src.min_lead_days));
	const maxLeadRaw = Math.floor(Number(src.max_lead_days));
	const minLead = Number.isFinite(minLeadRaw)
		? Math.max(0, Math.min(60, minLeadRaw))
		: defaults.min_lead_days;
	let maxLead = Number.isFinite(maxLeadRaw) ? Math.max(0, Math.min(730, maxLeadRaw)) : defaults.max_lead_days;
	if (maxLead > 0 && maxLead < minLead) maxLead = minLead;

	const capacityRaw = Math.floor(Number(src.capacity));
	const capacity = Number.isFinite(capacityRaw)
		? Math.max(0, Math.min(50, capacityRaw))
		: defaults.capacity;

	const reasonsSource =
		src.refusal_reasons === undefined ? defaults.refusal_reasons : parseLines(src.refusal_reasons);
	const refusalReasons = reasonsSource.slice(0, 30);

	const closures = parseClosures(src.closures ?? []);

	const rawSlotDays =
		src.slot_days && typeof src.slot_days === 'object' && !Array.isArray(src.slot_days)
			? src.slot_days
			: {};
	const slotDays = {};
	for (const field of AI_SLOT_DAY_FIELDS) {
		const input =
			rawSlotDays[field.slot] !== undefined ? rawSlotDays[field.slot] : src[field.key];
		slotDays[field.slot] = normalizeDays(input, defaults.slot_days[field.slot]);
	}
	for (const [rawId, value] of Object.entries(rawSlotDays)) {
		const slotId = cleanText(rawId, 80);
		if (!slotId || slotId in slotDays) continue;
		slotDays[slotId] = normalizeDays(value, []);
	}

	const rawEditorSkills =
		src.editor_skills && typeof src.editor_skills === 'object' && !Array.isArray(src.editor_skills)
			? src.editor_skills
			: {};
	const editorSkills = {};
	for (const skill of AI_EDITOR_SKILLS) {
		editorSkills[skill.key] = cleanBool(rawEditorSkills[skill.key], true);
	}

	return {
		enabled: cleanBool(src.enabled, defaults.enabled),
		auto_confirm: cleanBool(src.auto_confirm, defaults.auto_confirm),
		auto_reschedule: cleanBool(src.auto_reschedule, defaults.auto_reschedule),
		base_url: baseUrl,
		model,
		matin_days: [...slotDays.matin],
		samedi_matin_days: [...slotDays.samedi_matin],
		samedi_apresmidi_days: [...slotDays.samedi_apresmidi],
		slot_days: slotDays,
		min_lead_days: minLead,
		max_lead_days: maxLead,
		capacity,
		closures,
		refusal_reasons: refusalReasons,
		instructions: cleanText(src.instructions, 6000),
		reply_instructions: cleanText(src.reply_instructions, 6000),
		reply_knowledge: cleanText(src.reply_knowledge, 12000),
		editor_enabled: cleanBool(src.editor_enabled, defaults.editor_enabled ?? true),
		editor_skills: editorSkills,
		editor_instructions: cleanText(src.editor_instructions, 6000),
		editor_custom_skills: cleanText(src.editor_custom_skills, 8000)
	};
}

export function normalizeAiSettings(input = {}) {
	return sanitizeAiSettings(input);
}

export function allowedDaysForSlot(settings, slot) {
	const slotId = String(slot || '').trim();
	const slotDays = settings?.slot_days;
	if (
		slotDays &&
		typeof slotDays === 'object' &&
		Object.prototype.hasOwnProperty.call(slotDays, slotId) &&
		Array.isArray(slotDays[slotId])
	) {
		return [...slotDays[slotId]];
	}
	const field = AI_SLOT_DAY_FIELDS.find((item) => item.slot === slotId);
	if (field && Array.isArray(settings?.[field.key])) {
		return [...settings[field.key]];
	}
	return defaultDaysForSlot(slotId);
}

export function weekdayLabel(day) {
	return AI_WEEKDAY_LABELS[Number(day)] || '';
}

export function formatDaysList(days) {
	if (!Array.isArray(days) || !days.length) return 'aucun jour';
	return days.map((day) => weekdayLabel(day)).filter(Boolean).join(', ');
}
