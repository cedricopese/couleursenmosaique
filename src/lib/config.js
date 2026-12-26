import { env } from '$env/dynamic/public';
import { SLOT_LABELS, STATUS_LABELS, PAYMENT_STATUS_LABELS } from './appointment-labels.js';
import { DEFAULT_CATALOG, getActiveSlots, getActiveCourses } from './catalog.js';

export { SLOT_LABELS, STATUS_LABELS, PAYMENT_STATUS_LABELS };

export const SITE = {
	name: 'Couleurs En Mosaïque',
	email: 'contact@couleursenmosaique.fr',
	phone: '06 52 24 15 73',
	address: '103 rue Pasteur, 59110 La Madeleine',
	url: env.PUBLIC_SITE_URL || 'http://localhost:5200'
};

export const PB_URL = (env.PUBLIC_PB_URL || '/pb').replace(/\/$/, '');

export const SLOTS = getActiveSlots(DEFAULT_CATALOG).map((slot) => ({
	value: slot.id,
	label: slot.label
}));

export const COURSES = getActiveCourses(DEFAULT_CATALOG).map((course) => course.label);
