import { env } from '$env/dynamic/public';

export const SITE = {
	name: 'Couleurs En Mosaïque',
	email: 'contact@couleursenmosaique.fr',
	phone: '06 52 24 15 73',
	address: '103 rue Pasteur, 59110 La Madeleine',
	url: env.PUBLIC_SITE_URL || 'http://localhost:5200'
};

export const PB_URL = (env.PUBLIC_PB_URL || '/pb').replace(/\/$/, '');

export const SLOTS = [
	{ value: 'matin', label: 'Matin en semaine (9h30 – 12h)' },
	{ value: 'samedi_matin', label: 'Samedi matin (9h30 – 12h)' },
	{ value: 'samedi_apresmidi', label: 'Samedi après-midi (14h – 17h)' }
];

export const COURSES = [
	'Cours adulte',
	'Cours enfant (à partir de 7 ans)',
	'Cours duo / famille',
	'Groupe (sur demande)'
];

export const STATUS_LABELS = {
	pending: 'En attente',
	confirmed: 'Confirmé',
	cancelled: 'Annulé',
	completed: 'Terminé'
};

export const SLOT_LABELS = Object.fromEntries(SLOTS.map((slot) => [slot.value, slot.label]));
