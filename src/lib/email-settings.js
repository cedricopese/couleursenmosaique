/**
 * Configuration des e-mails transactionnels du site.
 * Module pur (client + serveur + scripts) : valeurs par défaut, schéma des
 * champs éditables dans le panneau Réglages et fusion/normalisation.
 */

export const EMAIL_TEMPLATE_OPTIONS = [
	['contact_admin', 'Notification — message de contact'],
	['contact_ack', 'Accusé — message de contact'],
	['booking_admin', 'Notification — demande de rendez-vous'],
	['booking_ack', 'Accusé — demande de rendez-vous'],
	['payment_request', 'Demande confirmée – paiement à effectuer'],
	['reschedule', 'Demande à décaler – choisir une autre date'],
	['refused', 'Demande refusée'],
	['gift_notification', 'Cadeau – information au destinataire'],
	['confirmed', 'Rendez-vous confirmé'],
	['cancelled', 'Rendez-vous annulé'],
	['updated', 'Rendez-vous modifié'],
	['reminder', 'Rappel avant le cours'],
	['shop_order_confirmation', 'Commande — remerciement et récapitulatif'],
	['shop_order_preparing', 'Commande — en préparation'],
	['shop_order_shipped', 'Commande — expédiée'],
	['shop_order_delivered', 'Commande — livrée'],
	['shop_order_cancelled', 'Commande — annulée']
];

export const EMAIL_BADGE_TONES = [
	['neutral', 'Neutre (orange)'],
	['success', 'Succès (vert)'],
	['danger', 'Alerte (rouge)']
];

export const EMAIL_TEMPLATE_FIELDS = [
	{ key: 'subject', label: 'Objet de l’e-mail', kind: 'text', placeholder: 'Objet affiché dans la boîte mail' },
	{
		key: 'preheader',
		label: 'Texte de pré-en-tête',
		kind: 'text',
		placeholder: 'Aperçu affiché à côté de l’objet dans la plupart des boîtes mail'
	},
	{ key: 'badge', label: 'Badge au-dessus du titre (vide = masqué)', kind: 'text' },
	{ key: 'badge_tone', label: 'Couleur du badge', kind: 'select', options: EMAIL_BADGE_TONES },
	{ key: 'title', label: 'Titre principal', kind: 'text' },
	{ key: 'greeting', label: 'Formule de salutation (vide = aucune)', kind: 'text', placeholder: 'Bonjour {{prenom}},' },
	{ key: 'intro', label: 'Texte d’introduction', kind: 'textarea', rows: 3 },
	{ key: 'info', label: 'Encadré d’informations (vide = masqué)', kind: 'textarea', rows: 3 },
	{ key: 'cta_label', label: 'Bouton principal — libellé (vide = masqué)', kind: 'text' },
	{ key: 'cta_url', label: 'Bouton principal — lien', kind: 'text' },
	{ key: 'secondary1_label', label: 'Lien secondaire 1 — libellé (vide = masqué)', kind: 'text' },
	{ key: 'secondary1_url', label: 'Lien secondaire 1 — lien', kind: 'text' },
	{ key: 'secondary2_label', label: 'Lien secondaire 2 — libellé (vide = masqué)', kind: 'text' },
	{ key: 'secondary2_url', label: 'Lien secondaire 2 — lien', kind: 'text' },
	{ key: 'footer_note', label: 'Mention en pied d’e-mail (optionnel)', kind: 'text' }
];

export const EMAIL_LABEL_FIELDS = [
	{ key: 'name', label: 'Nom (fiche contact)' },
	{ key: 'email', label: 'E-mail (fiche contact)' },
	{ key: 'phone', label: 'Téléphone (fiche contact)' },
	{ key: 'subject', label: 'Objet (fiche contact)' },
	{ key: 'date_requested', label: 'Date demandée (demande de rendez-vous)' },
	{ key: 'reference', label: 'Référence' },
	{ key: 'date', label: 'Date' },
	{ key: 'slot', label: 'Créneau' },
	{ key: 'course', label: 'Cours' },
	{ key: 'participants', label: 'Participants' },
	{ key: 'location', label: 'Lieu' },
	{ key: 'admin_message', label: 'Message (e-mail à l’atelier)' },
	{ key: 'visitor_message', label: 'Message (accusé au visiteur)' },
	{ key: 'changes', label: 'Modifications (e-mail de modification)' },
	{ key: 'gift', label: 'Bon cadeau' },
	{ key: 'recipient', label: 'Destinataire' },
	{ key: 'recipient_email', label: 'E-mail du destinataire' },
	{ key: 'recipient_phone', label: 'Téléphone du destinataire' },
	{ key: 'notify_date', label: "Date d'envoi de l'information" },
	{ key: 'amount', label: 'Montant' },
	{ key: 'refund_deadline', label: 'Date limite de remboursement' },
	{ key: 'offered_by', label: 'Offert par' },
	{ key: 'order_date', label: 'Date de la commande' },
	{ key: 'order_items', label: 'Articles commandés' },
	{ key: 'order_total', label: 'Total de la commande' },
	{ key: 'order_status', label: 'Statut de la commande' },
	{ key: 'order_delivery', label: 'Adresse de livraison' },
	{ key: 'order_tracking', label: 'Numéro de suivi' },
	{ key: 'order_tracking_url', label: 'Lien de suivi' }
];

export const EMAIL_STYLE_COLOR_GROUPS = [
	{
		title: 'Couleurs générales',
		fields: [
			{ key: 'page_bg', label: 'Fond de page' },
			{ key: 'card_bg', label: 'Fond de la carte' },
			{ key: 'heading', label: 'Titres' },
			{ key: 'text', label: 'Texte courant' },
			{ key: 'muted', label: 'Texte secondaire' },
			{ key: 'box_bg', label: 'Fond des encadrés' }
		]
	},
	{
		title: 'En-tête',
		fields: [
			{ key: 'header_bg', label: 'Fond de l’en-tête' },
			{ key: 'header_text', label: 'Texte de l’en-tête' },
			{ key: 'accent', label: 'Couleur du texte à côté du logo' }
		]
	},
	{
		title: 'Couleurs des bordures',
		fields: [
			{ key: 'card_border_color', label: 'Bordure de la carte' },
			{ key: 'table_border_color', label: 'Bordure du tableau récapitulatif' },
			{ key: 'border_soft', label: 'Séparateurs internes du tableau' },
			{ key: 'info_border_color', label: 'Bordure de l’encadré d’informations' },
			{ key: 'message_border_color', label: 'Bordure de l’encadré du message' },
			{ key: 'changes_border_color', label: 'Bordure de l’encadré des modifications' },
			{ key: 'header_divider_color', label: 'Bordure de séparation de l’en-tête' },
			{ key: 'border', label: 'Filet du pied d’e-mail' }
		]
	},
	{
		title: 'Bouton & pied d’e-mail',
		fields: [
			{ key: 'button_bg', label: 'Fond du bouton' },
			{ key: 'button_text', label: 'Texte du bouton' },
			{ key: 'footer_note', label: 'Mention de pied d’e-mail' }
		]
	},
	{
		title: 'Badges & modifications',
		fields: [
			{ key: 'badge_neutral_bg', label: 'Badge neutre — fond' },
			{ key: 'badge_neutral_text', label: 'Badge neutre — texte' },
			{ key: 'badge_success_bg', label: 'Badge succès — fond' },
			{ key: 'badge_success_text', label: 'Badge succès — texte' },
			{ key: 'badge_danger_bg', label: 'Badge alerte — fond' },
			{ key: 'badge_danger_text', label: 'Badge alerte — texte' },
			{ key: 'changes_bg', label: 'Encadré modifications — fond' },
			{ key: 'changes_text', label: 'Encadré modifications — texte' }
		]
	}
];

export const EMAIL_STYLE_TEXT_FIELDS = [
	{
		key: 'font_family',
		label: 'Police (pile CSS)',
		kind: 'text',
		placeholder: "'Poppins','Segoe UI',Helvetica,Arial,sans-serif"
	}
];

export const EMAIL_STYLE_NUMBER_FIELDS = [
	{ key: 'max_width', label: 'Largeur maximale de l’e-mail', min: 420, max: 800, step: 10, unit: 'px' },
	{ key: 'heading_size', label: 'Taille des titres', min: 16, max: 40, step: 1, unit: 'px' },
	{ key: 'body_size', label: 'Taille du texte', min: 12, max: 22, step: 1, unit: 'px' },
	{ key: 'small_size', label: 'Taille du texte secondaire', min: 10, max: 18, step: 1, unit: 'px' },
	{ key: 'tiny_size', label: 'Taille des libellés / badges', min: 9, max: 16, step: 1, unit: 'px' }
];

export const EMAIL_STYLE_HEADER_NUMBER_FIELDS = [
	{ key: 'logo_size', label: 'Taille du logo texte', min: 16, max: 40, step: 1, unit: 'px' },
	{ key: 'logo_image_height', label: 'Hauteur du logo image', min: 16, max: 140, step: 1, unit: 'px' },
	{ key: 'tagline_size', label: 'Texte à côté du logo — taille', min: 8, max: 24, step: 1, unit: 'px' },
	{ key: 'tagline_weight', label: 'Texte à côté du logo — graisse', min: 100, max: 900, step: 100, unit: '' },
	{ key: 'tagline_line_height', label: 'Texte à côté du logo — interligne', min: 1, max: 2.5, step: 0.05, unit: '' },
	{ key: 'tagline_letter_spacing', label: 'Texte à côté du logo — interlettrage', min: -2, max: 10, step: 0.1, unit: 'px' },
	{ key: 'tagline_gap', label: 'Texte à côté du logo — espace entre les deux lignes', min: 0, max: 40, step: 1, unit: 'px' }
];

export const EMAIL_STYLE_BORDER_FIELDS = [
	{ key: 'card_border_width', label: 'Épaisseur — carte de l’e-mail', min: 0, max: 12, step: 1, unit: 'px' },
	{ key: 'table_border_width', label: 'Épaisseur — tableau récapitulatif', min: 0, max: 12, step: 1, unit: 'px' },
	{ key: 'info_border_width', label: 'Épaisseur — encadré d’informations', min: 0, max: 12, step: 1, unit: 'px' },
	{ key: 'message_border_width', label: 'Épaisseur — bord gauche du message', min: 0, max: 12, step: 1, unit: 'px' },
	{ key: 'changes_border_width', label: 'Épaisseur — bord gauche des modifications', min: 0, max: 12, step: 1, unit: 'px' },
	{ key: 'header_divider_width', label: 'Épaisseur — bordure de séparation de l’en-tête', min: 0, max: 12, step: 1, unit: 'px' },
	{ key: 'header_divider_gap', label: 'Distance autour de la bordure de l’en-tête', min: 0, max: 80, step: 1, unit: 'px' }
];

export const EMAIL_STYLE_RADIUS_FIELDS = [
	{ key: 'card_radius', label: 'Conteneur global de l’e-mail', min: 0, max: 40, step: 1, unit: 'px' },
	{ key: 'header_radius', label: 'En-tête', min: 0, max: 40, step: 1, unit: 'px' },
	{ key: 'table_radius', label: 'Tableau récapitulatif', min: 0, max: 40, step: 1, unit: 'px' },
	{ key: 'box_radius', label: 'Encadré d’informations', min: 0, max: 40, step: 1, unit: 'px' },
	{ key: 'message_box_radius', label: 'Encadré du message', min: 0, max: 40, step: 1, unit: 'px' },
	{ key: 'changes_box_radius', label: 'Encadré des modifications', min: 0, max: 40, step: 1, unit: 'px' },
	{ key: 'badge_radius', label: 'Badge', min: 0, max: 999, step: 1, unit: 'px' },
	{ key: 'button_radius', label: 'Bouton principal', min: 0, max: 999, step: 1, unit: 'px' }
];

export const EMAIL_PLACEHOLDERS = [
	['{{nom}}', 'Nom du visiteur'],
	['{{prenom}}', 'Prénom (ou nom / « Madame, Monsieur »)'],
	['{{nom_complet}}', 'Prénom + nom'],
	['{{email}}', 'E-mail du visiteur'],
	['{{email_site}}', 'E-mail de contact du site (Identité)'],
	['{{telephone}}', 'Téléphone du site (Identité)'],
	['{{telephone_lien}}', 'Lien téléphonique tel: du site'],
	['{{site}}', 'URL du site'],
	['{{marque}}', 'Nom du site (lignes du logo)'],
	['{{objet}}', 'Objet du message de contact'],
	['{{message}}', 'Message du visiteur'],
	['{{reference}}', 'Référence du rendez-vous'],
	['{{date}}', 'Date du rendez-vous (ex. Lundi 28 décembre 2026)'],
	['{{date_min}}', 'Date du rendez-vous en minuscules'],
	['{{creneau}}', 'Créneau du rendez-vous'],
	['{{cours}}', 'Cours choisi'],
	['{{participants}}', 'Nombre de participants'],
	['{{itineraire}}', 'Lien Google Maps vers l’adresse du site'],
	['{{type_reservation}}', 'Type de réservation (cours ou bon cadeau)'],
	['{{motif}}', "Motif / précision (demande à décaler ou refusée)"],
	['{{montant}}', 'Montant total de la réservation ou de la commande'],
	['{{lien_paiement}}', 'Lien vers la page de paiement sécurisée'],
	['{{date_limite_remboursement}}', 'Date limite de remboursement'],
	['{{destinataire_prenom}}', 'Prénom du destinataire du bon cadeau'],
	['{{destinataire_nom}}', 'Nom du destinataire du bon cadeau'],
	['{{destinataire_nom_complet}}', 'Prénom + nom du destinataire du bon cadeau'],
	['{{destinataire_email}}', 'E-mail du destinataire du bon cadeau'],
	['{{destinataire_telephone}}', 'Téléphone du destinataire du bon cadeau'],
	['{{reference_commande}}', 'Référence de la commande'],
	['{{date_commande}}', 'Date de la commande'],
	['{{statut_commande}}', 'Statut de la commande (en préparation, expédiée, livrée…)'],
	['{{suivi_commande}}', 'Numéro de suivi de la commande'],
	['{{lien_suivi}}', 'Lien de suivi du transporteur'],
	['{{adresse_livraison}}', 'Adresse de livraison complète de la commande']
];

export const DEFAULT_EMAIL_COLORS = {
	page_bg: '#f4f1ec',
	card_bg: '#ffffff',
	heading: '#14110e',
	text: '#24211d',
	muted: '#6f6a63',
	border: '#e9e4dc',
	border_soft: '#efeae2',
	box_bg: '#faf8f4',
	header_bg: '#14110e',
	header_text: '#ffffff',
	accent: '#ffa500',
	header_divider_color: '#5b554d',
	card_border_color: '#e9e4dc',
	table_border_color: '#e9e4dc',
	info_border_color: '#e9e4dc',
	message_border_color: '#ffa500',
	changes_border_color: '#ffa500',
	button_bg: '#32373c',
	button_text: '#ffffff',
	footer_note: '#8b857d',
	badge_neutral_bg: '#fff3dd',
	badge_neutral_text: '#8a5300',
	badge_success_bg: '#e7f5ec',
	badge_success_text: '#1f7a3d',
	badge_danger_bg: '#fbeaea',
	badge_danger_text: '#a83232',
	changes_bg: '#fff7e8',
	changes_text: '#8a5300'
};

export const DEFAULT_EMAIL_STYLE = {
	colors: { ...DEFAULT_EMAIL_COLORS },
	font_family: "'Poppins','Segoe UI',Helvetica,Arial,sans-serif",
	logo_image: '',
	max_width: 600,
	card_radius: 16,
	header_radius: 16,
	logo_size: 23,
	logo_image_height: 52,
	tagline_size: 12,
	tagline_weight: 500,
	tagline_line_height: 1.35,
	tagline_letter_spacing: 0,
	tagline_gap: 4,
	heading_size: 22,
	body_size: 15,
	small_size: 13,
	tiny_size: 12,
	button_radius: 999,
	badge_radius: 999,
	table_radius: 12,
	box_radius: 12,
	message_box_radius: 10,
	changes_box_radius: 10,
	card_border_width: 1,
	table_border_width: 1,
	info_border_width: 0,
	message_border_width: 4,
	changes_border_width: 4,
	header_divider_width: 1,
	header_divider_gap: 16
};

export const DEFAULT_EMAIL_LABELS = {
	name: 'Nom',
	email: 'E-mail',
	phone: 'Téléphone',
	subject: 'Objet',
	date_requested: 'Date demandée',
	reference: 'Référence',
	date: 'Date',
	slot: 'Créneau',
	course: 'Cours',
	participants: 'Participants',
	location: 'Lieu',
	admin_message: 'Message',
	visitor_message: 'Votre message',
	changes: 'Modifications',
	gift: 'Bon cadeau',
	recipient: 'Destinataire',
	recipient_email: 'E-mail du destinataire',
	recipient_phone: 'Téléphone du destinataire',
	notify_date: "Date d'envoi de l'information",
	amount: 'Montant',
	refund_deadline: 'Date limite de remboursement',
	offered_by: 'Offert par',
	order_date: 'Date de la commande',
	order_items: 'Articles commandés',
	order_total: 'Total de la commande',
	order_status: 'Statut de la commande',
	order_delivery: 'Adresse de livraison',
	order_tracking: 'Numéro de suivi',
	order_tracking_url: 'Lien de suivi'
};

const ADMIN_ACTIONS = {
	cta_label: 'Répondre au visiteur',
	cta_url: 'mailto:{{email}}',
	secondary1_label: 'Ouvrir l’administration',
	secondary1_url: '{{site}}/admin',
	secondary2_label: 'Répondre par e-mail : {{email}}',
	secondary2_url: 'mailto:{{email}}',
	footer_note: ''
};

const CONFIRMED_INFO =
	'Merci de vous présenter à l’adresse indiquée quelques minutes avant le début du cours. Pour toute question, répondez à cet e-mail ou appelez le {{telephone}}.';

export const DEFAULT_EMAIL_TEMPLATES = {
	contact_admin: {
		subject: '[{{marque}}] {{objet}}',
		preheader: '{{nom_complet}} — {{objet}}',
		badge: 'Nouveau message',
		badge_tone: 'neutral',
		title: 'Nouveau message depuis le site',
		greeting: '',
		intro: 'Un nouveau message vient d’être envoyé depuis le formulaire de contact.',
		info: '',
		...ADMIN_ACTIONS
	},
	contact_ack: {
		subject: 'Votre message — {{marque}}',
		preheader: 'Nous avons bien reçu votre message et vous répondrons dans les plus brefs délais.',
		badge: 'Message reçu',
		badge_tone: 'success',
		title: 'Merci pour votre message',
		greeting: 'Bonjour {{prenom}},',
		intro: 'Nous avons bien reçu votre message et vous répondrons dans les plus brefs délais.',
		info: '',
		cta_label: 'Voir le site',
		cta_url: '{{site}}',
		secondary1_label: '{{email_site}}',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	booking_admin: {
		subject: '[{{marque}}] Demande de rendez-vous — {{nom_complet}}',
		preheader: '{{nom_complet}} — demande de rendez-vous du {{date_min}}',
		badge: 'Demande de rendez-vous',
		badge_tone: 'neutral',
		title: 'Nouvelle demande de rendez-vous',
		greeting: '',
		intro: 'Une nouvelle demande de rendez-vous vient d’être envoyée depuis le site.',
		info: '',
		...ADMIN_ACTIONS
	},
	booking_ack: {
		subject: 'Votre demande de rendez-vous — {{marque}}',
		preheader: 'Demande enregistrée sous la référence {{reference}}. Nous vous confirmerons le créneau rapidement.',
		badge: 'Message reçu',
		badge_tone: 'success',
		title: 'Votre demande de rendez-vous est bien reçue',
		greeting: 'Bonjour {{prenom}},',
		intro:
			'Nous avons bien reçu votre demande de rendez-vous et vous répondrons dans les plus brefs délais pour vous confirmer le créneau.',
		info: 'Votre demande n’est pas encore confirmée : nous vous recontacterons pour valider le créneau. Si elle est confirmée, vous recevrez un lien de paiement sécurisé pour valider définitivement votre réservation. Pour toute question, répondez à cet e-mail ou appelez le {{telephone}}.',
		cta_label: 'Voir le site',
		cta_url: '{{site}}',
		secondary1_label: '{{email_site}}',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	payment_request: {
		subject: 'Votre demande de réservation est confirmée — paiement à effectuer — {{marque}}',
		preheader: 'Pour valider votre réservation, merci d’effectuer le paiement sécurisé ({{montant}}).',
		badge: 'Paiement en attente',
		badge_tone: 'neutral',
		title: 'Votre demande est confirmée : il reste à effectuer le paiement',
		greeting: 'Bonjour {{prenom}},',
		intro:
			'Bonne nouvelle : votre demande de {{type_reservation}} est confirmée. Pour valider définitivement votre réservation, merci d’effectuer le paiement en ligne en cliquant sur le bouton ci-dessous.',
		info: 'Le paiement est sécurisé par Stripe. Votre réservation sera confirmée dès réception du paiement. Pour toute question, répondez à cet e-mail ou appelez le {{telephone}}.',
		cta_label: 'Payer ma réservation',
		cta_url: '{{lien_paiement}}',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	reschedule: {
		subject: 'Votre demande de réservation – choisir une autre date – {{marque}}',
		preheader: 'Le créneau demandé ({{date_min}}, {{creneau}}) n’est pas disponible.',
		badge: 'Autre date à choisir',
		badge_tone: 'neutral',
		title: 'Merci de choisir une autre date',
		greeting: 'Bonjour {{prenom}},',
		intro:
			'Votre demande de rendez-vous pour le {{date_min}} ({{creneau}}) ne peut pas être confirmée : {{motif}}',
		info: 'Merci de nous indiquer une nouvelle date et un nouveau créneau depuis le formulaire de réservation. Si vous avez besoin d’aide, répondez à cet e-mail ou appelez le {{telephone}}.',
		cta_label: 'Choisir une autre date',
		cta_url: '{{site}}/reservation',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	refused: {
		subject: 'Votre demande de réservation ne peut pas être acceptée – {{marque}}',
		preheader: 'Nous ne sommes pas en mesure de donner suite à votre demande de rendez-vous.',
		badge: 'Demande refusée',
		badge_tone: 'danger',
		title: 'Votre demande de réservation ne peut pas être acceptée',
		greeting: 'Bonjour {{prenom}},',
		intro:
			'Nous avons bien reçu votre demande de rendez-vous, mais nous ne sommes malheureusement pas en mesure d’y donner suite : {{motif}}',
		info: 'Pour toute question, répondez à cet e-mail ou appelez l’atelier au {{telephone}}.',
		cta_label: 'Nous contacter',
		cta_url: '{{site}}/contact',
		secondary1_label: '{{email_site}}',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	gift_notification: {
		subject: 'Un cadeau vous attend — {{marque}}',
		preheader: '{{nom_complet}} vous offre un cours de mosaïque.',
		badge: 'Bon cadeau',
		badge_tone: 'success',
		title: 'On vous a offert un cours de mosaïque !',
		greeting: 'Bonjour {{destinataire_prenom}},',
		intro:
			'Bonne nouvelle : {{nom_complet}} vous offre un cours de mosaïque à l’atelier Couleurs En Mosaïque.',
		info: 'Pour profiter de votre cadeau, contactez l’atelier au {{telephone}} ou par e-mail à {{email_site}} afin de convenir d’une date et d’un créneau. Merci d’indiquer la référence {{reference}}.',
		cta_label: 'Découvrir l’atelier',
		cta_url: '{{site}}',
		secondary1_label: '{{email_site}}',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	confirmed: {
		subject: 'Votre réservation est confirmée — {{marque}}',
		preheader: 'Votre réservation ({{type_reservation}}) est confirmée.',
		badge: 'Réservation confirmée',
		badge_tone: 'success',
		title: 'Votre réservation est confirmée',
		greeting: 'Bonjour {{prenom}},',
		intro: 'Bonne nouvelle : votre réservation à l’atelier est confirmée. Voici le récapitulatif.',
		info: CONFIRMED_INFO,
		cta_label: 'Voir l’itinéraire',
		cta_url: '{{itineraire}}',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	cancelled: {
		subject: 'Votre rendez-vous a été annulé — {{marque}}',
		preheader: 'Le rendez-vous du {{date_min}} ({{creneau}}) a été annulé.',
		badge: 'Rendez-vous annulé',
		badge_tone: 'danger',
		title: 'Votre rendez-vous a été annulé',
		greeting: 'Bonjour {{prenom}},',
		intro: 'Votre rendez-vous à l’atelier a été annulé. Voici les détails du rendez-vous concerné.',
		info: 'Vous pouvez reprendre rendez-vous à tout moment depuis le site ou nous appeler au {{telephone}} pour convenir d’une nouvelle date.',
		cta_label: 'Reprendre rendez-vous',
		cta_url: '{{site}}/reservation',
		secondary1_label: 'Nous contacter',
		secondary1_url: '{{site}}/contact',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	updated: {
		subject: 'Votre rendez-vous a été modifié — {{marque}}',
		preheader: 'Votre rendez-vous est désormais prévu le {{date_min}} ({{creneau}}).',
		badge: 'Rendez-vous modifié',
		badge_tone: 'neutral',
		title: 'Votre rendez-vous a été modifié',
		greeting: 'Bonjour {{prenom}},',
		intro: 'Votre rendez-vous à l’atelier a été modifié. Voici les nouvelles informations.',
		info: CONFIRMED_INFO,
		cta_label: 'Voir l’itinéraire',
		cta_url: '{{itineraire}}',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	reminder: {
		subject: 'Rappel de votre rendez-vous du {{date_min}} — {{marque}}',
		preheader: 'Votre cours du {{date_min}} ({{creneau}}) a lieu demain.',
		badge: 'Rappel',
		badge_tone: 'neutral',
		title: 'Rappel : votre cours a lieu demain',
		greeting: 'Bonjour {{prenom}},',
		intro: 'Petit rappel : vous avez rendez-vous à l’atelier demain. Voici les informations pratiques.',
		info: 'Merci d’arriver quelques minutes avant le début du cours. En cas d’empêchement, prévenez-nous au {{telephone}} ou en répondant à cet e-mail.',
		cta_label: 'Voir l’itinéraire',
		cta_url: '{{itineraire}}',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	shop_order_confirmation: {
		subject: 'Merci pour votre commande {{reference_commande}} — {{marque}}',
		preheader: 'Votre commande {{reference_commande}} est confirmée. Merci pour votre achat !',
		badge: 'Commande confirmée',
		badge_tone: 'success',
		title: 'Merci pour votre commande !',
		greeting: 'Bonjour {{prenom}},',
		intro:
			'Nous vous remercions pour votre commande sur la boutique {{marque}}. Elle a bien été enregistrée et payée. Vous trouverez ci-dessous le récapitulatif de vos achats.',
		info:
			'Nous vous informerons à chaque étape de la préparation et de la livraison de votre commande. Pour toute question, répondez à cet e-mail ou appelez le {{telephone}}.',
		cta_label: 'Voir mon espace',
		cta_url: '{{site}}/espace-client',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	shop_order_preparing: {
		subject: 'Votre commande {{reference_commande}} est en préparation — {{marque}}',
		preheader: 'Votre commande {{reference_commande}} est en cours de préparation.',
		badge: 'En préparation',
		badge_tone: 'neutral',
		title: 'Votre commande est en préparation',
		greeting: 'Bonjour {{prenom}},',
		intro:
			'Votre commande {{reference_commande}} est en cours de préparation par nos soins. Voici le récapitulatif de votre commande.',
		info:
			'Nous vous informerons dès qu’elle sera expédiée. Pour toute question, répondez à cet e-mail ou appelez le {{telephone}}.',
		cta_label: 'Voir mon espace',
		cta_url: '{{site}}/espace-client',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	shop_order_shipped: {
		subject: 'Votre commande {{reference_commande}} a été expédiée — {{marque}}',
		preheader: 'Votre commande {{reference_commande}} a été expédiée.',
		badge: 'Expédiée',
		badge_tone: 'success',
		title: 'Votre commande a été expédiée',
		greeting: 'Bonjour {{prenom}},',
		intro:
			'Votre commande {{reference_commande}} a été expédiée. Vous trouverez ci-dessous le récapitulatif et les informations de suivi.',
		info:
			'Vous pouvez suivre votre colis grâce aux informations ci-dessous. Pour toute question, répondez à cet e-mail ou appelez le {{telephone}}.',
		cta_label: 'Voir mon espace',
		cta_url: '{{site}}/espace-client',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	shop_order_delivered: {
		subject: 'Votre commande {{reference_commande}} a été livrée — {{marque}}',
		preheader: 'Votre commande {{reference_commande}} est livrée.',
		badge: 'Livrée',
		badge_tone: 'success',
		title: 'Votre commande est livrée',
		greeting: 'Bonjour {{prenom}},',
		intro:
			'Votre commande {{reference_commande}} a bien été livrée. Nous espérons que vous prendrez plaisir à découvrir vos créations.',
		info:
			'Merci pour votre confiance. Pour toute question, répondez à cet e-mail ou appelez le {{telephone}}.',
		cta_label: 'Voir mon espace',
		cta_url: '{{site}}/espace-client',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	},
	shop_order_cancelled: {
		subject: 'Votre commande {{reference_commande}} a été annulée — {{marque}}',
		preheader: 'Votre commande {{reference_commande}} a été annulée.',
		badge: 'Commande annulée',
		badge_tone: 'danger',
		title: 'Votre commande a été annulée',
		greeting: 'Bonjour {{prenom}},',
		intro: 'Votre commande {{reference_commande}} a été annulée. Voici le récapitulatif de la commande concernée.',
		info:
			'Pour toute question concernant cette annulation, répondez à cet e-mail ou appelez le {{telephone}}.',
		cta_label: 'Nous contacter',
		cta_url: '{{site}}/contact',
		secondary1_label: 'Nous écrire',
		secondary1_url: 'mailto:{{email_site}}',
		secondary2_label: '{{telephone}}',
		secondary2_url: '{{telephone_lien}}',
		footer_note: ''
	}
};

export const DEFAULT_EMAIL_SETTINGS = {
	style: structuredClone(DEFAULT_EMAIL_STYLE),
	labels: { ...DEFAULT_EMAIL_LABELS },
	templates: structuredClone(DEFAULT_EMAIL_TEMPLATES)
};

function str(value, fallback) {
	return typeof value === 'string' ? value : fallback;
}

function cloneDefaults() {
	return structuredClone(DEFAULT_EMAIL_SETTINGS);
}

/** Fusionne une configuration partielle avec les valeurs par défaut (sans validation stricte). */
export function normalizeEmailSettings(input) {
	const out = cloneDefaults();
	if (!input || typeof input !== 'object') return out;
	const style = input.style && typeof input.style === 'object' ? input.style : {};
	if (style.colors && typeof style.colors === 'object') {
		for (const key of Object.keys(out.style.colors)) {
			if (typeof style.colors[key] === 'string' && style.colors[key].trim()) {
				out.style.colors[key] = style.colors[key].trim();
			}
		}
	}
	for (const key of Object.keys(out.style)) {
		if (key === 'colors') continue;
		const value = style[key];
		if (value === undefined || value === null) continue;
		if (typeof out.style[key] === 'number') {
			if (value === '') continue;
			const num = Number(value);
			if (Number.isFinite(num)) out.style[key] = num;
		} else if (typeof value === 'string' && value.trim()) {
			out.style[key] = value.trim();
		}
	}
	const labels = input.labels && typeof input.labels === 'object' ? input.labels : {};
	for (const key of Object.keys(out.labels)) {
		out.labels[key] = str(labels[key], out.labels[key]);
	}
	const templates = input.templates && typeof input.templates === 'object' ? input.templates : {};
	for (const key of Object.keys(out.templates)) {
		const src = templates[key] && typeof templates[key] === 'object' ? templates[key] : {};
		for (const field of EMAIL_TEMPLATE_FIELDS) {
			out.templates[key][field.key] = str(src[field.key], out.templates[key][field.key]);
		}
	}
	return out;
}

function cleanHex(value, fallback) {
	const v = String(value ?? '').trim();
	if (/^#[0-9a-f]{3,8}$/i.test(v)) return v.toLowerCase();
	if (/^(rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\)$/i.test(v)) return v;
	return fallback;
}

function cleanText(value, max = 500) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function cleanEmailUrl(value, fallback = '') {
	const s = cleanText(value, 1000);
	if (!s) return '';
	const probe = s.replace(/\{\{[a-z_]+\}\}/gi, 'https://example.com');
	if (!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(probe)) return fallback;
	return s;
}

function cleanEmailImageUrl(value) {
	const s = cleanText(value, 1000);
	if (!s) return '';
	const probe = s.replace(/\{\{[a-z_]+\}\}/gi, 'https://example.com');
	if (!/^(https?:\/\/|data:image\/|\/)/i.test(probe)) return '';
	return s;
}

/** Nettoie et valide une configuration d'e-mails avant enregistrement PocketBase. */
export function sanitizeEmailSettings(input) {
	const normalized = normalizeEmailSettings(input);
	const out = cloneDefaults();

	for (const key of Object.keys(out.style.colors)) {
		const raw = String(normalized.style.colors[key] ?? '').trim();
		if (/^palette:[a-z0-9_-]+$/i.test(raw)) {
			out.style.colors[key] = raw;
		} else {
			out.style.colors[key] = cleanHex(raw, DEFAULT_EMAIL_COLORS[key]);
		}
	}
	out.style.font_family =
		cleanText(normalized.style.font_family, 200).replace(/[<>;{}]/g, '') || DEFAULT_EMAIL_STYLE.font_family;
	out.style.logo_image = cleanEmailImageUrl(normalized.style.logo_image);
	for (const field of [
		...EMAIL_STYLE_NUMBER_FIELDS,
		...EMAIL_STYLE_HEADER_NUMBER_FIELDS,
		...EMAIL_STYLE_BORDER_FIELDS,
		...EMAIL_STYLE_RADIUS_FIELDS
	]) {
		const n = Number(normalized.style[field.key]);
		const fallback = DEFAULT_EMAIL_STYLE[field.key];
		const value = Number.isFinite(n) ? n : fallback;
		const clamped = Math.max(field.min, Math.min(field.max, value));
		const stepText = String(field.step ?? 1);
		const decimals = stepText.includes('.') ? stepText.split('.')[1].replace(/0+$/, '').length : 0;
		out.style[field.key] = decimals ? Number(clamped.toFixed(decimals)) : Math.round(clamped);
	}

	for (const field of EMAIL_LABEL_FIELDS) {
		out.labels[field.key] = cleanText(normalized.labels[field.key], 200) || DEFAULT_EMAIL_LABELS[field.key];
	}

	for (const [templateId] of EMAIL_TEMPLATE_OPTIONS) {
		const defaults = DEFAULT_EMAIL_TEMPLATES[templateId];
		const source = normalized.templates[templateId];
		out.templates[templateId] = {};
		for (const field of EMAIL_TEMPLATE_FIELDS) {
			const raw = source[field.key];
			if (field.kind === 'select') {
				const allowed = (field.options || []).map(([value]) => value);
				out.templates[templateId][field.key] = allowed.includes(raw) ? raw : defaults[field.key];
			} else if (field.key.endsWith('_url')) {
				out.templates[templateId][field.key] = cleanEmailUrl(raw, defaults[field.key]);
			} else if (field.kind === 'textarea') {
				out.templates[templateId][field.key] = cleanText(raw, 5000);
			} else {
				out.templates[templateId][field.key] = cleanText(raw, 500);
			}
		}
	}
	return out;
}

/** Résout une couleur d'e-mail : référence de palette du thème ou couleur directe. */
export function resolveEmailColor(value, theme, fallback = '') {
	const raw = String(value ?? '').trim();
	if (raw.startsWith('palette:')) {
		const id = raw.slice(8).trim().toLowerCase();
		const colors = Array.isArray(theme?.theme_colors) ? theme.theme_colors : [];
		const entry = colors.find((item) => String(item.id).toLowerCase() === id);
		return entry?.value || fallback || '';
	}
	return raw || fallback || '';
}

/** Copie de la configuration d'e-mails avec les couleurs de palette résolues. */
export function resolveEmailColors(input, theme) {
	const settings = normalizeEmailSettings(input);
	for (const key of Object.keys(settings.style.colors)) {
		settings.style.colors[key] = resolveEmailColor(
			settings.style.colors[key],
			theme,
			DEFAULT_EMAIL_COLORS[key]
		);
	}
	return settings;
}

/** Remplace les jetons {{nom}} etc. par leur valeur (chaîne brute). */
export function interpolateText(template, vars = {}) {
	return String(template ?? '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, rawKey) => {
		const key = String(rawKey).toLowerCase();
		const value = vars[key];
		return value === undefined || value === null ? '' : String(value);
	});
}
