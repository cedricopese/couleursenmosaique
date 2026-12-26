export const DELIVERY_PROFILE_FIELDS = [
	{ key: 'first_name', label: 'Prénom', required: true, autocomplete: 'given-name' },
	{ key: 'last_name', label: 'Nom', required: true, autocomplete: 'family-name' },
	{ key: 'phone', label: 'Téléphone', required: true, autocomplete: 'tel', type: 'tel' },
	{ key: 'address_line1', label: 'Adresse', required: true, autocomplete: 'address-line1' },
	{ key: 'address_line2', label: 'Complément d’adresse (optionnel)', required: false, autocomplete: 'address-line2' },
	{ key: 'postal_code', label: 'Code postal', required: true, autocomplete: 'postal-code' },
	{ key: 'city', label: 'Ville', required: true, autocomplete: 'address-level2' },
	{ key: 'country', label: 'Pays', required: true, autocomplete: 'country-name', defaultValue: 'France' },
	{ key: 'delivery_notes', label: 'Instructions de livraison (optionnel)', required: false, multiline: true }
];

export const DELIVERY_REQUIRED_KEYS = DELIVERY_PROFILE_FIELDS.filter((field) => field.required).map(
	(field) => field.key
);

function clean(value, max = 240) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

export function normalizeDeliveryProfile(input = {}) {
	const out = {};
	for (const field of DELIVERY_PROFILE_FIELDS) {
		const max = field.key === 'delivery_notes' ? 1000 : field.key === 'address_line1' || field.key === 'address_line2' ? 300 : 160;
		out[field.key] = clean(input?.[field.key], max);
	}
	if (!out.country) out.country = 'France';
	return out;
}

export function missingDeliveryFields(profile = {}) {
	const normalized = normalizeDeliveryProfile(profile);
	return DELIVERY_REQUIRED_KEYS.filter((key) => !normalized[key]);
}

export function isDeliveryProfileComplete(profile = {}) {
	return missingDeliveryFields(profile).length === 0;
}

export function deliveryProfileFromRecord(record = {}) {
	return normalizeDeliveryProfile({
		first_name: record.first_name ?? record.delivery_first_name ?? '',
		last_name: record.last_name ?? record.delivery_last_name ?? '',
		phone: record.phone ?? record.delivery_phone ?? '',
		address_line1: record.address_line1 ?? record.delivery_address_line1 ?? '',
		address_line2: record.address_line2 ?? record.delivery_address_line2 ?? '',
		postal_code: record.postal_code ?? record.delivery_postal_code ?? '',
		city: record.city ?? record.delivery_city ?? '',
		country: record.country ?? record.delivery_country ?? 'France',
		delivery_notes: record.delivery_notes ?? record.delivery_notes ?? ''
	});
}

export function deliveryAddressLines(profile = {}) {
	const p = deliveryProfileFromRecord(profile);
	return [
		[p.first_name, p.last_name].filter(Boolean).join(' '),
		p.address_line1,
		p.address_line2,
		[p.postal_code, p.city].filter(Boolean).join(' '),
		p.country,
		p.phone ? `Tél. ${p.phone}` : ''
	].filter(Boolean);
}

export function deliverySummary(profile = {}) {
	return deliveryAddressLines(profile).join('\n');
}
