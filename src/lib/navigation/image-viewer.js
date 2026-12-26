import { browser } from '$app/environment';

function normalizeSlides(items = []) {
	const out = [];
	for (const item of Array.isArray(items) ? items : []) {
		const src = String(typeof item === 'string' ? item : item?.src || item?.url || '').trim();
		if (!src) continue;
		out.push({
			src,
			title: String(item?.title || item?.alt || '').trim(),
			alt: String(item?.alt || item?.title || '').trim()
		});
	}
	return out;
}

/**
 * Ouvre la visionneuse d'images du site (Spotlight) sur une galerie.
 * L'image demandée est placée en premier pour s'afficher immédiatement.
 */
export async function openImageViewer(items = [], startIndex = 0) {
	if (!browser) return;
	const slides = normalizeSlides(items);
	if (!slides.length) return;
	const index = Math.max(0, Math.min(slides.length - 1, Math.floor(Number(startIndex) || 0)));
	const ordered = slides.slice(index).concat(slides.slice(0, index));
	try {
		// Module ES source : le bundle navigateur de spotlight.js expose window.Spotlight
		// mais aucun export, ce qui ne convient pas aux imports dynamiques Vite.
		const { default: Spotlight } = await import('spotlight.js/src/js/spotlight.js');
		Spotlight.show(ordered, { infinite: true, theme: 'dark', title: true, preload: true });
	} catch {
		window.open(ordered[0].src, '_blank', 'noopener');
	}
}
