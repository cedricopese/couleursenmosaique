import { env } from '$env/dynamic/private';
import { stripQuotedReply } from '$lib/email-quote.js';
import { pbGetOne, pbList, pbUpdate } from './pb.js';
import { getAiSettings, getPage, getSiteSettings, listPages } from './content.js';
import { sendAppointmentEmail, sendContactReply as sendContactReplyEmail } from './email.js';
import { parisTodayIso, preparePaymentRequest, shiftIsoDate } from './payments.js';
import { allowedDaysForSlot, formatDaysList, weekdayLabel } from '$lib/ai-settings.js';
import {
	appointmentSlotId,
	catalogPromptText,
	getActiveCourses,
	getCourse,
	getSlotById,
	getSlotLabel,
	getSlotsForCourse,
	isSlotAllowedForCourse,
	normalizeCatalog
} from '$lib/catalog.js';

const HISTORY_STATUSES = ['pending', 'awaiting_payment', 'confirmed'];
const MAX_KNOWLEDGE_CHARS = 18000;

const APPOINTMENT_STATUS_LABELS = {
	pending: 'en attente de validation',
	awaiting_payment: 'en attente de paiement',
	confirmed: 'confirmé',
	cancelled: 'annulé',
	completed: 'terminé',
	reschedule: 'autre date à choisir'
};

const PAYMENT_STATUS_LABELS = {
	unpaid: 'non payé',
	paid: 'payé',
	refunded: 'remboursé',
	not_required: 'aucun paiement requis'
};

function httpError(message, status = 400) {
	const error = new Error(message);
	error.status = status;
	return error;
}

function cleanText(value, max = 1000) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

export function isAiConfigured() {
	return Boolean(String(env.OPENAI_API_KEY || '').trim());
}

function processingSet() {
	if (!globalThis.__cem_ai_processing__) globalThis.__cem_ai_processing__ = new Set();
	return globalThis.__cem_ai_processing__;
}

function isValidIsoDate(value) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const d = new Date(`${value}T12:00:00Z`);
	return !Number.isNaN(d.getTime());
}

function noonUtc(iso) {
	const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
	return Date.UTC(y, m - 1, d, 12);
}

function daysBetween(fromIso, toIso) {
	return Math.round((noonUtc(toIso) - noonUtc(fromIso)) / 86400000);
}

export function isoWeekday(iso) {
	if (!isValidIsoDate(iso)) return 0;
	const day = new Date(`${iso}T12:00:00Z`).getUTCDay();
	return ((day + 6) % 7) + 1;
}

export function formatLongDateFr(iso) {
	if (!isValidIsoDate(iso)) return String(iso || '');
	return new Intl.DateTimeFormat('fr-FR', {
		timeZone: 'UTC',
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric'
	}).format(new Date(`${iso}T12:00:00Z`));
}

function formatShortDateFr(iso) {
	if (!isValidIsoDate(iso)) return String(iso || '');
	return new Intl.DateTimeFormat('fr-FR', {
		timeZone: 'UTC',
		day: 'numeric',
		month: 'long',
		year: 'numeric'
	}).format(new Date(`${iso}T12:00:00Z`));
}

function closureLabel(closure) {
	const label = cleanText(closure?.label, 120);
	if (closure.start === closure.end) {
		return `le ${formatLongDateFr(closure.start)}${label ? ` (${label})` : ''}`;
	}
	return `du ${formatShortDateFr(closure.start)} au ${formatShortDateFr(closure.end)}${label ? ` (${label})` : ''}`;
}

/* ------------------------------------------------------------------ */
/* Connaissances du site (pages, FAQ, informations pratiques)          */
/* ------------------------------------------------------------------ */

function collectBlockKnowledge(block, faq, chunks, seenFaq, seenChunks) {
	if (!block) return;
	if (typeof block === 'string') {
		const text = block.replace(/\s+/g, ' ').trim();
		if (text && !seenChunks.has(text)) {
			seenChunks.add(text);
			chunks.push(text);
		}
		return;
	}
	if (Array.isArray(block)) {
		for (const item of block) collectBlockKnowledge(item, faq, chunks, seenFaq, seenChunks);
		return;
	}
	if (typeof block !== 'object') return;

	if (typeof block.question === 'string' && typeof block.answer === 'string') {
		const question = block.question.replace(/\s+/g, ' ').trim();
		const answer = block.answer.replace(/\s+/g, ' ').trim();
		if (question && answer) {
			const key = `${question.toLowerCase()}|${answer.toLowerCase()}`;
			if (!seenFaq.has(key)) {
				seenFaq.add(key);
				faq.push({ question, answer });
			}
			const text = `${question} ${answer}`;
			if (!seenChunks.has(text)) {
				seenChunks.add(text);
				chunks.push(text);
			}
		}
		return;
	}

	const parts = [];
	for (const key of [
		'heading',
		'title',
		'subtitle',
		'text',
		'note',
		'outro',
		'description',
		'label',
		'content',
		'body'
	]) {
		if (typeof block[key] === 'string' && block[key].trim()) parts.push(block[key].trim());
	}
	if (block.cta && typeof block.cta === 'object' && typeof block.cta.label === 'string' && block.cta.label.trim()) {
		parts.push(block.cta.label.trim());
	}
	if (Array.isArray(block.paragraphs)) {
		for (const paragraph of block.paragraphs) {
			if (typeof paragraph === 'string' && paragraph.trim()) parts.push(paragraph.trim());
		}
	}
	if (Array.isArray(block.items)) {
		for (const item of block.items) {
			if (typeof item === 'string') {
				if (item.trim()) parts.push(item.trim());
			} else {
				collectBlockKnowledge(item, faq, chunks, seenFaq, seenChunks);
			}
		}
	}
	if (parts.length) {
		const text = parts.join('\n').trim();
		if (text && !seenChunks.has(text)) {
			seenChunks.add(text);
			chunks.push(text);
		}
	}
	if (Array.isArray(block.subsections)) {
		for (const sub of block.subsections) {
			collectBlockKnowledge(sub, faq, chunks, seenFaq, seenChunks);
		}
	}
	if (Array.isArray(block.blocks)) {
		for (const child of block.blocks) collectBlockKnowledge(child, faq, chunks, seenFaq, seenChunks);
	}
}

export async function buildSiteKnowledge() {
	const settings = await getSiteSettings();
	const identity = settings.identity || {};
	const faq = [];
	const chunks = [];
	const seenFaq = new Set();
	const seenChunks = new Set();

	let pages = [];
	try {
		pages = await listPages();
	} catch (error) {
		console.warn('[ai] pages indisponibles pour la base de connaissances :', error?.message || error);
	}
	for (const info of pages) {
		if (!info?.slug || info.noindex || info.slug === 'mentions-legales') continue;
		try {
			const page = await getPage(info.slug);
			const doc = page?.doc;
			if (!doc) continue;
			if (typeof doc.title === 'string' && doc.title.trim()) {
				const title = doc.title.replace(/\s+/g, ' ').trim();
				if (!seenChunks.has(title)) {
					seenChunks.add(title);
					chunks.push(title);
				}
			}
			for (const block of doc.blocks || []) {
				collectBlockKnowledge(block, faq, chunks, seenFaq, seenChunks);
			}
		} catch (error) {
			console.warn(`[ai] page ${info.slug} illisible :`, error?.message || error);
		}
	}

	const payment = settings.payment || {};
	const catalog = normalizeCatalog(settings.catalog);
	const catalogText = catalogPromptText(catalog);
	const refundDays = Number.isFinite(Number(payment.refund_days)) ? Number(payment.refund_days) : 7;
	const refundGiftDays = Number.isFinite(Number(payment.gift_refund_days))
		? Number(payment.gift_refund_days)
		: 14;
	const reservation = settings.reservation || {};
	const header = [
		`Atelier : ${[identity.logo_line1, identity.logo_line2].filter(Boolean).join(' ').trim() || 'Couleurs En Mosaïque'}`,
		identity.tagline ? `Accroche : ${identity.tagline}` : '',
		`Adresse : ${[identity.address_line1, identity.address_line2].filter(Boolean).join(' ').trim()}`,
		identity.phone ? `Téléphone : ${identity.phone}` : '',
		identity.email ? `E-mail : ${identity.email}` : '',
		reservation.intro ? `Réservation : ${cleanText(reservation.intro, 1200)}` : '',
		reservation.note ? `Conditions de réservation : ${cleanText(reservation.note, 1200)}` : '',
		'Tarifs par personne : chaque cours a son prix de base, auquel s’ajoute le supplément éventuel du créneau choisi (détail ci-dessous).',
		`Remboursement : jusqu’à ${refundDays} jour(s) avant le cours ; pour un bon cadeau, ${refundGiftDays} jour(s) après le paiement.`,
		catalogText
	]
		.filter(Boolean)
		.join('\n');
	if (catalogText && !seenChunks.has(catalogText)) {
		seenChunks.add(catalogText);
		chunks.unshift(catalogText);
	}
	const text = `${header}\n\n${chunks.join('\n')}`.slice(0, MAX_KNOWLEDGE_CHARS);

	return { faq, chunks, text, settings, identity, catalog };
}

/* ------------------------------------------------------------------ */
/* Analyse d'une demande de réservation                                */
/* ------------------------------------------------------------------ */

export function buildAppointmentFacts(appointment = {}, aiSettings = {}, siteSettings = {}, allAppointments = []) {
	const today = parisTodayIso();
	const gift = Boolean(appointment.gift);
	const participants = Math.max(1, Math.floor(Number(appointment.participants) || 1));
	const capacitySetting = Number(aiSettings.capacity) > 0
		? Number(aiSettings.capacity)
		: Number(siteSettings?.reservation?.max_participants || 5) || 5;
	const capacity = Math.max(1, Math.min(50, Math.floor(capacitySetting)));
	const dateIso = String(appointment.date || '').slice(0, 10);
	const dateValid = isValidIsoDate(dateIso);
	const catalog = normalizeCatalog(siteSettings?.catalog);
	const slot = appointmentSlotId(appointment);
	const slotRecord = slot ? getSlotById(catalog, slot) : null;
	const slotValid = Boolean(slotRecord && slotRecord.active !== false);
	const slotLabelValue = slotRecord?.label || getSlotLabel(catalog, slot) || 'Non précisé';
	const courseLabel = String(appointment.course || '').trim();
	const courseRecord = getCourse(catalog, courseLabel);
	const courseActive = Boolean(courseRecord && courseRecord.active !== false);
	const slotAllowedForCourse =
		!courseRecord || isSlotAllowedForCourse(catalog, courseRecord.label, slot);
	const weekday = dateValid ? isoWeekday(dateIso) : 0;
	const allowedDays = gift ? [] : allowedDaysForSlot(aiSettings, slot);
	const weekdayAllowed = dateValid ? allowedDays.includes(weekday) : false;
	const minLeadDays = Math.max(0, Number(aiSettings.min_lead_days) || 0);
	const maxLeadDays = Math.max(0, Number(aiSettings.max_lead_days) || 0);
	const leadDays = dateValid ? daysBetween(today, dateIso) : null;
	const closure = dateValid
		? (aiSettings.closures || []).find((item) => dateIso >= item.start && dateIso <= item.end) || null
		: null;

	const taken = gift
		? 0
		: (allAppointments || [])
				.filter(
					(item) =>
						item &&
						item.id !== appointment.id &&
						!item.gift &&
						String(item.date || '').slice(0, 10) === dateIso &&
						appointmentSlotId(item) === slot &&
						HISTORY_STATUSES.includes(item.status)
				)
				.reduce((sum, item) => sum + Math.max(1, Math.floor(Number(item.participants) || 1)), 0);
	const remaining = Math.max(0, capacity - taken);
	const fits = participants <= remaining;

	const issues = [];
	if (participants > capacity) {
		issues.push({
			kind: 'refuse',
			code: 'capacity_exceeded',
			message: `Le nombre de participants (${participants}) dépasse la capacité de l’atelier (${capacity} personnes maximum).`
		});
	}
	if (!gift) {
		if (!dateValid) {
			issues.push({
				kind: 'reschedule',
				code: 'invalid_date',
				message: 'La date demandée n’est pas valide. Merci de choisir une autre date.'
			});
		} else if (leadDays < 0) {
			issues.push({
				kind: 'reschedule',
				code: 'past_date',
				message: `La date demandée (${formatLongDateFr(dateIso)}) est passée. Merci de choisir une nouvelle date.`
			});
		} else if (leadDays < minLeadDays) {
			issues.push({
				kind: 'reschedule',
				code: 'too_soon',
				message: `La date demandée est trop proche : merci de choisir une date à partir du ${formatLongDateFr(shiftIsoDate(today, minLeadDays))}.`
			});
		} else if (maxLeadDays > 0 && leadDays > maxLeadDays) {
			issues.push({
				kind: 'reschedule',
				code: 'too_far',
				message: `La date demandée est trop éloignée : merci de choisir une date avant le ${formatLongDateFr(shiftIsoDate(today, maxLeadDays))}.`
			});
		}
		if (closure) {
			issues.push({
				kind: 'reschedule',
				code: 'closure',
				message: `L’atelier est fermé ${closureLabel(closure)}. Merci de choisir une autre date.`
			});
		}
		if (!slotValid) {
			issues.push({
				kind: 'reschedule',
				code: 'invalid_slot',
				message: 'Le créneau demandé n’est pas valide. Merci de choisir une autre date ou un autre créneau.'
			});
		} else if (!slotAllowedForCourse) {
			issues.push({
				kind: 'reschedule',
				code: 'slot_not_allowed',
				message: `Le créneau « ${slotLabelValue} » n’est pas proposé pour le cours « ${courseLabel} ». Merci de choisir un autre créneau.`
			});
		} else if (dateValid && !weekdayAllowed) {
			issues.push({
				kind: 'reschedule',
				code: 'weekday',
				message: `Le créneau « ${slotLabelValue} » n’est pas ouvert le ${weekdayLabel(weekday)}. Merci de choisir une autre date.`
			});
		}
		if (slotValid && dateValid && !fits) {
			issues.push({
				kind: 'reschedule',
				code: 'full',
				message: `Ce créneau est complet : il reste ${remaining} place${remaining > 1 ? 's' : ''} sur ${capacity} pour cette date. Merci de choisir une autre date ou un autre créneau.`
			});
		}
	}

	const canConfirm = !issues.some((item) => item.kind === 'refuse' || item.kind === 'reschedule');
	return {
		today,
		gift,
		participants,
		dateIso,
		dateLabel: dateValid ? formatLongDateFr(dateIso) : '',
		dateValid,
		leadDays,
		minLeadDays,
		maxLeadDays,
		weekday,
		weekdayLabel: weekday ? weekdayLabel(weekday) : '',
		slot,
		slotLabel: slotLabelValue,
		slotValid,
		course: courseLabel,
		courseActive,
		slotAllowedForCourse,
		allowedDays,
		allowedDaysLabel: formatDaysList(allowedDays),
		weekdayAllowed,
		closure: closure ? { start: closure.start, end: closure.end, label: closure.label || '' } : null,
		capacity,
		taken,
		remaining,
		fits,
		canConfirm,
		issues
	};
}

function evaluateLocal(appointment, facts) {
	const refuseIssue = facts.issues.find((item) => item.kind === 'refuse');
	if (refuseIssue) {
		return {
			decision: 'refuse',
			motif: refuseIssue.message,
			reason: `Règles locales : ${refuseIssue.message}`
		};
	}
	const rescheduleIssue = facts.issues.find((item) => item.kind === 'reschedule');
	if (rescheduleIssue) {
		return {
			decision: 'reschedule',
			motif: rescheduleIssue.message,
			reason: `Règles locales : ${rescheduleIssue.message}`
		};
	}
	const motif = facts.gift
		? 'Votre demande de bon cadeau est acceptée.'
		: 'La date, le créneau et la capacité sont disponibles.';
	return {
		decision: 'confirm',
		motif,
		reason: `Règles locales : ${motif}`
	};
}

function parseJsonContent(content) {
	let text = String(content ?? '').trim();
	if (!text) throw new Error('Réponse vide du modèle.');
	text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
	try {
		return JSON.parse(text);
	} catch {
		const start = text.indexOf('{');
		const end = text.lastIndexOf('}');
		if (start >= 0 && end > start) {
			return JSON.parse(text.slice(start, end + 1));
		}
		throw new Error('Réponse JSON invalide du modèle.');
	}
}

async function callOpenAiJson({ system, user, settings, session = '' }) {
	const apiKey = String(env.OPENAI_API_KEY || '').trim();
	if (!apiKey) throw new Error('Clé API IA non configurée.');
	const baseUrl = String(settings.base_url || env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
	const model = String(settings.model || env.OPENAI_MODEL || 'gpt-4.1-mini').trim();
	const sessionId = String(session || 'cem-site-ai').replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 120) || 'cem-site-ai';
	const payload = {
		model,
		temperature: 0.2,
		max_tokens: 1600,
		response_format: { type: 'json_object' },
		messages: [
			{ role: 'system', content: system },
			{ role: 'user', content: user }
		]
	};
	const parseCompletion = (data) =>
		parseJsonContent(data?.choices?.[0]?.message?.content || '');
	const request = async (body) => {
		const res = await fetch(`${baseUrl}/chat/completions`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${apiKey}`,
				'content-type': 'application/json',
				'user-agent': 'couleurs-en-mosaique-site/2.0',
				'x-opencode-session': sessionId
			},
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(25000)
		});
		const data = await res.json().catch(() => null);
		if (!res.ok) {
			const message = data?.error?.message || data?.message || `Erreur API IA (${res.status}).`;
			const error = new Error(message);
			error.status = res.status;
			error.code = data?.error?.code || '';
			throw error;
		}
		return data;
	};
	let data;
	try {
		data = await request(payload);
	} catch (error) {
		if (error?.status === 400 && /response_format|json_object/i.test(error.message || '')) {
			const fallback = { ...payload };
			delete fallback.response_format;
			data = await request(fallback);
		} else {
			throw error;
		}
	}
	let parsed;
	try {
		parsed = parseCompletion(data);
	} catch (firstError) {
		// Les modèles à raisonnement peuvent consommer une partie du budget de
		// tokens avant de rédiger le JSON : on retente une fois avec un budget
		// plus large si la première réponse est vide ou tronquée.
		const finishReason = String(data?.choices?.[0]?.finish_reason || '');
		const content = String(data?.choices?.[0]?.message?.content || '').trim();
		if (!content || finishReason === 'length') {
			console.warn('[ai] réponse JSON incomplète, nouvelle tentative avec un budget plus large.');
			data = await request({ ...payload, max_tokens: 3200 });
			parsed = parseCompletion(data);
		} else {
			throw firstError;
		}
	}
	return { parsed, model };
}

async function evaluateWithOpenAi(appointment, facts, aiSettings, knowledge) {
	const catalog = normalizeCatalog(knowledge?.catalog || knowledge?.settings?.catalog);
	const activeCourses = getActiveCourses(catalog).map((course) => ({
		cours: course.label,
		creneaux: getSlotsForCourse(catalog, course.label).map((slot) => slot.label)
	}));
	const rulesBySlot = activeCourses.flatMap((course) =>
		getSlotsForCourse(catalog, course.cours).map((slot) => ({
			cours: course.cours,
			creneau: slot.label,
			jours_acceptes: formatDaysList(allowedDaysForSlot(aiSettings, slot.id))
		}))
	);
	const system = `Tu es l'assistant de l'atelier de mosaïque « Couleurs En Mosaïque » (La Madeleine, près de Lille). Tu analyses les demandes de réservation reçues par le site et tu décides quoi en faire.
Réponds STRICTEMENT en JSON valide, sans texte autour, avec les clés :
{"decision":"confirm"|"reschedule"|"refuse","reason":"explication interne concise en français","customer_message":"motif court et courtois destiné au client, en français, 1 à 2 phrases, sans formule de politesse"}
Règles de décision :
- "confirm" : la demande est cohérente et respecte toutes les règles bloquantes.
- "reschedule" : il faut inviter la personne à choisir une autre date ou un autre créneau (date invalide, passée, trop proche, trop lointaine, période de fermeture, jour non ouvert, créneau complet ou places insuffisantes).
- "refuse" : la demande ne peut pas être acceptée (nombre de participants supérieur à la capacité, demande hors cadre, consigne explicite de refus).
- Ne confirme JAMAIS si "blockingIssues" n'est pas vide. Si une règle est bloquante, choisis "reschedule" pour un problème de date/créneau/disponibilité et "refuse" pour un problème de capacité ou de demande hors cadre.
- Un bon cadeau n'a pas de date ni de créneau : ne le refuse pas pour une question de date, applique uniquement la capacité et les consignes.
- Appuie-toi uniquement sur les informations fournies (règles, consignes, connaissances du site). N'invente aucune information.
- Le customer_message sera intégré dans un e-mail : reste neutre et courtois, sans dévoiler de détails internes inutiles.`;
	const user = JSON.stringify(
		{
			date_du_jour: facts.today,
			demande: {
				reference: appointment.reference || '',
				cours: appointment.course || '',
				participants: appointment.participants || 1,
				bon_cadeau: Boolean(appointment.gift),
				date: facts.dateIso || '',
				creneau: facts.slotLabel || '',
				message_client: cleanText(appointment.message, 1500)
			},
			regles: {
				cours_et_creneaux: activeCourses,
				jours_acceptes_par_creneau: rulesBySlot,
				delai_minimum_jours: aiSettings.min_lead_days,
				delai_maximum_jours: aiSettings.max_lead_days,
				capacite_max_par_creneau: facts.capacity,
				periodes_de_fermeture: aiSettings.closures,
				motifs_de_refus: aiSettings.refusal_reasons,
				consignes: aiSettings.instructions || '(aucune)'
			},
			verification_automatique: {
				date_valide: facts.dateValid,
				date_et_heure_paris: facts.dateLabel,
				jour_semaine: facts.weekdayLabel,
				jour_autorise_pour_ce_creneau: facts.weekdayAllowed,
				jours_acceptes_pour_ce_creneau: facts.allowedDaysLabel,
				places_deja_reservees: facts.taken,
				places_restantes: facts.remaining,
				capacite_suffisante: facts.fits,
				fermeture: facts.closure,
				blockingIssues: facts.issues.map((item) => ({ type: item.kind, code: item.code, message: item.message })),
				confirmation_possible: facts.canConfirm
			},
			connaissances_site: knowledge.text
		},
		null,
		2
	);
	const result = await callOpenAiJson({
		system,
		user,
		settings: aiSettings,
		session: `cem-rdv-${appointment.id || appointment.reference || 'analyse'}`
	});
	const parsed = result.parsed && typeof result.parsed === 'object' ? result.parsed : {};
	const rawDecision = String(parsed.decision || '').trim().toLowerCase();
	if (!['confirm', 'reschedule', 'refuse'].includes(rawDecision)) {
		throw new Error('Décision IA invalide.');
	}
	return {
		decision: rawDecision,
		reason: cleanText(parsed.reason, 1500) || 'Analyse IA.',
		motif: cleanText(parsed.customer_message || parsed.reason, 700),
		model: result.model
	};
}

function enforceDecisionSafety(decision, motif, reason, appointment, facts) {
	let nextDecision = decision;
	let nextMotif = motif;
	let nextReason = reason;
	if (nextDecision === 'confirm' && !facts.canConfirm) {
		const refuseIssue = facts.issues.find((item) => item.kind === 'refuse');
		const rescheduleIssue = facts.issues.find((item) => item.kind === 'reschedule');
		if (refuseIssue) {
			nextDecision = 'refuse';
			nextMotif = refuseIssue.message;
			nextReason = `${nextReason} | Règle serveur : ${refuseIssue.message}`;
		} else if (rescheduleIssue) {
			nextDecision = 'reschedule';
			nextMotif = rescheduleIssue.message;
			nextReason = `${nextReason} | Règle serveur : ${rescheduleIssue.message}`;
		}
	}
	if (nextDecision === 'reschedule' && appointment.gift) {
		nextDecision = 'refuse';
		nextMotif =
			nextMotif ||
			'Les informations fournies pour ce bon cadeau nécessitent une vérification par l’atelier.';
		nextReason = `${nextReason} | Règle serveur : un bon cadeau n’a pas de date à décaler.`;
	}
	return { decision: nextDecision, motif: nextMotif, reason: nextReason };
}

export async function evaluateAppointmentWithAi(appointmentId, { automatic = false, force = false } = {}) {
	const id = String(appointmentId || '').trim();
	if (!id) return { ok: false, skipped: true, reason: 'missing_id' };
	const aiSettings = await getAiSettings();
	if (automatic && !aiSettings.enabled) {
		return { ok: false, skipped: true, reason: 'disabled' };
	}
	const locks = processingSet();
	if (locks.has(id)) return { ok: false, skipped: true, reason: 'processing' };
	locks.add(id);
	try {
		const appointment = await pbGetOne('appointments', id).catch((error) => {
			if (error?.status === 404) return null;
			throw error;
		});
		if (!appointment) throw httpError('Rendez-vous introuvable.', 404);
		if (appointment.status !== 'pending') {
			return { ok: false, skipped: true, reason: 'not_pending', record: appointment };
		}
		if (appointment.ai_outcome && appointment.ai_outcome !== 'error' && !force) {
			return { ok: false, skipped: true, reason: 'already_processed', record: appointment };
		}

		const siteSettings = await getSiteSettings();
		const list = await pbList('appointments', { perPage: 500, sort: 'date' });
		const allAppointments = list.items || [];
		const knowledge = await buildSiteKnowledge();
		const facts = buildAppointmentFacts(appointment, aiSettings, siteSettings, allAppointments);

		const mode = isAiConfigured() ? 'openai' : 'local';
		let evaluated;
		if (mode === 'openai') {
			try {
				evaluated = await evaluateWithOpenAi(appointment, facts, aiSettings, knowledge);
			} catch (error) {
				const message = cleanText(error?.message || String(error), 1000) || 'Erreur API IA.';
				const record = await pbUpdate('appointments', id, {
					ai_decision: 'refuse',
					ai_outcome: 'error',
					ai_reason: `Analyse IA impossible : ${message}`,
					ai_message: '',
					ai_model: aiSettings.model || 'openai',
					ai_analyzed_at: new Date().toISOString()
				});
				return {
					ok: false,
					outcome: 'error',
					decision: '',
					error: message,
					mode,
					record
				};
			}
		} else {
			const local = evaluateLocal(appointment, facts);
			evaluated = {
				decision: local.decision,
				reason: local.reason,
				motif: local.motif,
				model: 'local-rules'
			};
		}

		const safe = enforceDecisionSafety(
			evaluated.decision,
			evaluated.motif || evaluated.reason,
			evaluated.reason || evaluated.motif,
			appointment,
			facts
		);
		const decision = safe.decision;
		const reason = cleanText(safe.reason, 1500);
		const motif = cleanText(safe.motif, 700);
		const now = new Date().toISOString();
		const aiFields = {
			ai_decision: decision,
			ai_reason: reason,
			ai_message: motif,
			ai_model: evaluated.model || aiSettings.model || 'local-rules',
			ai_analyzed_at: now
		};
		const baseRecord = await pbUpdate('appointments', id, aiFields);

		if (decision === 'confirm') {
			if (!aiSettings.auto_confirm) {
				const record = await pbUpdate('appointments', id, { ai_outcome: 'proposed' });
				return { ok: true, decision, outcome: 'proposed', reason, motif, mode, record };
			}
			const prepared = await preparePaymentRequest(baseRecord);
			let record = prepared.record || baseRecord;
			let mailSent = Boolean(prepared.mail?.sent);
			let mailError = mailSent ? '' : prepared.mail?.error || prepared.mail?.reason || 'SMTP indisponible';
			if (!mailSent) {
				record = await pbUpdate('appointments', id, {
					ai_reason: `${reason} — e-mail de paiement non envoyé : ${mailError}`
				});
			}
			record = await pbUpdate('appointments', id, { ai_outcome: 'auto_confirmed' });
			return {
				ok: true,
				decision,
				outcome: 'auto_confirmed',
				reason,
				motif,
				mode,
				mailSent,
				mailError,
				record
			};
		}

		if (decision === 'reschedule') {
			if (!aiSettings.auto_reschedule) {
				const record = await pbUpdate('appointments', id, { ai_outcome: 'proposed' });
				return { ok: true, decision, outcome: 'proposed', reason, motif, mode, record };
			}
			const mail = await sendAppointmentEmail('reschedule', baseRecord);
			if (!mail?.sent) {
				const mailError = mail?.error || mail?.reason || 'SMTP indisponible';
				const record = await pbUpdate('appointments', id, {
					ai_outcome: 'error',
					ai_reason: `${reason} — e-mail non envoyé : ${mailError}`
				});
				return {
					ok: false,
					decision,
					outcome: 'error',
					reason,
					motif,
					error: mailError,
					mode,
					record
				};
			}
			const record = await pbUpdate('appointments', id, {
				status: 'reschedule',
				ai_outcome: 'reschedule_sent'
			});
			return { ok: true, decision, outcome: 'reschedule_sent', reason, motif, mode, mailSent: true, record };
		}

		const record = await pbUpdate('appointments', id, { ai_outcome: 'refusal_pending' });
		return {
			ok: true,
			decision: 'refuse',
			outcome: 'refusal_pending',
			reason,
			motif,
			mode,
			record
		};
	} finally {
		locks.delete(id);
	}
}

export function scheduleAppointmentAiReview(appointmentId) {
	const id = String(appointmentId || '').trim();
	if (!id) return;
	const timer = setTimeout(() => {
		getAiSettings()
			.then((settings) => {
				if (!settings.enabled) return null;
				return evaluateAppointmentWithAi(id, { automatic: true });
			})
			.catch((error) => {
				console.warn('[ai] analyse automatique impossible :', error?.message || error);
			});
	}, 1400);
	if (timer && typeof timer.unref === 'function') timer.unref();
}

export async function analyzePendingAppointments() {
	const aiSettings = await getAiSettings();
	if (!aiSettings.enabled) {
		throw httpError('L’assistance IA est désactivée dans l’onglet IA.', 409);
	}
	const list = await pbList('appointments', {
		perPage: 200,
		sort: '-created',
		filter: 'status = "pending"'
	});
	const candidates = (list.items || [])
		.filter((item) => !item.ai_outcome || item.ai_outcome === 'error')
		.slice(0, 25);
	const results = [];
	for (const item of candidates) {
		try {
			const result = await evaluateAppointmentWithAi(item.id, { force: true });
			results.push({
				id: item.id,
				reference: item.reference || '',
				decision: result.decision || '',
				outcome: result.outcome || '',
				ok: Boolean(result.ok),
				skipped: Boolean(result.skipped),
				reason: result.reason || '',
				error: result.error || ''
			});
		} catch (error) {
			results.push({
				id: item.id,
				reference: item.reference || '',
				decision: '',
				outcome: 'error',
				ok: false,
				error: error?.message || String(error)
			});
		}
	}
	return { processed: results.length, results };
}

export async function validateAiRefusal(appointmentId) {
	const id = String(appointmentId || '').trim();
	if (!id) throw httpError('Rendez-vous introuvable.', 404);
	const appointment = await pbGetOne('appointments', id).catch((error) => {
		if (error?.status === 404) return null;
		throw error;
	});
	if (!appointment) throw httpError('Rendez-vous introuvable.', 404);
	if (appointment.status !== 'pending') {
		throw httpError('Cette demande n’est plus en attente.', 409);
	}
	if (appointment.ai_outcome !== 'refusal_pending') {
		throw httpError('Aucun refus proposé à valider pour cette demande.', 409);
	}
	const mail = await sendAppointmentEmail('refused', appointment);
	if (!mail?.sent) {
		throw httpError(
			`E-mail de refus non envoyé : ${mail?.error || mail?.reason || 'SMTP indisponible'}`,
			502
		);
	}
	const record = await pbUpdate('appointments', id, {
		status: 'cancelled',
		ai_outcome: 'refused'
	});
	return { ok: true, record, mailSent: true };
}

export async function validateAiReschedule(appointmentId) {
	const id = String(appointmentId || '').trim();
	if (!id) throw httpError('Rendez-vous introuvable.', 404);
	const appointment = await pbGetOne('appointments', id).catch((error) => {
		if (error?.status === 404) return null;
		throw error;
	});
	if (!appointment) throw httpError('Rendez-vous introuvable.', 404);
	if (appointment.status !== 'pending') {
		throw httpError('Cette demande n’est plus en attente.', 409);
	}
	if (appointment.ai_decision !== 'reschedule') {
		throw httpError('Aucune invitation à choisir une autre date à envoyer pour cette demande.', 409);
	}
	const mail = await sendAppointmentEmail('reschedule', appointment);
	if (!mail?.sent) {
		throw httpError(
			`E-mail non envoyé : ${mail?.error || mail?.reason || 'SMTP indisponible'}`,
			502
		);
	}
	const record = await pbUpdate('appointments', id, {
		status: 'reschedule',
		ai_outcome: 'reschedule_sent'
	});
	return { ok: true, record, mailSent: true };
}

/* ------------------------------------------------------------------ */
/* Brouillons de réponse aux messages de contact                       */
/* ------------------------------------------------------------------ */

const FRENCH_STOPWORDS = new Set([
	'les', 'des', 'une', 'pour', 'avec', 'dans', 'sur', 'par', 'est', 'sont', 'vous', 'nous',
	'votre', 'vos', 'notre', 'nos', 'que', 'qui', 'quoi', 'quel', 'quelle', 'quels', 'quelles',
	'moi', 'toi', 'lui', 'elle', 'ils', 'elles', 'mais', 'donc', 'car', 'pas', 'plus', 'tout',
	'tous', 'toute', 'toutes', 'bien', 'merci', 'bonjour', 'cordialement', 'pouvez', 'pourriez',
	'voudrais', 'souhaite', 'souhaiterais', 'besoin', 'information', 'informations', 'renseignement',
	'renseignements', 'question', 'questions', 'avoir', 'fait', 'faire', 'être', 'aussi', 'comme',
	'cette', 'cela', 'ceci', 'dont', 'où', 'quand', 'comment', 'combien', 'pourquoi', 'chez'
]);

function normalizeForSearch(value) {
	return String(value || '')
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

function tokenizeForSearch(value) {
	return normalizeForSearch(value)
		.split(/\s+/)
		.filter((word) => word.length >= 3 && !FRENCH_STOPWORDS.has(word));
}

function scoreText(queryTokens, candidateTokens) {
	if (!queryTokens.length || !candidateTokens.length) return 0;
	const set = new Set(candidateTokens);
	let score = 0;
	const uniqueQuery = new Set(queryTokens);
	for (const token of uniqueQuery) {
		if (set.has(token)) score += 1;
		else if (token.length > 5) {
			for (const word of set) {
				if (word.startsWith(token.slice(0, 5)) || token.startsWith(word.slice(0, 5))) {
					score += 0.5;
					break;
				}
			}
		}
	}
	return score;
}

function brandSignature(settings) {
	const identity = settings?.identity || {};
	const name = [identity.logo_line1, identity.logo_line2].filter(Boolean).join(' ').trim() || 'Couleurs En Mosaïque';
	const phone = cleanText(identity.phone, 60);
	const email = cleanText(identity.email, 200);
	const site = cleanText(identity.site_url || env.PUBLIC_SITE_URL || 'https://couleursenmosaique.fr', 200);
	const contact = [phone, email].filter(Boolean).join(' · ');
	return ['Bien cordialement,', name, contact, site].filter(Boolean).join('\n');
}

function truncateSentence(text, max = 600) {
	const value = String(text || '').trim();
	if (value.length <= max) return value;
	const cut = value.slice(0, max);
	const lastStop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('!'), cut.lastIndexOf('?'));
	return lastStop > max * 0.5 ? cut.slice(0, lastStop + 1) : `${cut.trimEnd()}…`;
}

function buildLocalContactDraft(message, knowledge, settings) {
	const sourceText = `${message.subject || ''} ${message.message || ''}`.trim();
	const queryTokens = tokenizeForSearch(sourceText);
	let best = null;
	for (const item of knowledge.faq || []) {
		const questionTokens = tokenizeForSearch(item.question);
		const answerTokens = tokenizeForSearch(item.answer);
		const score = scoreText(queryTokens, questionTokens) * 2 + scoreText(queryTokens, answerTokens);
		if (!best || score > best.score) best = { score, kind: 'faq', text: item.answer };
	}
	for (const chunk of knowledge.chunks || []) {
		const chunkTokens = tokenizeForSearch(chunk);
		const score = scoreText(queryTokens, chunkTokens);
		if (!best || score > best.score) {
			best = { score, kind: 'chunk', text: truncateSentence(chunk, 550) };
		}
	}
	const phone = cleanText(settings?.identity?.phone, 60);
	const email = cleanText(settings?.identity?.email, 200);
	const greetingName = cleanText(message.firstname || message.name, 80);
	const greeting = greetingName ? `Bonjour ${greetingName},` : 'Bonjour,';
	let core;
	if (best && best.kind === 'faq' && best.score >= 2) {
		core = `Merci pour votre message.\n\n${best.text}`;
	} else if (best && best.kind === 'chunk' && best.score >= 2) {
		core = `Merci pour votre message.\n\n${best.text}`;
	} else {
		const contactLine = [phone ? `au ${phone}` : '', email ? `par e-mail à ${email}` : '']
			.filter(Boolean)
			.join(' ou ');
		core = `Merci pour votre message. Nous vous répondrons dès que possible.${
			contactLine ? ` Pour une réponse plus rapide, vous pouvez nous joindre ${contactLine}.` : ''
		}`;
	}
	const subjectBase = cleanText(message.subject, 180) || 'Votre message';
	const subject = /^re\s*:/i.test(subjectBase) ? subjectBase : `Re: ${subjectBase}`;
	const body = `${greeting}\n\n${core}\n\n${brandSignature(settings)}`;
	return { subject, body, mode: 'local', matched: best?.kind || '', score: best?.score || 0 };
}

function escapeFilterValue(value) {
	return String(value ?? '')
		.replace(/\\/g, '\\\\')
		.replace(/"/g, '\\"');
}

function buildAppointmentFiche(appointment, settings) {
	if (!appointment || typeof appointment !== 'object') return null;
	const catalog = normalizeCatalog(settings?.catalog);
	const slotId = appointmentSlotId(appointment);
	const slotRecord = slotId ? getSlotById(catalog, slotId) : null;
	const slotLabel =
		slotRecord?.label ||
		(slotId ? getSlotLabel(catalog, slotId) : '') ||
		cleanText(appointment.slot, 120);
	const dateIso = String(appointment.date || '').slice(0, 10);
	const amountCents = Number(appointment.amount_cents ?? appointment.unit_price_cents ?? 0);
	const fiche = {
		reference: cleanText(appointment.reference, 100),
		statut: APPOINTMENT_STATUS_LABELS[appointment.status] || cleanText(appointment.status, 80),
		cours: cleanText(appointment.course, 180),
		date: /^\d{4}-\d{2}-\d{2}$/.test(dateIso) ? formatLongDateFr(dateIso) : dateIso,
		creneau: cleanText(slotLabel, 160),
		participants: Number(appointment.participants) > 0 ? Math.floor(Number(appointment.participants)) : 0,
		bon_cadeau: Boolean(appointment.gift),
		statut_paiement:
			PAYMENT_STATUS_LABELS[appointment.payment_status] || cleanText(appointment.payment_status, 80),
		montant: amountCents > 0 ? `${(amountCents / 100).toFixed(2).replace('.', ',')} €` : '',
		date_limite_remboursement: cleanText(appointment.refund_deadline, 40),
		cree_le: cleanText(appointment.created, 40)
	};
	if (appointment.gift) {
		fiche.destinataire = {
			nom: cleanText(appointment.recipient_name, 150),
			prenom: cleanText(appointment.recipient_firstname, 150),
			email: cleanText(appointment.recipient_email, 200),
			telephone: cleanText(appointment.recipient_phone, 60)
		};
		fiche.informer_destinataire = appointment.notify_recipient !== false;
		fiche.date_envoi_information = cleanText(appointment.recipient_notify_date, 40);
	}
	return fiche;
}

function buildConversationContext(messages = []) {
	return (Array.isArray(messages) ? messages.slice(-30) : [])
		.map((item) => {
			const rawBody = String(item?.body_text || '');
			const cleaned = stripQuotedReply(rawBody) || rawBody;
			const direction = item?.direction === 'out' ? 'atelier' : item?.direction === 'in' ? 'client' : 'inconnu';
			return {
				sens: direction,
				date: cleanText(item?.sent_at || item?.received_at || item?.created || '', 40),
				auteur: cleanText(
					direction === 'atelier' ? 'Atelier' : item?.from_name || item?.from_email || 'Client',
					200
				),
				objet: cleanText(item?.subject, 200),
				contenu: cleanText(cleaned, 4000)
			};
		})
		.filter((entry) => entry.contenu || entry.objet);
}

export async function generateContactReply(message = {}, context = {}) {
	if (!message || typeof message !== 'object') throw httpError('Message introuvable.', 400);
	const settings = await getSiteSettings();
	const aiSettings = await getAiSettings();
	const knowledge = await buildSiteKnowledge();

	if (!isAiConfigured()) {
		return buildLocalContactDraft(message, knowledge, settings);
	}

	const contactSource =
		context.contactMessage && typeof context.contactMessage === 'object'
			? context.contactMessage
			: message;
	let appointment =
		context.appointment && typeof context.appointment === 'object' ? context.appointment : null;
	if (!appointment && contactSource?.id) {
		try {
			const rows = await pbList('appointments', {
				perPage: 1,
				filter: `contact_message = "${escapeFilterValue(contactSource.id)}"`
			});
			appointment = rows.items?.[0] || null;
		} catch (error) {
			console.warn('[ai] rendez-vous lié au message illisible :', error?.message || error);
		}
	}

	const ficheDemande = {
		nom: cleanText(message.name || contactSource.name, 150),
		prenom: cleanText(message.firstname || contactSource.firstname, 150),
		email: cleanText(message.email || contactSource.email, 200),
		telephone: cleanText(message.phone || contactSource.phone, 60),
		objet: cleanText(message.subject || contactSource.subject, 200),
		contenu: cleanText(message.message || contactSource.message, 4000),
		source: cleanText(contactSource.source, 60),
		statut: cleanText(contactSource.status, 60),
		cree_le: cleanText(contactSource.created, 40)
	};
	const conversation = buildConversationContext(context.conversation || []);
	const promptInfo = cleanText(context.promptInfo, 4000);

	const system = `Tu es l'assistant de l'atelier de mosaïque « Couleurs En Mosaïque ». Tu rédiges un brouillon de réponse à un message reçu depuis le site.
Réponds STRICTEMENT en JSON valide, sans texte autour, avec les clés :
{"subject":"objet de l'e-mail de réponse","body":"corps du message en texte brut"}
Consignes :
- Français, ton professionnel, chaleureux et concis.
- Tu disposes de la fiche de la demande, de la fiche du rendez-vous lié (le cas échéant), de l'historique complet de la conversation, des informations complémentaires fournies par l'administration, des informations spécifiques ajoutées pour ce brouillon et de toutes les informations du site (pages, FAQ, tarifs, horaires, conditions de réservation, consignes). Appuie-toi sur TOUTES ces informations et pas uniquement sur le dernier message.
- Les informations spécifiques ajoutées pour ce brouillon sont prioritaires pour cette réponse : tiens-en compte scrupuleusement.
- Réponds uniquement à partir des informations fournies. N'invente aucune information.
- Ne révèle jamais d'informations internes (notes d'administration, détails techniques).
- Si une information n'est pas connue, indique que l'atelier reviendra vers la personne ou invite-la à appeler/écrire à l'atelier.
- N'inclus ni signature, ni formule de clôture (nous ajoutons la signature de l'atelier).
- Le body doit être du texte brut avec des retours à la ligne, sans Markdown ni HTML.`;
	const user = JSON.stringify(
		{
			date_du_jour: parisTodayIso(),
			message: {
				nom: ficheDemande.nom,
				prenom: ficheDemande.prenom,
				email: ficheDemande.email,
				telephone: ficheDemande.telephone,
				objet: ficheDemande.objet,
				contenu: ficheDemande.contenu
			},
			fiche_demande: ficheDemande,
			fiche_rendez_vous: buildAppointmentFiche(appointment, settings),
			historique_conversation: conversation,
			consignes_reponse: aiSettings.reply_instructions || '(aucune)',
			informations_complementaires: aiSettings.reply_knowledge || '(aucune)',
			informations_specifiques_pour_ce_brouillon: promptInfo || '(aucune)',
			connaissances_site: knowledge.text
		},
		null,
		2
	);
	try {
		const result = await callOpenAiJson({
			system,
			user,
			settings: aiSettings,
			session:
				cleanText(context.session, 120) ||
				`cem-msg-${contactSource?.id || message.id || 'brouillon'}`
		});
		const parsed = result.parsed && typeof result.parsed === 'object' ? result.parsed : {};
		const bodyCore = cleanText(parsed.body, 4000);
		if (!bodyCore) throw new Error('Réponse IA vide.');
		const subjectBase = cleanText(parsed.subject, 180) || cleanText(message.subject, 180) || 'Votre message';
		const subject = /^re\s*:/i.test(subjectBase) ? subjectBase : `Re: ${subjectBase}`;
		return {
			subject,
			body: `${bodyCore}\n\n${brandSignature(settings)}`,
			mode: 'openai',
			model: result.model
		};
	} catch (error) {
		console.warn('[ai] brouillon IA impossible, repli local :', error?.message || error);
		const local = buildLocalContactDraft(message, knowledge, settings);
		return {
			...local,
			mode: 'local_fallback',
			warning: cleanText(error?.message || String(error), 300)
		};
	}
}

export async function sendContactReplyToVisitor({ messageId, subject, body }) {
	const id = String(messageId || '').trim();
	if (!id) throw httpError('Message introuvable.', 404);
	const message = await pbGetOne('contact_messages', id).catch((error) => {
		if (error?.status === 404) return null;
		throw error;
	});
	if (!message) throw httpError('Message introuvable.', 404);
	const cleanSubject = cleanText(subject, 200);
	const cleanBody = cleanText(body, 8000);
	if (!cleanSubject || !cleanBody) {
		throw httpError('L’objet et le message sont obligatoires.', 400);
	}
	const mail = await sendContactReplyEmail({
		to: message.email,
		subject: cleanSubject,
		body: cleanBody
	});
	if (!mail?.sent) {
		throw httpError(
			`E-mail non envoyé : ${mail?.error || mail?.reason || 'SMTP indisponible'}`,
			502
		);
	}
	const record = await pbUpdate('contact_messages', id, { status: 'replied' });
	return { ok: true, record, mailSent: true };
}
