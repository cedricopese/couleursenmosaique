import { PB_URL } from '$lib/config.js';

export function mediaUrl(recordOrPath, fallback = '') {
	if (!recordOrPath) return fallback;
	if (typeof recordOrPath === 'string') {
		if (recordOrPath.startsWith('http') || recordOrPath.startsWith('/')) return recordOrPath;
		return `${PB_URL}/api/files/${recordOrPath}`;
	}
	if (recordOrPath.url) return recordOrPath.url;
	if (recordOrPath.file && recordOrPath.collectionId && recordOrPath.id) {
		return `${PB_URL}/api/files/${recordOrPath.collectionId}/${recordOrPath.id}/${recordOrPath.file}`;
	}
	return fallback;
}

export function parseDate(value) {
	if (!value) return null;
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
	const date = new Date(String(value).replace(' ', 'T'));
	return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value, opts = {}) {
	const date = parseDate(value);
	if (!date) return '';
	return new Intl.DateTimeFormat('fr-FR', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		...opts
	}).format(date);
}

export function formatDateShort(value) {
	const date = parseDate(value);
	if (!date) return '';
	return new Intl.DateTimeFormat('fr-FR', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric'
	}).format(date);
}

export function isoDate(value) {
	const date = parseDate(value);
	if (!date) return '';
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, '0');
	const d = String(date.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function formatDateTime(value) {
	return formatDate(value, { hour: '2-digit', minute: '2-digit' });
}

export function formatPrice(cents, currency = 'EUR') {
	const amount = (Number(cents) || 0) / 100;
	return new Intl.NumberFormat('fr-FR', {
		style: 'currency',
		currency: String(currency || 'EUR').toUpperCase()
	}).format(amount);
}

export function slugify(value = '') {
	return value
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 90);
}

export function debounce(fn, delay = 250) {
	let timer;
	return (...args) => {
		clearTimeout(timer);
		timer = setTimeout(() => fn(...args), delay);
	};
}

export function cleanPhone(value = '') {
	return String(value).replace(/\s+/g, ' ').trim();
}

export function isEmail(value = '') {
	return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim());
}
