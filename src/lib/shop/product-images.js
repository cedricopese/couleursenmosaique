function parseImageList(value) {
	if (Array.isArray(value)) return value;
	if (typeof value === 'string' && value.trim()) {
		try {
			const parsed = JSON.parse(value);
			if (Array.isArray(parsed)) return parsed;
		} catch {
			return value.split(/[\r\n,]+/);
		}
	}
	return [];
}

export function cleanImageUrl(value) {
	const raw = String(value ?? '').trim().slice(0, 1200);
	if (!raw) return '';
	if (/^(https?:\/\/|\/)/i.test(raw)) return raw;
	return '';
}

/**
 * Nettoie une liste d'URLs d'images (doublons et entrées invalides retirés).
 */
export function cleanImageUrlList(value, { exclude = '', max = 20 } = {}) {
	const excluded = cleanImageUrl(exclude);
	const seen = new Set();
	const out = [];
	for (const entry of parseImageList(value)) {
		const raw =
			typeof entry === 'string'
				? entry
				: entry && typeof entry === 'object'
					? entry.url || entry.src || ''
					: '';
		const url = cleanImageUrl(raw);
		if (!url || url === excluded || seen.has(url)) continue;
		seen.add(url);
		out.push(url);
		if (out.length >= max) break;
	}
	return out;
}

/**
 * Galerie complète d'un produit : image principale puis images supplémentaires.
 */
export function productImageUrls(product = {}) {
	const seen = new Set();
	const out = [];
	const candidates = [product.image_url, ...parseImageList(product.images)];
	for (const candidate of candidates) {
		const raw =
			typeof candidate === 'string'
				? candidate
				: candidate && typeof candidate === 'object'
					? candidate.url || candidate.src || ''
					: '';
		const url = cleanImageUrl(raw);
		if (!url || seen.has(url)) continue;
		seen.add(url);
		out.push(url);
	}
	return out;
}

export function productViewerSlides(product = {}, title = '') {
	const baseTitle = String(title || product.title || '').trim();
	return productImageUrls(product).map((src, index) => ({
		src,
		title: baseTitle,
		alt: index === 0 ? baseTitle : `${baseTitle} - vue ${index + 1}`
	}));
}
