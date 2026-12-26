export const SLOT_LABELS = {
	matin: 'Matin en semaine (9h30 – 12h)',
	samedi_matin: 'Samedi matin (9h30 – 12h)',
	samedi_apresmidi: 'Samedi après-midi (14h – 17h)'
};

export const STATUS_LABELS = {
	pending: 'En attente',
	awaiting_payment: 'En attente de paiement',
	confirmed: 'Confirmé',
	cancelled: 'Annulé',
	completed: 'Terminé',
	reschedule: 'Autre date à choisir'
};

export const PAYMENT_STATUS_LABELS = {
	unpaid: 'Paiement en attente',
	paid: 'Payé',
	refunded: 'Remboursé',
	not_required: 'Sans paiement en ligne'
};

export function slotLabel(value) {
	return SLOT_LABELS[value] || value || '';
}
