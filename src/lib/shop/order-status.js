export const ORDER_PAYMENT_LABELS = {
	pending: 'En attente de paiement',
	paid: 'Payée',
	cancelled: 'Annulée',
	refunded: 'Remboursée'
};

export const ORDER_FULFILLMENT_LABELS = {
	pending: 'À préparer',
	preparing: 'En préparation',
	shipped: 'Expédiée',
	delivered: 'Livrée',
	cancelled: 'Annulée'
};

export const ORDER_FULFILLMENT_OPTIONS = [
	['pending', 'À préparer'],
	['preparing', 'En préparation'],
	['shipped', 'Expédiée'],
	['delivered', 'Livrée'],
	['cancelled', 'Annulée']
];

export function orderPaymentLabel(status) {
	return ORDER_PAYMENT_LABELS[status] || status || '—';
}

export function orderFulfillmentLabel(status) {
	return ORDER_FULFILLMENT_LABELS[status || 'pending'] || status || 'À préparer';
}

export function orderTrackingSteps(order = {}) {
	const paymentStatus = String(order.status || 'pending');
	const fulfillment = String(order.fulfillment_status || 'pending');
	const paid = paymentStatus === 'paid' || paymentStatus === 'refunded';
	const cancelled = paymentStatus === 'cancelled' || fulfillment === 'cancelled';
	if (cancelled) {
		return [
			{ id: 'received', label: 'Commande enregistrée', state: 'done' },
			{ id: 'paid', label: 'Paiement', state: paymentStatus === 'paid' ? 'done' : 'skipped' },
			{ id: 'cancelled', label: 'Commande annulée', state: 'current' }
		];
	}
	const preparingDone = ['preparing', 'shipped', 'delivered'].includes(fulfillment);
	const shippedDone = ['shipped', 'delivered'].includes(fulfillment);
	const deliveredDone = fulfillment === 'delivered';
	return [
		{ id: 'received', label: 'Commande enregistrée', state: 'done' },
		{
			id: 'paid',
			label: paymentStatus === 'pending' ? 'En attente de paiement' : 'Paiement confirmé',
			state: paid ? 'done' : 'current'
		},
		{
			id: 'preparing',
			label: 'En préparation',
			state: preparingDone ? 'done' : paid ? 'current' : 'todo'
		},
		{
			id: 'shipped',
			label: 'Expédiée',
			state: shippedDone ? 'done' : preparingDone ? 'current' : 'todo'
		},
		{
			id: 'delivered',
			label: 'Livrée',
			state: deliveredDone ? 'done' : shippedDone ? 'current' : 'todo'
		}
	];
}
