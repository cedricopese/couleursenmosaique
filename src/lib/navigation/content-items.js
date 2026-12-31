/**
 * Éléments du contenu animés à l'entrée et à la sortie de page.
 * Sélecteur et filtrage partagés pour garantir le même découpage dans les deux
 * sens (titres, textes, médias, listes, boutons, champs de formulaire et
 * questions FAQ animés comme des unités cohérentes).
 */
export const CONTENT_ITEM_SELECTOR = [
	'h1',
	'h2',
	'h3',
	'h4',
	'p',
	'figure.wp-block-image',
	'.wp-block-gallery',
	'ul.wp-block-list',
	'ol.wp-block-list',
	'.wp-block-buttons',
	'.cem-turnstile-row',
	'.cem-gift-toggle',
	'.cem-payment-anim',
	'.cem-slideshow',
	'.cem-ach-media',
	'.cem-ach-caption',
	'.cem-shop-card',
	'.cem-shop-pagination',
	'.cem-shop-summary',
	'.cem-shop-page-heading',
	'.cem-shop-empty',
	'.cem-cart-line',
	'.cem-cart-summary',
	'.cem-faq-item',
	'.wpcf7-form .cem-booking-cell',
	'.wpcf7-form .cem-booking-date',
	'.cem-error-visual'
].join(', ');

// Unités atomiques (médias de réalisations, diaporamas, boutique, panier) :
// chaque unité est animée d'un seul tenant, sans dépendre de ses enfants
// internes ; les légendes des réalisations restent des unités distinctes.
const DYNAMIC_ITEM_UNITS = [
	'.cem-slideshow',
	'.cem-ach-media',
	'.cem-shop-card',
	'.cem-shop-pagination',
	'.cem-shop-summary',
	'.cem-shop-page-heading',
	'.cem-shop-empty',
	'.cem-cart-line',
	'.cem-cart-summary'
].join(', ');

function findSiteFooter(main) {
	const site =
		main?.closest?.('.cem-site') ||
		(typeof document !== 'undefined' ? document.querySelector('.cem-site') : null);
	if (!site) return null;
	return Array.from(site.children).find((child) => child.tagName === 'FOOTER') || null;
}

export function collectContentItems(main) {
	if (!main) return [];
	const items = Array.from(main.querySelectorAll(CONTENT_ITEM_SELECTOR)).filter((el) => {
		if (el.closest('.cem-edit-controls, .cem-block-tools, .cem-editor-toolbar')) return false;
		if (el.matches('p') && el.closest('.wp-block-button')) return false;
		if (el.matches('p') && el.closest('.cem-faq-item')) return false;
		if (el.matches('p') && el.closest('.wpcf7-response-output')) return false;
		if (el.matches('figure.wp-block-image') && el.closest('.wp-block-gallery')) return false;
		if (!el.matches(DYNAMIC_ITEM_UNITS) && el.closest(DYNAMIC_ITEM_UNITS)) {
			// Les légendes (titres, dates) des réalisations sont animées séparément
			// même lorsqu'elles sont superposées au média (galerie ou image).
			if (!el.matches('.cem-ach-caption')) return false;
		}
		if (el.matches('.cem-ach-caption') && !el.children.length) return false;
		if (el.matches('.wp-block-gallery') && el.closest('figure.wp-block-image')) return false;
		if (el.matches('.cem-booking-cell, .cem-booking-date') && el.closest('.cem-faq-item')) {
			return false;
		}
		return true;
	});
	// Le footer est un enfant direct de .cem-site, en dehors de <main> : il est
	// ajouté comme une unité à animer avec le reste du contenu de la page.
	const footer = findSiteFooter(main);
	if (footer && !items.includes(footer)) items.push(footer);
	return items;
}
