/**
 * Jeu de données factices pour l'instance de démonstration Couleurs En Mosaïque.
 * Toutes les adresses utilisent le domaine réservé `.test` : aucun e-mail réel
 * n'est ciblé.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const UNIT_PRICE_CENTS = 2800;
const CURRENCY = 'eur';

const CLIENTS = [
	{
		name: 'Durand',
		firstname: 'Camille',
		email: 'camille.durand@exemple.test',
		phone: '06 12 34 56 01'
	},
	{
		name: 'Martin',
		firstname: 'Lucas',
		email: 'lucas.martin@exemple.test',
		phone: '06 12 34 56 02'
	},
	{
		name: 'Bernard',
		firstname: 'Inès',
		email: 'ines.bernard@exemple.test',
		phone: '06 12 34 56 03'
	},
	{
		name: 'Petit',
		firstname: 'Thomas',
		email: 'thomas.petit@exemple.test',
		phone: '06 12 34 56 04'
	},
	{
		name: 'Robert',
		firstname: 'Sophie',
		email: 'sophie.robert@exemple.test',
		phone: '06 12 34 56 05'
	},
	{
		name: 'Moreau',
		firstname: 'Mehdi',
		email: 'mehdi.moreau@exemple.test',
		phone: '06 12 34 56 06'
	},
	{
		name: 'Laurent',
		firstname: 'Clara',
		email: 'clara.laurent@exemple.test',
		phone: '06 12 34 56 07'
	},
	{
		name: 'Simon',
		firstname: 'Julien',
		email: 'julien.simon@exemple.test',
		phone: '06 12 34 56 08'
	}
];

function parisToday() {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Europe/Paris',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date());
}

function addDays(iso, days) {
	const date = new Date(`${iso}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

/**
 * Prochaine date à partir de `from + minOffset` tombant sur l'un des jours
 * de semaine autorisés (0 = dimanche … 6 = samedi).
 */
function nextWeekday(from, minOffset, allowedWeekdays) {
	let iso = addDays(from, minOffset);
	for (let i = 0; i < 14; i++) {
		const day = new Date(`${iso}T12:00:00Z`).getUTCDay();
		if (allowedWeekdays.includes(day)) return iso;
		iso = addDays(iso, 1);
	}
	return iso;
}

function datetime(iso, hour = 10) {
	return `${iso}T${String(hour).padStart(2, '0')}:00:00.000Z`;
}

function token() {
	return randomBytes(24).toString('hex');
}

function legacySlot(slotId) {
	return ['matin', 'samedi_matin', 'samedi_apresmidi'].includes(slotId) ? slotId : '';
}

function referenceFor(prefix, iso, index) {
	return `${prefix}-${String(iso || '').replace(/-/g, '')}-D${String(index + 1).padStart(2, '0')}`;
}

function appointmentRecord({
	client,
	course = 'Cours adulte',
	date = '',
	slot = 'matin',
	participants = 1,
	status = 'pending',
	message = '',
	reference = '',
	source = 'reservation',
	gift = false,
	recipient = null,
	notifyRecipient = false,
	recipientNotifyDate = '',
	paymentStatus = status === 'confirmed' || status === 'completed' ? 'paid' : 'unpaid',
	adminNotes = '',
	ai = null,
	today
}) {
	const paidLike = paymentStatus === 'paid';
	const record = {
		reference,
		name: client.name,
		firstname: client.firstname,
		email: client.email,
		phone: client.phone,
		course,
		participants,
		message,
		status,
		admin_notes: adminNotes,
		source,
		gift,
		recipient_name: recipient?.name || '',
		recipient_firstname: recipient?.firstname || '',
		recipient_email: recipient?.email || '',
		recipient_phone: recipient?.phone || '',
		notify_recipient: Boolean(notifyRecipient),
		recipient_notify_date: recipientNotifyDate,
		recipient_notified_at: '',
		payment_status: paymentStatus,
		unit_price_cents: UNIT_PRICE_CENTS,
		amount_cents: UNIT_PRICE_CENTS * participants,
		currency: CURRENCY,
		refund_deadline: gift
			? addDays(today, 14)
			: date
				? addDays(date, -7)
				: '',
		payment_token: token(),
		stripe_session_id: '',
		stripe_payment_intent_id: '',
		paid_at: paidLike ? datetime(date || today, 9) : '',
		payment_request_sent_at: status === 'awaiting_payment' ? datetime(today, 9) : '',
		ai_decision: ai?.decision || '',
		ai_outcome: ai?.outcome || '',
		ai_reason: ai?.reason || '',
		ai_message: ai?.message || '',
		ai_model: ai ? 'deepseek-v4.1-flash' : '',
		ai_analyzed_at: ai ? datetime(today, 8) : '',
		replies: []
	};
	if (!gift) {
		record.date = `${date} 00:00:00.000Z`;
		record.slot = legacySlot(slot);
		record.slot_key = slot;
	}
	return record;
}

function contactRecord({
	client,
	subject,
	message,
	status = 'new',
	source = 'contact'
}) {
	return {
		name: client.name,
		firstname: client.firstname,
		email: client.email,
		phone: client.phone,
		subject,
		message,
		status,
		source
	};
}

async function postJson(base, tokenValue, proxyHeaders, path, body) {
	const res = await fetch(`${base}${path}`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			...proxyHeaders,
			authorization: tokenValue
		},
		body: JSON.stringify(body)
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) {
		throw new Error(`POST ${path} → ${res.status} ${JSON.stringify(data)}`);
	}
	return data;
}

function imageFile(name) {
	const candidates = [
		resolve(process.cwd(), 'static', 'images', name),
		resolve(process.cwd(), 'build', 'client', 'images', name)
	];
	for (const candidate of candidates) {
		if (existsSync(candidate)) {
			return { buffer: readFileSync(candidate), filename: name };
		}
	}
	return null;
}

function mimeFor(filename) {
	if (filename.endsWith('.png')) return 'image/png';
	if (filename.endsWith('.webp')) return 'image/webp';
	if (filename.endsWith('.gif')) return 'image/gif';
	return 'image/jpeg';
}

async function createCreation(base, tokenValue, proxyHeaders, { email, title, description, image }) {
	const form = new FormData();
	form.append('email', email);
	form.append('title', title);
	form.append('description', description);
	const file = image ? imageFile(image) : null;
	if (file) {
		form.append('image', new Blob([file.buffer], { type: mimeFor(file.filename) }), file.filename);
	}
	const res = await fetch(`${base}/api/collections/client_creations/records`, {
		method: 'POST',
		headers: {
			...proxyHeaders,
			authorization: tokenValue
		},
		body: form
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) {
		throw new Error(`Création réalisation → ${res.status} ${JSON.stringify(data)}`);
	}
	return data;
}

/**
 * Insère les données factices après que la base a été vidée et re-seedée.
 */
export async function seedDemoFakeData({
	base,
	token: tokenValue,
	proxyHeaders = {},
	api,
	log = console.log,
	today = parisToday()
}) {
	const weekdayDate = (minOffset) => nextWeekday(today, minOffset, [1, 2, 3, 4, 5]);
	const saturdayDate = (minOffset) => nextWeekday(today, minOffset, [6]);

	log('Demandes de contact factices…');
	const messages = {
		sophie: await postJson(
			base,
			tokenValue,
			proxyHeaders,
			'/api/collections/contact_messages/records',
			contactRecord({
				client: CLIENTS[4],
				subject: "Demande d'informations",
				message:
					"Bonjour, je souhaiterais des renseignements sur les prochains cours pour débutants. Faut-il apporter son propre matériel ? Merci d'avance.",
				status: 'new',
				source: 'contact'
			})
		),
		clara: await postJson(
			base,
			tokenValue,
			proxyHeaders,
			'/api/collections/contact_messages/records',
			contactRecord({
				client: CLIENTS[6],
				subject: 'Question sur les cours enfants',
				message:
					"Ma fille a 8 ans et aimerait découvrir la mosaïque. Proposez-vous des séances adaptées le mercredi ou le samedi ?",
				status: 'read',
				source: 'contact'
			})
		),
		lucas: await postJson(
			base,
			tokenValue,
			proxyHeaders,
			'/api/collections/contact_messages/records',
			contactRecord({
				client: CLIENTS[1],
				subject: 'Demande d’informations',
				message:
					'Bonjour, est-il possible d’offrir un cours sous forme de bon cadeau ? Quelle est la durée de validité ?',
				status: 'replied',
				source: 'contact'
			})
		),
		mehdi: await postJson(
			base,
			tokenValue,
			proxyHeaders,
			'/api/collections/contact_messages/records',
			contactRecord({
				client: CLIENTS[5],
				subject: 'Réserver un cours',
				message: 'Je souhaite réserver une séance découverte pour deux personnes.',
				status: 'new',
				source: 'reservation'
			})
		),
		thomas: await postJson(
			base,
			tokenValue,
			proxyHeaders,
			'/api/collections/contact_messages/records',
			contactRecord({
				client: CLIENTS[3],
				subject: 'Réserver un cours',
				message: 'Réservation pour un cours adulte, deux participants.',
				status: 'read',
				source: 'reservation'
			})
		),
		julien: await postJson(
			base,
			tokenValue,
			proxyHeaders,
			'/api/collections/contact_messages/records',
			contactRecord({
				client: CLIENTS[7],
				subject: 'Réserver un cours',
				message:
					'Bonjour, nous sommes un groupe de 12 personnes et cherchons une séance privatisée pour un anniversaire.',
				status: 'new',
				source: 'reservation'
			})
		),
		groupe: await postJson(
			base,
			tokenValue,
			proxyHeaders,
			'/api/collections/contact_messages/records',
			{
				name: 'Association Les Couleurs',
				firstname: 'Atelier',
				email: 'association.couleurs@exemple.test',
				phone: '03 20 00 00 00',
				subject: 'Demande pour un groupe',
				message:
					'Bonjour, notre association recherche un atelier mosaïque pour 8 personnes en janvier. Pouvez-vous nous faire une proposition ?',
				status: 'new',
				source: 'contact'
			}
		)
	};

	log('Rendez-vous et historique…');
	const appointment = async (record) =>
		postJson(base, tokenValue, proxyHeaders, '/api/collections/appointments/records', record);

	const camille = CLIENTS[0];
	const lucas = CLIENTS[1];
	const ines = CLIENTS[2];
	const thomas = CLIENTS[3];
	const sophie = CLIENTS[4];
	const mehdi = CLIENTS[5];
	const clara = CLIENTS[6];
	const julien = CLIENTS[7];

	// Camille : deux cours passés + un cours confirmé à venir (membre fidèle)
	const camillePast1 = addDays(today, -62);
	const camillePast2 = addDays(today, -31);
	const camilleNext = weekdayDate(6);
	await appointment(
		appointmentRecord({
			client: camille,
			course: 'Cours adulte',
			date: camillePast1,
			slot: 'matin',
			participants: 1,
			status: 'completed',
			reference: referenceFor('RDV', camillePast1, 0),
			message: 'Première séance : découverte des bases de la pose de tesselles.',
			adminNotes: 'Très à l’aise, souhaite poursuivre sur un projet personnel.',
			ai: {
				decision: 'confirm',
				outcome: 'auto_confirmed',
				reason: 'Créneau disponible et conforme aux règles.',
				message: 'Votre cours est confirmé.'
			},
			source: 'reservation',
			today
		})
	);
	await appointment(
		appointmentRecord({
			client: camille,
			course: 'Cours adulte',
			date: camillePast2,
			slot: 'matin',
			participants: 1,
			status: 'completed',
			reference: referenceFor('RDV', camillePast2, 0),
			message: 'Deuxième séance : coupe des tesselles et pose sur support.',
			adminNotes: 'Projet en cours : miroir floral.',
			source: 'reservation',
			today
		})
	);
	await appointment(
		appointmentRecord({
			client: camille,
			course: 'Cours adulte',
			date: camilleNext,
			slot: 'matin',
			participants: 1,
			status: 'confirmed',
			reference: referenceFor('RDV', camilleNext, 0),
			message: 'Prochaine séance pour terminer le miroir.',
			ai: {
				decision: 'confirm',
				outcome: 'auto_confirmed',
				reason: 'Date ouverte, capacité suffisante.',
				message: 'Votre réservation est confirmée.'
			},
			source: 'reservation',
			today
		})
	);

	// Lucas : un cours passé + un cours confirmé à venir
	const lucasPast = addDays(today, -45);
	const lucasNext = weekdayDate(10);
	await appointment(
		appointmentRecord({
			client: lucas,
			course: 'Cours duo / famille',
			date: lucasPast,
			slot: 'samedi_matin',
			participants: 2,
			status: 'completed',
			reference: referenceFor('RDV', lucasPast, 1),
			message: 'Atelier découverte en duo.',
			source: 'reservation',
			today
		})
	);
	await appointment(
		appointmentRecord({
			client: lucas,
			course: 'Cours duo / famille',
			date: lucasNext,
			slot: 'samedi_matin',
			participants: 2,
			status: 'confirmed',
			reference: referenceFor('RDV', lucasNext, 1),
			message: 'Deuxième atelier en duo.',
			ai: {
				decision: 'confirm',
				outcome: 'auto_confirmed',
				reason: 'Samedi matin disponible.',
				message: 'Votre cours est confirmé.'
			},
			source: 'reservation',
			today
		})
	);

	// Inès : un cours passé + un cours confirmé à venir
	const inesPast = addDays(today, -24);
	const inesNext = saturdayDate(15);
	await appointment(
		appointmentRecord({
			client: ines,
			course: 'Cours adulte',
			date: inesPast,
			slot: 'matin',
			participants: 1,
			status: 'completed',
			reference: referenceFor('RDV', inesPast, 2),
			source: 'reservation',
			today
		})
	);
	await appointment(
		appointmentRecord({
			client: ines,
			course: 'Cours adulte',
			date: inesNext,
			slot: 'samedi_apresmidi',
			participants: 1,
			status: 'confirmed',
			reference: referenceFor('RDV', inesNext, 2),
			message: 'Séance de perfectionnement sur les contours.',
			source: 'reservation',
			today
		})
	);

	// Thomas : historique, annulation et demande en attente de paiement
	const thomasPast = addDays(today, -78);
	const thomasCancelled = addDays(today, -50);
	const thomasAwaiting = weekdayDate(8);
	await appointment(
		appointmentRecord({
			client: thomas,
			course: 'Cours adulte',
			date: thomasPast,
			slot: 'matin',
			participants: 1,
			status: 'completed',
			reference: referenceFor('RDV', thomasPast, 3),
			source: 'reservation',
			today
		})
	);
	await appointment(
		appointmentRecord({
			client: thomas,
			course: 'Cours adulte',
			date: thomasCancelled,
			slot: 'matin',
			participants: 1,
			status: 'cancelled',
			paymentStatus: 'refunded',
			reference: referenceFor('RDV', thomasCancelled, 3),
			adminNotes: 'Annulé par le client pour raison personnelle, remboursé.',
			source: 'reservation',
			today
		})
	);
	const thomasRecord = await appointment(
		appointmentRecord({
			client: thomas,
			course: 'Cours adulte',
			date: thomasAwaiting,
			slot: 'matin',
			participants: 2,
			status: 'awaiting_payment',
			reference: referenceFor('RDV', thomasAwaiting, 3),
			message: 'Réservation pour un cours adulte, deux participants.',
			ai: {
				decision: 'confirm',
				outcome: 'auto_confirmed',
				reason: 'Demande conforme, places disponibles.',
				message: 'Vous pouvez régler votre cours en ligne pour confirmer la réservation.'
			},
			source: 'reservation',
			today
		})
	);

	// Sophie : un cours passé + un bon cadeau confirmé
	const sophiePast = addDays(today, -14);
	await appointment(
		appointmentRecord({
			client: sophie,
			course: 'Cours enfant (à partir de 7 ans)',
			date: sophiePast,
			slot: 'samedi_matin',
			participants: 1,
			status: 'completed',
			reference: referenceFor('RDV', sophiePast, 4),
			source: 'reservation',
			today
		})
	);
	await appointment(
		appointmentRecord({
			client: sophie,
			course: 'Cours adulte',
			gift: true,
			participants: 1,
			status: 'confirmed',
			reference: `CAD-${today.replace(/-/g, '')}-G01`,
			message: 'Bon cadeau pour ma sœur, à utiliser quand elle le souhaite.',
			recipient: {
				name: 'Martin',
				firstname: 'Alice',
				email: 'alice.martin@exemple.test',
				phone: '06 12 34 56 09'
			},
			notifyRecipient: true,
			recipientNotifyDate: addDays(today, 12),
			adminNotes: 'Bon cadeau payé, envoi automatique à la date choisie.',
			source: 'reservation',
			today
		})
	);

	// Mehdi : demande de réservation en attente
	const mehdiDate = weekdayDate(4);
	const mehdiRecord = await appointment(
		appointmentRecord({
			client: mehdi,
			course: 'Cours duo / famille',
			date: mehdiDate,
			slot: 'matin',
			participants: 2,
			status: 'pending',
			reference: referenceFor('RDV', mehdiDate, 5),
			message: 'Je souhaite réserver une séance découverte pour deux personnes.',
			source: 'reservation',
			today
		})
	);
	await api(`/api/collections/appointments/records/${mehdiRecord.id}`, {
		method: 'PATCH',
		body: { contact_message: messages.mehdi.id }
	});
	await api(`/api/collections/appointments/records/${thomasRecord.id}`, {
		method: 'PATCH',
		body: { contact_message: messages.thomas.id }
	});

	// Clara : demande décalée à une autre date
	const claraDate = weekdayDate(7);
	await appointment(
		appointmentRecord({
			client: clara,
			course: 'Cours enfant (à partir de 7 ans)',
			date: claraDate,
			slot: 'matin',
			participants: 1,
			status: 'reschedule',
			reference: referenceFor('RDV', claraDate, 6),
			message: 'Cours pour ma fille de 8 ans, idéalement un mercredi après-midi.',
			adminNotes: 'Créneau du mercredi après-midi non ouvert : invitation à choisir une autre date.',
			ai: {
				decision: 'reschedule',
				outcome: 'reschedule_sent',
				reason: 'Le créneau demandé n’est pas ouvert ce jour-là.',
				message: 'Merci de choisir un autre créneau disponible pour ce cours.'
			},
			source: 'reservation',
			today
		})
	);

	// Julien : demande de groupe refusée par IA, en attente de validation admin
	const julienDate = weekdayDate(9);
	const julienRecord = await appointment(
		appointmentRecord({
			client: julien,
			course: 'Groupe (sur demande)',
			date: julienDate,
			slot: 'matin',
			participants: 12,
			status: 'pending',
			reference: referenceFor('RDV', julienDate, 7),
			message:
				'Bonjour, nous sommes un groupe de 12 personnes et cherchons une séance privatisée pour un anniversaire.',
			ai: {
				decision: 'refuse',
				outcome: 'refusal_pending',
				reason: 'Le nombre de participants (12) dépasse la capacité de l’atelier.',
				message: 'Nous ne pouvons malheureusement pas accueillir un groupe de cette taille dans nos cours.'
			},
			source: 'reservation',
			today
		})
	);
	await api(`/api/collections/appointments/records/${julienRecord.id}`, {
		method: 'PATCH',
		body: { contact_message: messages.julien.id }
	});

	log('Réalisations des élèves…');
	await createCreation(base, tokenValue, proxyHeaders, {
		email: camille.email,
		title: 'Miroir en mosaïque — rosace',
		description: 'Miroir rond orné d’une rosace de tesselles colorées, réalisé pendant les cours du soir.',
		image: 'realisation-1.jpg'
	});
	await createCreation(base, tokenValue, proxyHeaders, {
		email: lucas.email,
		title: 'Dessous-de-plat « Vague »',
		description: 'Dessous-de-plat en pâte de verre et émaux, première réalisation en duo.',
		image: 'realisation-2.jpg'
	});
	await createCreation(base, tokenValue, proxyHeaders, {
		email: ines.email,
		title: 'Buste de femme — inspiration antique',
		description: 'Interprétation libre d’un buste antique en mosaïque, travail sur les dégradés.',
		image: 'realisation-3.jpg'
	});
	await createCreation(base, tokenValue, proxyHeaders, {
		email: sophie.email,
		title: 'Oiseau en pâte de verre',
		description: 'Petite composition décorative réalisée lors de l’atelier découverte enfants.',
		image: 'cours-2.jpg'
	});

	log('Produits de la boutique…');
	const productDefs = [
		{
			title: 'Kit mosaïque débutant',
			slug: 'kit-mosaique-debutant',
			description:
				'Kit complet pour découvrir la mosaïque à la maison : tesselles colorées, support, colle et pince.',
			price_cents: 3900,
			image_url: '/images/couleurs_mosaique_objets_1.png',
			sort_order: 1
		},
		{
			title: 'Bon cadeau — Cours découverte 2h30',
			slug: 'bon-cadeau-cours-decouverte',
			description:
				'Un cours de mosaïque de 2h30 à offrir, valable pour une personne, matériel fourni.',
			price_cents: 2800,
			image_url: '/images/atelier-mosaique-1.jpg',
			sort_order: 2
		},
		{
			title: 'Œuvre originale « Lézard »',
			slug: 'oeuvre-originale-lezard',
			description:
				'Pièce unique en mosaïque, réalisée à la main à l’atelier, idéale pour une décoration murale.',
			price_cents: 18500,
			image_url: '/images/couleurs_mosaique_objets_3_lezard.png',
			sort_order: 3
		},
		{
			title: 'Stage vacances — duo parent/enfant',
			slug: 'stage-vacances-duo',
			description:
				'Deux demi-journées pour créer ensemble une mosaïque sur le thème du jardin.',
			price_cents: 8900,
			image_url: '/images/cours-1.jpg',
			sort_order: 4
		},
		{
			title: 'Carnet de croquis mosaïque',
			slug: 'carnet-croquis-mosaique',
			description:
				'Carnet relié pour dessiner et préparer vos projets, avec pages quadrillées et conseils de composition.',
			price_cents: 1800,
			image_url: '/images/atelier-mosaique-2.jpg',
			sort_order: 5
		},
		{
			title: 'Composition murale « Croix »',
			slug: 'composition-murale-croix',
			description:
				'Composition décorative en mosaïque sur support bois, dimensions 30 × 40 cm environ.',
			price_cents: 12000,
			image_url: '/images/couleurs_mosaique_objets_2_croix_1.png',
			sort_order: 6
		}
	];

	const products = [];
	for (const def of productDefs) {
		const created = await postJson(
			base,
			tokenValue,
			proxyHeaders,
			'/api/collections/shop_products/records',
			{
				...def,
				currency: CURRENCY,
				active: true,
				stripe_product_id: '',
				stripe_price_id: '',
				stripe_synced_at: ''
			}
		);
		products.push(created);
	}

	log('Commandes de démonstration…');
	const orderDefs = [
		{
			email: camille.email,
			customer_name: 'Camille Durand',
			lines: [
				{ product: products[0], quantity: 1 },
				{ product: products[4], quantity: 1 }
			],
			daysAgo: 12
		},
		{
			email: lucas.email,
			customer_name: 'Lucas Martin',
			lines: [{ product: products[1], quantity: 2 }],
			daysAgo: 4
		}
	];
	let orderIndex = 0;
	for (const def of orderDefs) {
		orderIndex++;
		const items = def.lines.map(({ product, quantity }) => ({
			product_id: product.id,
			title: product.title,
			slug: product.slug,
			price_cents: product.price_cents,
			currency: CURRENCY,
			image_url: product.image_url,
			quantity
		}));
		const amount = items.reduce((sum, item) => sum + item.price_cents * item.quantity, 0);
		const orderDate = addDays(today, -def.daysAgo);
		await postJson(base, tokenValue, proxyHeaders, '/api/collections/shop_orders/records', {
			reference: `CMD-DEMO-${today.replace(/-/g, '')}-${String(orderIndex).padStart(2, '0')}`,
			email: def.email,
			customer_name: def.customer_name,
			items,
			amount_cents: amount,
			currency: CURRENCY,
			status: 'paid',
			stripe_session_id: '',
			stripe_payment_intent_id: '',
			paid_at: datetime(orderDate, 11),
			payment_token: token()
		});
	}

	return {
		members: CLIENTS.length,
		appointments: 15,
		contactMessages: Object.keys(messages).length,
		creations: 4,
		products: products.length,
		orders: orderDefs.length
	};
}
