import { toast } from '$lib/ui/toast.svelte.js';
import { normalizeAchievements } from '$lib/achievements.js';
import { fontByName, normalizeFontId } from '$lib/edit/fonts.js';

export const editor = $state({
	active: false,
	loading: false,
	saving: false,
	dirty: false,
	lastSavedAt: 0,
	slug: '',
	page: null,
	site: null,
	mediaOpen: false,
	settingsOpen: false,
	media: [],
	mediaLoading: false,
	status: '',
	themeBaseline: null,
	siteBaseline: null
});

let mediaCallback = null;

// --- Enregistrement en direct (sans brouillon) ------------------------------
// Chaque modification est envoyée à PocketBase après un très court délai (100 ms)
// puis rediffusée en temps réel à tous les visiteurs. Seules les sections
// réellement modifiées (page et/ou clés du site) sont transmises.
const LIVE_SITE_KEYS = ['identity', 'theme', 'navigation', 'reservation', 'seo', 'emails', 'achievements'];
const LIVE_SAVE_DELAY = 100;
let liveTimer = null;
let liveInFlight = null;
let liveQueued = false;
let liveRetryTimer = null;
let liveFailureNotified = false;
let savedPageJson = null;
let savedSiteJson = {};
let savedSlug = '';

function isClient() {
	return typeof window !== 'undefined';
}

function cancelLiveTimers() {
	if (liveTimer) {
		clearTimeout(liveTimer);
		liveTimer = null;
	}
	if (liveRetryTimer) {
		clearTimeout(liveRetryTimer);
		liveRetryTimer = null;
	}
}

function resetLiveBaseline() {
	savedSlug = editor.slug || '';
	savedPageJson = editor.page ? JSON.stringify(editor.page.doc) : null;
	savedSiteJson = {};
	if (editor.site) {
		for (const key of LIVE_SITE_KEYS) {
			savedSiteJson[key] = JSON.stringify(editor.site[key] ?? null);
		}
	}
}

function collectLivePayload() {
	if (!editor.page || !editor.slug) return null;
	const pageJson = JSON.stringify(editor.page.doc);
	const payload = {};
	const hasPage = savedSlug !== editor.slug || pageJson !== savedPageJson;
	if (hasPage) {
		payload.slug = editor.slug;
		payload.doc = JSON.parse(pageJson);
		payload.title = editor.page.doc?.title || editor.page.title || editor.slug;
	}
	const sitePatch = {};
	const siteSnapshots = {};
	for (const key of LIVE_SITE_KEYS) {
		const json = JSON.stringify(editor.site?.[key] ?? null);
		if (json !== savedSiteJson[key]) {
			sitePatch[key] = JSON.parse(json);
			siteSnapshots[key] = json;
		}
	}
	if (Object.keys(sitePatch).length) payload.site = sitePatch;
	if (!hasPage && !Object.keys(sitePatch).length) return null;
	return { payload, pageJson, siteSnapshots, hasPage };
}

function scheduleLiveSave(delay = LIVE_SAVE_DELAY) {
	if (!isClient() || !editor.active || !editor.page) return;
	if (liveInFlight) {
		liveQueued = true;
		return;
	}
	if (liveTimer) return;
	liveTimer = setTimeout(() => {
		liveTimer = null;
		void flushLive();
	}, delay);
}

const COLOR_VARS = {
	text_color: '--cem-text',
	background_color: '--cem-bg',
	heading_color: '--cem-heading-color',
	paragraph_color: '--cem-paragraph-color',
	link_color: '--cem-link-color',
	link_hover_color: '--cem-link-hover-color',
	link_underline: '--cem-link-underline',
	header_bg: '--cem-header-bg',
	header_text_color: '--cem-header-text-color',
	menu_color: '--cem-menu-color',
	menu_hover_color: '--cem-menu-hover-color',
	menu_hover_bg: '--cem-menu-hover-bg',
	menu_item_bg: '--cem-menu-item-bg',
	menu_disabled_color: '--cem-menu-disabled-color',
	footer_bg: '--cem-footer-bg',
	footer_color: '--cem-footer-color',
	button_bg: '--cem-button-bg',
	button_color: '--cem-button-color',
	button_hover_bg: '--cem-button-hover-bg',
	button_hover_color: '--cem-button-hover-color',
	button_border_color: '--cem-button-border-color',
	button_hover_border_color: '--cem-button-hover-border-color',
	logo_hover_color: '--cem-logo-hover',
	input_bg: '--cem-input-bg',
	input_border_color: '--cem-input-border-color',
	input_text_color: '--cem-input-text-color',
	form_bg: '--cem-form-bg',
	form_bg_mobile: '--cem-form-bg-mobile',
	form_border_color: '--cem-form-border-color',
	form_border_color_mobile: '--cem-form-border-color-mobile',
	form_label_color: '--cem-form-label-color',
	form_label_color_mobile: '--cem-form-label-color-mobile',
	form_placeholder_color: '--cem-form-placeholder-color',
	form_placeholder_color_mobile: '--cem-form-placeholder-color-mobile',
	form_help_color: '--cem-form-help-color',
	form_help_color_mobile: '--cem-form-help-color-mobile',
	form_focus_color: '--cem-form-focus-default-color',
	input_bg_mobile: '--cem-input-bg-mobile',
	input_border_color_mobile: '--cem-input-border-color-mobile',
	input_text_color_mobile: '--cem-input-text-color-mobile',
	scrollbar_color: '--cem-scrollbar-color',
	shop_title_color: '--cem-shop-title-color',
	shop_price_color: '--cem-shop-price-color',
	shop_desc_color: '--cem-shop-desc-color',
	shop_pagination_color: '--cem-shop-pagination-color',
	shop_pagination_bg: '--cem-shop-pagination-bg',
	shop_pagination_active_color: '--cem-shop-pagination-active-color',
	shop_pagination_active_bg: '--cem-shop-pagination-active-bg',
	shop_pagination_border_color: '--cem-shop-pagination-border-color',
	product_title_color: '--cem-product-title-color',
	product_price_color: '--cem-product-price-color',
	product_description_color: '--cem-product-description-color',
	cart_title_color: '--cem-cart-title-color',
	cart_price_color: '--cem-cart-price-color',
	cart_separator_color: '--cem-cart-separator-color',
	cart_line_bg: '--cem-cart-line-bg',
	cart_list_bg: '--cem-cart-list-bg',
	cart_total_bg: '--cem-cart-total-bg',
	cart_notice_border_color: '--cem-cart-notice-border-color',
	cart_notice_bg: '--cem-cart-notice-bg',
	cart_menu_color: '--cem-cart-menu-color',
	cart_menu_hover_color: '--cem-cart-menu-hover-color',
	cart_menu_bg: '--cem-cart-menu-bg',
	cart_menu_hover_bg: '--cem-cart-menu-hover-bg',
	cart_menu_badge_bg: '--cem-cart-menu-badge-bg',
	cart_menu_badge_color: '--cem-cart-menu-badge-color'
};

const AUTO_PX_VARS = {
	main_gap: '--cem-main-gap',
	content_gap: '--cem-content-gap',
	logo_font_size: '--cem-logo-font-size',
	brand_info_gap: '--cem-brand-info-gap',
	menu_width: '--cem-menu-width',
	menu_gap: '--cem-menu-gap',
	menu_font_size: '--cem-menu-font-size',
	menu_item_radius: '--cem-menu-item-radius',
	body_font_size: '--cem-body-font-size',
	paragraph_font_size: '--cem-paragraph-font-size',
	h1_font_size: '--cem-h1-font-size',
	h2_font_size: '--cem-h2-font-size',
	h3_font_size: '--cem-h3-font-size',
	h4_font_size: '--cem-h4-font-size',
	h5_font_size: '--cem-h5-font-size',
	h6_font_size: '--cem-h6-font-size',
	footer_font_size: '--cem-footer-font-size',
	image_height: '--cem-image-height',
	image_height_1col: '--cem-image-height-1col',
	image_height_2col: '--cem-image-height-2col',
	image_height_3col: '--cem-image-height-3col',
	image_radius: '--cem-image-radius',
	button_radius: '--cem-button-radius',
	scrollbar_width: '--cem-scrollbar-width',
	scrollbar_hover_width: '--cem-scrollbar-hover-width',
	mobile_bar_height: '--cem-mobile-bar-height'
};

// Paramètres numériques du formulaire de contact (0 est une valeur explicite).
const FORM_NUMBER_VAR_BASES = {
	form_field_gap: '--cem-form-field-gap',
	form_border_radius: '--cem-form-border-radius',
	form_field_border_width: '--cem-form-field-border-width',
	form_field_radius: '--cem-form-field-radius',
	form_text_size: '--cem-form-text-size',
	form_text_weight: '--cem-form-text-weight',
	form_text_line_height: '--cem-form-text-line-height',
	form_text_letter_spacing: '--cem-form-text-letter-spacing',
	form_placeholder_size: '--cem-form-placeholder-size',
	form_placeholder_weight: '--cem-form-placeholder-weight',
	form_label_size: '--cem-form-label-size',
	form_label_weight: '--cem-form-label-weight',
	form_label_letter_spacing: '--cem-form-label-letter-spacing'
};
const FORM_NUMBER_UNITLESS = new Set([
	'form_text_weight',
	'form_text_line_height',
	'form_placeholder_weight',
	'form_label_weight'
]);
const FORM_NUMBER_AUTO_ZERO = new Set([
	'form_text_size',
	'form_text_weight',
	'form_text_line_height',
	'form_text_letter_spacing',
	'form_placeholder_size',
	'form_placeholder_weight',
	'form_label_letter_spacing'
]);

// Paramètres de boîte [haut, droite, bas, gauche] -> variables CSS par côté.
export const BOX_VAR_BASES = {
	site_padding: '--cem-site-padding',
	site_padding_mobile: '--cem-site-padding-mobile',
	header_padding: '--cem-header-padding',
	brand_info_margin: '--cem-brand-info-margin',
	brand_info_padding: '--cem-brand-info-padding',
	menu_item_padding: '--cem-menu-item-padding',
	button_padding: '--cem-button-padding',
	button_border_width: '--cem-button-border-width',
	paragraph_margin: '--cem-paragraph-margin',
	paragraph_padding: '--cem-paragraph-padding',
	heading_margin: '--cem-heading-margin',
	heading_padding: '--cem-heading-padding',
	faq_item_margin: '--cem-faq-item-margin',
	faq_item_padding: '--cem-faq-item-padding',
	form_padding: '--cem-form-padding',
	form_margin: '--cem-form-margin',
	form_border_width: '--cem-form-border-width',
	form_field_padding: '--cem-form-field-padding',
	form_field_margin: '--cem-form-field-margin',
	form_label_margin: '--cem-form-label-margin',
	form_label_padding: '--cem-form-label-padding',
	cart_menu_margin: '--cem-cart-menu-margin',
	cart_menu_padding: '--cem-cart-menu-padding',
	cart_list_padding: '--cem-cart-list-padding',
	cart_notice_padding: '--cem-cart-notice-padding',
	cart_total_margin: '--cem-cart-total-margin',
	cart_total_padding: '--cem-cart-total-padding',
	shop_page_margin: '--cem-shop-page-margin',
	shop_page_padding: '--cem-shop-page-padding',
	shop_image_margin: '--cem-shop-image-margin',
	shop_image_padding: '--cem-shop-image-padding',
	shop_card_footer_margin: '--cem-shop-card-footer-margin',
	shop_card_footer_padding: '--cem-shop-card-footer-padding',
	shop_pagination_padding: '--cem-shop-pagination-padding',
	shop_pagination_margin: '--cem-shop-pagination-margin',
	product_content_margin: '--cem-product-content-margin',
	product_content_padding: '--cem-product-content-padding',
	product_image_margin: '--cem-product-image-margin',
	product_image_padding: '--cem-product-image-padding',
	cart_image_margin: '--cem-cart-image-margin',
	cart_image_padding: '--cem-cart-image-padding',
	product_title_margin: '--cem-product-title-margin',
	product_title_padding: '--cem-product-title-padding',
	product_price_margin: '--cem-product-price-margin',
	product_price_padding: '--cem-product-price-padding',
	product_description_margin: '--cem-product-description-margin',
	product_description_padding: '--cem-product-description-padding'
};
const BOX_SIDES = ['top', 'right', 'bottom', 'left'];

// Paramètres numériques surchargeables pour mobile : la clé theme[key + '_mobile']
// génère la variable CSS `<base>-mobile` (0 ou absente = valeur desktop / auto).
export const MOBILE_NUMBER_VAR_BASES = {
	logo_font_size: '--cem-logo-font-size',
	menu_width: '--cem-menu-width',
	menu_gap: '--cem-menu-gap',
	menu_font_size: '--cem-menu-font-size',
	menu_item_radius: '--cem-menu-item-radius',
	body_font_size: '--cem-body-font-size',
	h1_font_size: '--cem-h1-font-size',
	h2_font_size: '--cem-h2-font-size',
	h3_font_size: '--cem-h3-font-size',
	paragraph_font_size: '--cem-paragraph-font-size',
	footer_font_size: '--cem-footer-font-size',
	button_radius: '--cem-button-radius',
	image_height: '--cem-image-height',
	image_height_1col: '--cem-image-height-1col',
	image_height_2col: '--cem-image-height-2col',
	image_height_3col: '--cem-image-height-3col',
	image_radius: '--cem-image-radius',
	main_gap: '--cem-main-gap',
	content_gap: '--cem-content-gap',
	header_gap: '--cem-header-gap',
	brand_info_gap: '--cem-brand-info-gap',
	gallery_gap: '--cem-gallery-gap',
	objects_opacity: '--cem-objects-opacity',
	objects_scale: '--cem-objects-scale',
	logo_weight: '--cem-logo-weight',
	menu_font_weight: '--cem-menu-font-weight',
	menu_letter_spacing: '--cem-menu-letter-spacing',
	menu_columns: '--cem-menu-columns',
	body_line_height: '--cem-body-line-height',
	body_font_weight: '--cem-body-font-weight',
	heading_weight: '--cem-heading-weight',
	heading_letter_spacing: '--cem-heading-letter-spacing',
	paragraph_line_height: '--cem-paragraph-line-height',
	paragraph_weight: '--cem-paragraph-weight',
	list_columns: '--cem-list-columns',
	gallery_columns: '--cem-gallery-columns',
	button_transition: '--cem-button-transition',
	parallax_speed_1: '--cem-parallax-speed-1',
	parallax_speed_2: '--cem-parallax-speed-2',
	parallax_speed_3: '--cem-parallax-speed-3',
	parallax_speed_4: '--cem-parallax-speed-4',
	rolly_ease: '--cem-rolly-ease',
	rolly_mouse_multiplier: '--cem-rolly-mouse-multiplier',
	rolly_touch_multiplier: '--cem-rolly-touch-multiplier',
	form_field_gap: '--cem-form-field-gap',
	form_border_radius: '--cem-form-border-radius',
	form_field_border_width: '--cem-form-field-border-width',
	form_field_radius: '--cem-form-field-radius',
	form_text_size: '--cem-form-text-size',
	form_text_weight: '--cem-form-text-weight',
	form_text_line_height: '--cem-form-text-line-height',
	form_text_letter_spacing: '--cem-form-text-letter-spacing',
	form_placeholder_size: '--cem-form-placeholder-size',
	form_placeholder_weight: '--cem-form-placeholder-weight',
	form_label_size: '--cem-form-label-size',
	form_label_weight: '--cem-form-label-weight',
	form_label_letter_spacing: '--cem-form-label-letter-spacing',
	h4_font_size: '--cem-h4-font-size',
	h5_font_size: '--cem-h5-font-size',
	h6_font_size: '--cem-h6-font-size',
	h1_weight: '--cem-h1-weight',
	h2_weight: '--cem-h2-weight',
	h3_weight: '--cem-h3-weight',
	h4_weight: '--cem-h4-weight',
	h5_weight: '--cem-h5-weight',
	h6_weight: '--cem-h6-weight',
	h1_letter_spacing: '--cem-h1-letter-spacing',
	h2_letter_spacing: '--cem-h2-letter-spacing',
	h3_letter_spacing: '--cem-h3-letter-spacing',
	h4_letter_spacing: '--cem-h4-letter-spacing',
	h5_letter_spacing: '--cem-h5-letter-spacing',
	h6_letter_spacing: '--cem-h6-letter-spacing',
	h1_line_height: '--cem-h1-line-height',
	h2_line_height: '--cem-h2-line-height',
	h3_line_height: '--cem-h3-line-height',
	h4_line_height: '--cem-h4-line-height',
	h5_line_height: '--cem-h5-line-height',
	h6_line_height: '--cem-h6-line-height'
};
const MOBILE_NUMBER_UNITLESS = new Set([
	'h1_weight',
	'h2_weight',
	'h3_weight',
	'h4_weight',
	'h5_weight',
	'h6_weight',
	'h1_line_height',
	'h2_line_height',
	'h3_line_height',
	'h4_line_height',
	'h5_line_height',
	'h6_line_height',
	'objects_opacity',
	'objects_scale',
	'logo_weight',
	'menu_font_weight',
	'body_line_height',
	'body_font_weight',
	'heading_weight',
	'paragraph_line_height',
	'paragraph_weight',
	'menu_columns',
	'list_columns',
	'gallery_columns',
	'parallax_speed_1',
	'parallax_speed_2',
	'parallax_speed_3',
	'parallax_speed_4',
	'rolly_ease',
	'rolly_mouse_multiplier',
	'rolly_touch_multiplier',
	'form_text_weight',
	'form_text_line_height',
	'form_placeholder_weight',
	'form_label_weight'
]);

// Paramètres typographiques et de mise en page de la boutique, des fiches
// produit et du panier (bureau + surcharges mobile via *_mobile).
const SHOP_NUMBER_VAR_BASES = {
	shop_title_size: '--cem-shop-title-size',
	shop_title_weight: '--cem-shop-title-weight',
	shop_title_line_height: '--cem-shop-title-line-height',
	shop_title_letter_spacing: '--cem-shop-title-letter-spacing',
	shop_price_size: '--cem-shop-price-size',
	shop_price_weight: '--cem-shop-price-weight',
	shop_price_line_height: '--cem-shop-price-line-height',
	shop_price_letter_spacing: '--cem-shop-price-letter-spacing',
	shop_desc_size: '--cem-shop-desc-size',
	shop_desc_weight: '--cem-shop-desc-weight',
	shop_desc_line_height: '--cem-shop-desc-line-height',
	shop_desc_letter_spacing: '--cem-shop-desc-letter-spacing',
	shop_image_radius: '--cem-shop-image-radius',
	shop_grid_gap: '--cem-shop-grid-gap',
	shop_grid_columns: '--cem-shop-grid-columns',
	shop_pagination_size: '--cem-shop-pagination-size',
	shop_pagination_weight: '--cem-shop-pagination-weight',
	shop_pagination_gap: '--cem-shop-pagination-gap',
	shop_pagination_radius: '--cem-shop-pagination-radius',
	shop_pagination_border_width: '--cem-shop-pagination-border-width',
	product_title_size: '--cem-product-title-size',
	product_title_weight: '--cem-product-title-weight',
	product_title_line_height: '--cem-product-title-line-height',
	product_title_letter_spacing: '--cem-product-title-letter-spacing',
	product_price_size: '--cem-product-price-size',
	product_price_weight: '--cem-product-price-weight',
	product_price_line_height: '--cem-product-price-line-height',
	product_price_letter_spacing: '--cem-product-price-letter-spacing',
	product_description_size: '--cem-product-description-size',
	product_description_weight: '--cem-product-description-weight',
	product_description_line_height: '--cem-product-description-line-height',
	product_description_letter_spacing: '--cem-product-description-letter-spacing',
	product_image_radius: '--cem-product-image-radius',
	product_image_size: '--cem-product-image-size',
	product_columns_gap: '--cem-product-columns-gap',
	cart_title_size: '--cem-cart-title-size',
	cart_title_weight: '--cem-cart-title-weight',
	cart_title_line_height: '--cem-cart-title-line-height',
	cart_title_letter_spacing: '--cem-cart-title-letter-spacing',
	cart_price_size: '--cem-cart-price-size',
	cart_price_weight: '--cem-cart-price-weight',
	cart_price_line_height: '--cem-cart-price-line-height',
	cart_price_letter_spacing: '--cem-cart-price-letter-spacing',
	cart_image_radius: '--cem-cart-image-radius',
	cart_image_width: '--cem-cart-image-width',
	cart_image_height: '--cem-cart-image-height',
	cart_separator_width: '--cem-cart-separator-width',
	cart_list_blur: '--cem-cart-list-blur',
	cart_list_radius: '--cem-cart-list-radius',
	cart_line_total_size: '--cem-cart-line-total-size',
	cart_line_total_weight: '--cem-cart-line-total-weight',
	cart_remove_size: '--cem-cart-remove-size',
	cart_qty_btn_size: '--cem-cart-qty-btn-size',
	cart_qty_btn_radius: '--cem-cart-qty-btn-radius',
	cart_notice_border_width: '--cem-cart-notice-border-width',
	cart_notice_font_size: '--cem-cart-notice-font-size',
	cart_total_size: '--cem-cart-total-size',
	cart_total_weight: '--cem-cart-total-weight',
	cart_total_radius: '--cem-cart-total-radius',
	cart_menu_font_size: '--cem-cart-menu-font-size',
	cart_menu_font_weight: '--cem-cart-menu-font-weight',
	cart_menu_line_height: '--cem-cart-menu-line-height',
	cart_menu_letter_spacing: '--cem-cart-menu-letter-spacing',
	cart_menu_radius: '--cem-cart-menu-radius',
	cart_menu_icon_size: '--cem-cart-menu-icon-size',
	cart_menu_badge_size: '--cem-cart-menu-badge-size',
	cart_menu_gap: '--cem-cart-menu-gap'
};
const SHOP_NUMBER_UNITLESS = new Set([
	'shop_title_weight',
	'shop_title_line_height',
	'shop_price_weight',
	'shop_price_line_height',
	'shop_desc_weight',
	'shop_desc_line_height',
	'shop_grid_columns',
	'shop_pagination_weight',
	'product_title_weight',
	'product_title_line_height',
	'product_price_weight',
	'product_price_line_height',
	'product_description_weight',
	'product_description_line_height',
	'cart_title_weight',
	'cart_title_line_height',
	'cart_price_weight',
	'cart_price_line_height',
	'cart_line_total_weight',
	'cart_total_weight',
	'cart_menu_font_weight',
	'cart_menu_line_height'
]);
const SHOP_NUMBER_EXPLICIT_ZERO = new Set([
	'shop_image_radius',
	'shop_pagination_gap',
	'shop_pagination_radius',
	'shop_pagination_border_width',
	'product_image_radius',
	'product_columns_gap',
	'cart_image_radius',
	'cart_separator_width',
	'cart_qty_btn_radius',
	'cart_notice_border_width',
	'cart_menu_radius'
]);
for (const key of SHOP_NUMBER_UNITLESS) MOBILE_NUMBER_UNITLESS.add(key);
Object.assign(MOBILE_NUMBER_VAR_BASES, SHOP_NUMBER_VAR_BASES);
const MOBILE_NUMBER_MS = new Set(['button_transition']);

export const MOBILE_MEDIA_QUERY = '(max-width: 1023px), (max-height: 767px)';

export function isMobileViewportNow() {
	return (
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia(MOBILE_MEDIA_QUERY).matches
	);
}

/** Valeur d'un paramètre numérique : surcharge mobile si définie, sinon desktop. */
export function themeResponsiveNumber(theme, key, fallback) {
	const mobile = Number(theme?.[`${key}_mobile`]);
	if (isMobileViewportNow() && Number.isFinite(mobile) && mobile > 0) return mobile;
	const desktop = Number(theme?.[key]);
	return Number.isFinite(desktop) && desktop > 0 ? desktop : fallback;
}
export const MOBILE_OBJECT_POSITION_KEYS = [
	'object_1_x',
	'object_1_y',
	'object_2_x',
	'object_2_y',
	'object_3_x',
	'object_3_y',
	'object_4_x',
	'object_4_y'
];
// Paramètres de boîte surchargeables pour mobile : theme[key + '_mobile'] génère
// les variables `<base>-mobile-<côté>` (0 partout = valeur desktop / auto).
export const MOBILE_BOX_VAR_BASES = {
	header_padding: '--cem-header-padding',
	brand_info_margin: '--cem-brand-info-margin',
	brand_info_padding: '--cem-brand-info-padding',
	menu_item_padding: '--cem-menu-item-padding',
	button_padding: '--cem-button-padding',
	button_border_width: '--cem-button-border-width',
	paragraph_margin: '--cem-paragraph-margin',
	paragraph_padding: '--cem-paragraph-padding',
	heading_margin: '--cem-heading-margin',
	heading_padding: '--cem-heading-padding',
	faq_item_margin: '--cem-faq-item-margin',
	faq_item_padding: '--cem-faq-item-padding',
	form_padding: '--cem-form-padding',
	form_margin: '--cem-form-margin',
	form_border_width: '--cem-form-border-width',
	form_field_padding: '--cem-form-field-padding',
	form_field_margin: '--cem-form-field-margin',
	form_label_margin: '--cem-form-label-margin',
	form_label_padding: '--cem-form-label-padding',
	cart_menu_margin: '--cem-cart-menu-margin',
	cart_menu_padding: '--cem-cart-menu-padding',
	cart_list_padding: '--cem-cart-list-padding',
	cart_notice_padding: '--cem-cart-notice-padding',
	cart_total_margin: '--cem-cart-total-margin',
	cart_total_padding: '--cem-cart-total-padding',
	shop_page_margin: '--cem-shop-page-margin',
	shop_page_padding: '--cem-shop-page-padding',
	shop_image_margin: '--cem-shop-image-margin',
	shop_image_padding: '--cem-shop-image-padding',
	shop_card_footer_margin: '--cem-shop-card-footer-margin',
	shop_card_footer_padding: '--cem-shop-card-footer-padding',
	shop_pagination_padding: '--cem-shop-pagination-padding',
	shop_pagination_margin: '--cem-shop-pagination-margin',
	product_content_margin: '--cem-product-content-margin',
	product_content_padding: '--cem-product-content-padding',
	product_image_margin: '--cem-product-image-margin',
	product_image_padding: '--cem-product-image-padding',
	cart_image_margin: '--cem-cart-image-margin',
	cart_image_padding: '--cem-cart-image-padding',
	product_title_margin: '--cem-product-title-margin',
	product_title_padding: '--cem-product-title-padding',
	product_price_margin: '--cem-product-price-margin',
	product_price_padding: '--cem-product-price-padding',
	product_description_margin: '--cem-product-description-margin',
	product_description_padding: '--cem-product-description-padding'
};
// Marges / paddings distincts pour chaque niveau de titre H1 à H6 (bureau + mobile).
for (let level = 1; level <= 6; level += 1) {
	BOX_VAR_BASES[`h${level}_margin`] = `--cem-h${level}-margin`;
	BOX_VAR_BASES[`h${level}_padding`] = `--cem-h${level}-padding`;
	MOBILE_BOX_VAR_BASES[`h${level}_margin`] = `--cem-h${level}-margin`;
	MOBILE_BOX_VAR_BASES[`h${level}_padding`] = `--cem-h${level}-padding`;
}

export function boxValues(value) {
	if (Array.isArray(value)) return [0, 1, 2, 3].map((i) => Number(value[i]) || 0);
	if (value && typeof value === 'object') {
		return [value.top, value.right, value.bottom, value.left].map((v) => Number(v) || 0);
	}
	const num = Number(value);
	if (Number.isFinite(num)) return [num, num, num, num];
	return [0, 0, 0, 0];
}

export const ELEMENT_STATE_TYPES = ['menu', 'heading', 'paragraph', 'link'];
export const DYNAMIC_EASING_CSS = {
	fluid: 'cubic-bezier(0.16, 1, 0.3, 1)',
	soft: 'cubic-bezier(0.65, 0, 0.35, 1)',
	natural: 'cubic-bezier(0.33, 1, 0.68, 1)',
	linear: 'linear',
	stop3: 'steps(3, end)',
	stop6: 'steps(6, end)',
	stop12: 'steps(12, end)'
};
export const DYNAMIC_EASING_GSAP = {
	fluid: 'expo.out',
	soft: 'power2.inOut',
	natural: 'power3.out',
	linear: 'none'
};
export const HARMONY_MODES = [
	['analogous', 'Analogues'],
	['complementary', 'Complémentaires'],
	['split', 'Complémentaires divisées'],
	['triadic', 'Triadiques'],
	['tetradic', 'Tétradiques'],
	['square', 'Carrées']
];

const ALL_THEME_VARS = [
	...Object.values(COLOR_VARS),
	...Object.values(AUTO_PX_VARS),
	...Object.values(FORM_NUMBER_VAR_BASES),
	...Object.values(SHOP_NUMBER_VAR_BASES),
	'--cem-product-image-ratio',
	'--cem-paragraph-shadow',
	'--cem-paragraph-shadow-mobile',
	'--cem-heading-shadow',
	'--cem-heading-shadow-mobile',
	'--cem-form-label-display',
	'--cem-radius',
	'--cem-site-max-width',
	'--cem-header-col-width',
	'--cem-header-width',
	'--cem-body-line-height',
	'--cem-body-font-weight',
	'--cem-heading-weight',
	'--cem-heading-letter-spacing',
	'--cem-heading-transform',
	'--cem-paragraph-line-height',
	'--cem-paragraph-weight',
	'--cem-menu-font-weight',
	'--cem-menu-letter-spacing',
	'--cem-menu-align',
	'--cem-menu-text-align',
	'--cem-menu-align-mobile',
	'--cem-menu-text-align-mobile',
	'--cem-logo-weight',
	'--cem-objects-opacity',
	'--cem-objects-scale',
	'--cem-font-display',
	'--cem-font-body',
	'--cem-font-accent',
	...Object.values(BOX_VAR_BASES).flatMap((base) => BOX_SIDES.map((side) => `${base}-${side}`)),
	...Object.values(MOBILE_NUMBER_VAR_BASES).map((base) => `${base}-mobile`),
	...Object.values(MOBILE_BOX_VAR_BASES).flatMap((base) =>
		BOX_SIDES.map((side) => `${base}-mobile-${side}`)
	),
	...Array.from({ length: 6 }, (_, index) => [
		`--cem-h${index + 1}-weight`,
		`--cem-h${index + 1}-letter-spacing`,
		`--cem-h${index + 1}-line-height`,
		`--cem-h${index + 1}-transform`
	]).flat(),
	...Array.from({ length: 4 }, (_, index) => [
		`--cem-object-${index + 1}-x`,
		`--cem-object-${index + 1}-y`,
		`--cem-object-${index + 1}-x-mobile`,
		`--cem-object-${index + 1}-y-mobile`,
		`--cem-object-${index + 1}-scale`,
		`--cem-object-${index + 1}-scale-mobile`
	]).flat(),
	'--cem-scrollbar-width-mobile',
	'--cem-scrollbar-mobile-visibility',
	'--cem-scrollbar-mobile-pointer',
	'--cem-mobile-bar-hide-duration',
	'--cem-mobile-bar-show-duration',
	'--cem-mobile-bar-hide-delay',
	'--cem-mobile-bar-show-delay',
	'--cem-mobile-bar-easing',
	'--cem-mobile-bar-hide-slide-duration',
	'--cem-mobile-bar-hide-fade-duration',
	'--cem-mobile-bar-show-slide-duration',
	'--cem-mobile-bar-show-fade-duration',
	'--cem-mobile-bar-hide-transform',
	'--cem-mobile-bar-hide-opacity',
	'--cem-mobile-bar-show-transform',
	'--cem-mobile-bar-show-opacity',
	'--cem-button-transition',
	'--cem-button-transition-easing',
	'--cem-header-justify',
	'--cem-header-align',
	'--cem-header-align-grid',
	'--cem-header-text-align',
	'--cem-header-text-align-mobile',
	'--cem-header-gap',
	'--cem-brand-info-align',
	'--cem-brand-info-text-align',
	'--cem-menu-display',
	'--cem-menu-direction',
	'--cem-menu-wrap',
	'--cem-menu-columns',
	'--cem-menu-justify',
	'--cem-list-display',
	'--cem-list-direction',
	'--cem-list-wrap',
	'--cem-list-columns',
	'--cem-list-justify',
	'--cem-list-align',
	'--cem-buttons-justify',
	'--cem-buttons-align',
	'--cem-gallery-display',
	'--cem-gallery-direction',
	'--cem-gallery-wrap',
	'--cem-gallery-columns',
	'--cem-gallery-item-flex',
	'--cem-gallery-item-width',
	'--cem-gallery-gap',
	'--cem-gallery-justify',
	'--cem-gallery-align',
	...ELEMENT_STATE_TYPES.flatMap((type) => [
		`--cem-anim-${type}-duration`,
		`--cem-anim-${type}-delay`,
		`--cem-anim-${type}-stagger`,
		`--cem-anim-${type}-easing`,
		...['normal', 'hover'].flatMap((state) =>
			['tx', 'ty', 'scale', 'rotate', 'opacity', 'ls', 'color', 'bg'].map(
				(prop) => `--cem-state-${type}-${state}-${prop}`
			)
		)
	])
];

export function resolveColorValue(theme, value, fallback = '') {
	const raw = String(value ?? '').trim();
	if (!raw) return fallback || '';
	if (raw.startsWith('palette:')) {
		const id = raw.slice(8).trim().toLowerCase();
		const colors = Array.isArray(theme?.theme_colors) ? theme.theme_colors : [];
		const entry = colors.find((item) => String(item.id).toLowerCase() === id);
		return entry?.value || fallback || '';
	}
	return raw;
}

export function resolveDynamic(theme, id) {
	const dynamics = Array.isArray(theme?.motion_dynamics) && theme.motion_dynamics.length
		? theme.motion_dynamics
		: [{ id: 'fluid', name: 'Fluide', duration: 650, delay: 0, stagger: 110, easing: 'fluid' }];
	const dyn = dynamics.find((item) => item.id === id) || dynamics[0];
	const easing = DYNAMIC_EASING_CSS[dyn.easing] ? dyn.easing : 'fluid';
	return {
		id: dyn.id,
		name: dyn.name || dyn.id,
		duration: Math.max(0, Number(dyn.duration) || 0),
		delay: Math.max(0, Number(dyn.delay) || 0),
		stagger: Math.max(0, Number(dyn.stagger) || 0),
		easing,
		easingCss: DYNAMIC_EASING_CSS[easing],
		gsapEase:
			DYNAMIC_EASING_GSAP[easing] ||
			((p) => {
				const steps = Number(String(easing).replace(/\D+/g, '')) || 6;
				return Math.floor(p * steps) / steps;
			})
	};
}

function fontFamilyName(value, fallback = 'Poppins') {
	const raw = String(value || '').trim();
	if (!raw) return fallback;
	try {
		const font = fontByName(normalizeFontId(raw));
		return font?.name || fallback;
	} catch {
		return fallback;
	}
}

function alignValue(value, fallback = 'flex-start') {
	if (value === 'center') return 'center';
	if (value === 'right') return 'flex-end';
	if (value === 'left') return 'flex-start';
	if (value === 'flex-end') return 'flex-end';
	if (value === 'flex-start') return 'flex-start';
	return fallback;
}

function textAlignValue(value, fallback = 'left') {
	if (value === 'center' || value === 'right' || value === 'left') return value;
	return fallback;
}

export const HEADER_INTRO_SELECTOR =
	'.site-logo, .site-description, .site-address, .site-phone, .site-menu > li';
export const HEADER_INTRO_SCOPED_SELECTOR = HEADER_INTRO_SELECTOR.split(',')
	.map((part) => `.cem-site header ${part.trim()}`)
	.join(', ');

function numberOr(value, fallback) {
	const num = Number(value);
	return Number.isFinite(num) ? num : fallback;
}

/**
 * Calcule le planning complet de l'animation d'entrée de page :
 * header (lent, séquentiel) → contenu (séquentiel) → objets de fond.
 */
export function computePageEntrySchedule(theme = {}, { navigation = false } = {}) {
	const pa = theme.page_animation || {};
	if (pa.enabled === false) return null;
	const dynamic = resolveDynamic(theme, pa.dynamic);
	const headerDuration = Math.max(0.05, numberOr(pa.header_duration, 900) / 1000);
	const headerStagger = Math.max(0, numberOr(pa.header_stagger, 140) / 1000);
	// Durée et décalage propres au contenu ; absents (anciens thèmes) = dynamique.
	const contentDurationMs =
		pa.content_duration !== undefined &&
		pa.content_duration !== null &&
		Number.isFinite(Number(pa.content_duration)) &&
		Number(pa.content_duration) > 0
			? Number(pa.content_duration)
			: dynamic.duration;
	const contentStaggerMs =
		pa.content_stagger !== undefined &&
		pa.content_stagger !== null &&
		Number.isFinite(Number(pa.content_stagger)) &&
		Number(pa.content_stagger) >= 0
			? Number(pa.content_stagger)
			: dynamic.stagger;
	const contentDuration = Math.max(0.05, contentDurationMs / 1000);
	const contentStagger = Math.max(0, contentStaggerMs / 1000);
	let headerCount = 0;
	if (typeof document !== 'undefined') {
		headerCount = document.querySelectorAll(HEADER_INTRO_SCOPED_SELECTOR).length;
	}
	if (!headerCount) headerCount = 8;
	// Première visite : le contenu attend la fin de l'animation du header.
	// Navigation interne : header et objets de fond ne sont pas rejoués, le
	// contenu démarre donc directement avec le délai de sa dynamique.
	const contentDelay = navigation
		? dynamic.delay / 1000
		: headerDuration + Math.max(0, headerCount - 1) * headerStagger + dynamic.delay / 1000;
	const backgroundDelay = navigation
		? contentDelay
		: contentDelay + Math.max(0, numberOr(pa.background_delay, 180) / 1000);
	const backgroundStagger = Math.max(0, numberOr(pa.background_stagger, 90) / 1000);
	return {
		dynamic,
		headerDuration,
		headerStagger,
		headerCount,
		contentDuration,
		contentStagger,
		contentDelay,
		backgroundDelay,
		backgroundStagger,
		navigation
	};
}

/**
 * Planning de l'animation de sortie de page (les éléments du contenu
 * disparaissent de haut en bas avant que la nouvelle page ne soit affichée).
 */
export function computePageExitSchedule(theme = {}) {
	const pa = theme.page_animation || {};
	if (pa.enabled === false || pa.exit_enabled === false) return null;
	const dynamic = resolveDynamic(theme, pa.dynamic);
	return {
		dynamic,
		duration: Math.max(0.05, numberOr(pa.exit_duration, 420) / 1000),
		stagger: Math.max(0, numberOr(pa.exit_stagger, 50) / 1000)
	};
}

export function buildThemeVars(theme = {}) {
	const vars = {};
	const set = (name, value) => {
		if (value !== undefined && value !== null && value !== '') vars[name] = String(value);
	};

	for (const [key, cssVar] of Object.entries(COLOR_VARS)) {
		const resolved = resolveColorValue(theme, theme[key], '');
		if (resolved) set(cssVar, resolved);
	}

	// Ombres de texte (paragraphes et titres H1 à H6) — propriété CSS
	// `text-shadow` : décalages X/Y, flou, couleur et opacité combinée à la
	// couleur (color-mix), avec surcharge mobile par paramètre.
	const hasOwnValue = (key) =>
		Object.prototype.hasOwnProperty.call(theme, key) &&
		theme[key] !== undefined &&
		theme[key] !== null &&
		theme[key] !== '';
	const shadowNumber = (value, fallback) => {
		if (value === undefined || value === null || value === '') return fallback;
		const num = Number(value);
		return Number.isFinite(num) ? num : fallback;
	};
	const buildTextShadow = (colorRaw, xRaw, yRaw, blurRaw, opacityRaw) => {
		const color = resolveColorValue(theme, colorRaw, '');
		if (!color || color === 'transparent') return '';
		const opacity = Math.max(0, Math.min(1, shadowNumber(opacityRaw, 1)));
		if (opacity <= 0) return '';
		const shadedColor =
			opacity >= 0.999
				? color
				: `color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, transparent)`;
		const x = shadowNumber(xRaw, 2);
		const y = shadowNumber(yRaw, 2);
		const blur = Math.max(0, shadowNumber(blurRaw, 4));
		return `${x}px ${y}px ${blur}px ${shadedColor}`;
	};
	const applyTextShadowVars = (prefix, desktopVar, mobileVar) => {
		const color = theme[`${prefix}_color`];
		const opacity = theme[`${prefix}_opacity`];
		const x = theme[`${prefix}_x`];
		const y = theme[`${prefix}_y`];
		const blur = theme[`${prefix}_blur`];
		const desktop = buildTextShadow(color, x, y, blur, opacity);
		if (desktop) set(desktopVar, desktop);

		const mobileKeys = ['color', 'opacity', 'x', 'y', 'blur'].map(
			(part) => `${prefix}_${part}_mobile`
		);
		if (!mobileKeys.some((key) => hasOwnValue(key))) return;
		const mobileColor = hasOwnValue(`${prefix}_color_mobile`)
			? theme[`${prefix}_color_mobile`]
			: color;
		const mobileOpacity = hasOwnValue(`${prefix}_opacity_mobile`)
			? theme[`${prefix}_opacity_mobile`]
			: opacity;
		const mobileX = hasOwnValue(`${prefix}_x_mobile`) ? theme[`${prefix}_x_mobile`] : x;
		const mobileY = hasOwnValue(`${prefix}_y_mobile`) ? theme[`${prefix}_y_mobile`] : y;
		const mobileBlur = hasOwnValue(`${prefix}_blur_mobile`)
			? theme[`${prefix}_blur_mobile`]
			: blur;
		const mobile = buildTextShadow(mobileColor, mobileX, mobileY, mobileBlur, mobileOpacity);
		// `none` explicite pour pouvoir désactiver l'ombre sur mobile (opacité 0).
		set(mobileVar, mobile || 'none');
	};
	applyTextShadowVars('paragraph_shadow', '--cem-paragraph-shadow', '--cem-paragraph-shadow-mobile');
	applyTextShadowVars('heading_shadow', '--cem-heading-shadow', '--cem-heading-shadow-mobile');

	for (const [key, cssVar] of Object.entries(AUTO_PX_VARS)) {
		const value = Number(theme[key]);
		if (Number.isFinite(value) && value > 0) set(cssVar, `${value}px`);
	}

	const productImageRatio = String(theme.product_image_ratio || '').trim();
	if (/^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(productImageRatio)) {
		set('--cem-product-image-ratio', productImageRatio);
	}

	const radius = String(theme.radius ?? '').trim();
	if (radius) set('--cem-radius', radius);
	// Arrondi des boutons : 0 est une valeur explicite (coins carrés).
	if (
		theme.button_radius !== undefined &&
		theme.button_radius !== null &&
		theme.button_radius !== '' &&
		Number.isFinite(Number(theme.button_radius))
	) {
		const buttonRadius = Math.max(0, Math.min(200, Number(theme.button_radius)));
		set('--cem-button-radius', `${buttonRadius}px`);
	}

	// Largeur du contenu du site
	const siteWidthMode = theme.site_width_mode === 'fixed' ? 'fixed' : 'full';
	const siteFixedWidth = Math.max(320, Math.min(2400, Number(theme.site_fixed_width) || 800));
	set('--cem-site-max-width', siteWidthMode === 'fixed' ? `${siteFixedWidth}px` : '100%');

	// Largeur de l'en-tête / colonne de gauche
	if (theme.header_width_mode === 'fixed') {
		const headerWidth = Math.max(180, Math.min(900, Number(theme.header_fixed_width) || 360));
		set('--cem-header-col-width', `${headerWidth}px`);
		set('--cem-header-width', `${headerWidth}px`);
	}

	const lineHeight = Number(theme.body_line_height);
	if (Number.isFinite(lineHeight) && lineHeight > 0) set('--cem-body-line-height', lineHeight);
	const paragraphLineHeight = Number(theme.paragraph_line_height);
	if (Number.isFinite(paragraphLineHeight) && paragraphLineHeight > 0) {
		set('--cem-paragraph-line-height', paragraphLineHeight);
	}

	const bodyWeight = Number(theme.body_font_weight);
	if (Number.isFinite(bodyWeight) && bodyWeight > 0) set('--cem-body-font-weight', bodyWeight);
	const headingWeight = Number(theme.heading_weight);
	if (Number.isFinite(headingWeight) && headingWeight > 0) set('--cem-heading-weight', headingWeight);
	const paragraphWeight = Number(theme.paragraph_weight);
	if (Number.isFinite(paragraphWeight) && paragraphWeight > 0) set('--cem-paragraph-weight', paragraphWeight);
	const menuWeight = Number(theme.menu_font_weight);
	if (Number.isFinite(menuWeight) && menuWeight > 0) set('--cem-menu-font-weight', menuWeight);
	const logoWeight = Number(theme.logo_weight);
	if (Number.isFinite(logoWeight) && logoWeight > 0) set('--cem-logo-weight', logoWeight);

	const headingLetterSpacing = Number(theme.heading_letter_spacing);
	if (Number.isFinite(headingLetterSpacing) && headingLetterSpacing !== 0) {
		set('--cem-heading-letter-spacing', `${headingLetterSpacing}px`);
	}
	set('--cem-heading-transform', theme.heading_transform || 'none');
	// Paramètres typographiques propres à chaque niveau de titre H1 à H6.
	for (let level = 1; level <= 6; level += 1) {
		const weight = Number(theme[`h${level}_weight`]);
		if (Number.isFinite(weight) && weight > 0) set(`--cem-h${level}-weight`, weight);
		const spacing = Number(theme[`h${level}_letter_spacing`]);
		if (Number.isFinite(spacing) && spacing !== 0) {
			set(`--cem-h${level}-letter-spacing`, `${spacing}px`);
		}
		const lineHeight = Number(theme[`h${level}_line_height`]);
		if (Number.isFinite(lineHeight) && lineHeight > 0) {
			set(`--cem-h${level}-line-height`, lineHeight);
		}
		const transform = String(theme[`h${level}_transform`] || '').trim();
		if (['none', 'uppercase', 'lowercase', 'capitalize'].includes(transform)) {
			set(`--cem-h${level}-transform`, transform);
		}
	}

	const menuLetterSpacing = Number(theme.menu_letter_spacing);
	if (Number.isFinite(menuLetterSpacing) && menuLetterSpacing !== 0) {
		set('--cem-menu-letter-spacing', `${menuLetterSpacing}px`);
	}

	set('--cem-menu-align', alignValue(theme.menu_align, 'flex-start'));
	set('--cem-menu-text-align', textAlignValue(theme.menu_align, 'left'));
	set('--cem-menu-align-mobile', alignValue(theme.menu_align_mobile, 'center'));
	set('--cem-menu-text-align-mobile', textAlignValue(theme.menu_align_mobile, 'center'));

	// Répartition et justification de l'en-tête
	if (theme.header_justify && theme.header_justify !== 'auto') {
		set('--cem-header-justify', theme.header_justify);
	}
	if (theme.header_align && theme.header_align !== 'auto') {
		set('--cem-header-align', theme.header_align);
		set(
			'--cem-header-align-grid',
			theme.header_align === 'flex-start'
				? 'start'
				: theme.header_align === 'flex-end'
					? 'end'
					: theme.header_align
		);
	}
	if (['left', 'center', 'right'].includes(theme.header_text_align)) {
		set('--cem-header-text-align', theme.header_text_align);
		set('--cem-header-text-align-mobile', theme.header_text_align);
	}
	const headerGap = Number(theme.header_gap);
	if (Number.isFinite(headerGap) && headerGap > 0) set('--cem-header-gap', `${headerGap}px`);

	// Positionnement du bloc d'identité de l'atelier (sous le logo)
	if (['left', 'center', 'right'].includes(theme.brand_info_align)) {
		set('--cem-brand-info-align', alignValue(theme.brand_info_align, 'flex-start'));
		set('--cem-brand-info-text-align', textAlignValue(theme.brand_info_align, 'left'));
	}

	// Disposition et répartition du menu (liste verticale, liste horizontale ou grille)
	const menuLayout =
		theme.menu_layout === 'row' || theme.menu_layout === 'grid' ? theme.menu_layout : 'list';
	if (menuLayout === 'grid') {
		set('--cem-menu-display', 'grid');
		set('--cem-menu-direction', 'row');
		set('--cem-menu-wrap', 'wrap');
	} else if (menuLayout === 'row') {
		set('--cem-menu-display', 'flex');
		set('--cem-menu-direction', 'row');
		set('--cem-menu-wrap', 'wrap');
	} else {
		set('--cem-menu-display', 'flex');
		set('--cem-menu-direction', 'column');
		set('--cem-menu-wrap', 'wrap');
	}
	const menuColumns = Math.max(1, Math.min(6, Math.round(Number(theme.menu_columns) || 2)));
	set('--cem-menu-columns', menuColumns);
	if (theme.menu_justify && theme.menu_justify !== 'auto') {
		set('--cem-menu-justify', theme.menu_justify);
	}

	// Listes à puces / blocs liste
	const listLayout = ['row', 'grid'].includes(theme.list_layout) ? theme.list_layout : 'list';
	if (listLayout === 'grid') {
		set('--cem-list-display', 'grid');
		set('--cem-list-direction', 'row');
		set('--cem-list-wrap', 'wrap');
	} else if (listLayout === 'row') {
		set('--cem-list-display', 'flex');
		set('--cem-list-direction', 'row');
		set('--cem-list-wrap', 'wrap');
	} else {
		set('--cem-list-display', 'flex');
		set('--cem-list-direction', 'column');
		set('--cem-list-wrap', 'nowrap');
	}
	set('--cem-list-columns', Math.max(1, Math.min(6, Math.round(Number(theme.list_columns) || 2))));
	if (theme.list_justify && theme.list_justify !== 'auto') set('--cem-list-justify', theme.list_justify);
	if (theme.list_align && theme.list_align !== 'auto') set('--cem-list-align', theme.list_align);
	if (theme.buttons_justify && theme.buttons_justify !== 'auto') {
		set('--cem-buttons-justify', theme.buttons_justify);
	}
	if (theme.buttons_align && theme.buttons_align !== 'auto') {
		set('--cem-buttons-align', theme.buttons_align);
	}

	// Galeries d'images
	const galleryLayout =
		theme.gallery_layout === 'grid' || theme.gallery_layout === 'list'
			? theme.gallery_layout
			: 'row';
	if (galleryLayout === 'grid') {
		set('--cem-gallery-display', 'grid');
		set('--cem-gallery-direction', 'row');
		set('--cem-gallery-wrap', 'wrap');
		set('--cem-gallery-item-flex', '0 0 auto');
		set('--cem-gallery-item-width', '100%');
	} else if (galleryLayout === 'list') {
		set('--cem-gallery-display', 'flex');
		set('--cem-gallery-direction', 'column');
		set('--cem-gallery-wrap', 'nowrap');
		set('--cem-gallery-item-flex', '0 0 auto');
		set('--cem-gallery-item-width', '100%');
	} else {
		set('--cem-gallery-display', 'flex');
		set('--cem-gallery-direction', 'row');
		set('--cem-gallery-wrap', 'nowrap');
		set('--cem-gallery-item-flex', '1 1 0');
		set('--cem-gallery-item-width', 'auto');
	}
	set('--cem-gallery-columns', Math.max(1, Math.min(6, Math.round(Number(theme.gallery_columns) || 2))));
	if (theme.gallery_justify && theme.gallery_justify !== 'auto') {
		set('--cem-gallery-justify', theme.gallery_justify);
	}
	if (theme.gallery_align && theme.gallery_align !== 'auto') {
		set('--cem-gallery-align', theme.gallery_align);
	}
	const paginationJustify = String(theme.shop_pagination_justify || '').trim();
	if (
		['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'].includes(
			paginationJustify
		)
	) {
		set('--cem-shop-pagination-justify', paginationJustify);
	}
	const paginationAlign = String(theme.shop_pagination_align || '').trim();
	if (['flex-start', 'center', 'flex-end', 'stretch'].includes(paginationAlign)) {
		set('--cem-shop-pagination-align', paginationAlign);
	}
	const galleryGap = Number(theme.gallery_gap);
	if (Number.isFinite(galleryGap) && galleryGap > 0) set('--cem-gallery-gap', `${galleryGap}px`);

	const opacity = Number(theme.objects_opacity);
	if (Number.isFinite(opacity)) set('--cem-objects-opacity', Math.max(0, Math.min(1, opacity)));
	const scale = Number(theme.objects_scale);
	if (Number.isFinite(scale) && scale > 0) set('--cem-objects-scale', Math.max(0.1, Math.min(3, scale)));
	const scrollbarWidth = Number(theme.scrollbar_width);
	if (Number.isFinite(scrollbarWidth) && scrollbarWidth > 0) set('--cem-scrollbar-width', `${scrollbarWidth}px`);

	const displayFont = fontFamilyName(theme.font_display);
	const bodyFont = fontFamilyName(theme.font_body);
	const accentFont = fontFamilyName(theme.font_accent);
	set('--cem-font-display', `'${displayFont}', Poppins, sans-serif`);
	set('--cem-font-body', `'${bodyFont}', Poppins, sans-serif`);
	set('--cem-font-accent', `'${accentFont}', Poppins, sans-serif`);

	// Paramètres de boîte (padding / margin / épaisseur de bordure) :
	// si les 4 côtés sont à 0, aucune variable n'est posée (valeurs d'origine).
	const EXPLICIT_ZERO_BOXES = new Set([
		'form_padding',
		'form_margin',
		'form_border_width',
		'form_field_padding',
		'form_field_margin',
		'form_label_margin',
		'form_label_padding',
		'cart_menu_margin',
		'cart_menu_padding',
		'cart_list_padding',
		'cart_notice_padding',
		'cart_total_margin',
		'cart_total_padding',
		'shop_page_margin',
		'shop_page_padding',
		'shop_image_margin',
		'shop_image_padding',
		'shop_card_footer_margin',
		'shop_card_footer_padding',
		'shop_pagination_padding',
		'shop_pagination_margin',
		'product_content_margin',
		'product_content_padding',
		'product_image_margin',
		'product_image_padding',
		'cart_image_margin',
		'cart_image_padding',
		'product_title_margin',
		'product_title_padding',
		'product_price_margin',
		'product_price_padding',
		'product_description_margin',
		'product_description_padding'
	]);
	for (const [key, base] of Object.entries(BOX_VAR_BASES)) {
		const values = boxValues(theme[key]);
		const explicit = EXPLICIT_ZERO_BOXES.has(key) && Object.prototype.hasOwnProperty.call(theme, key);
		if (values.some((item) => item !== 0) || explicit) {
			BOX_SIDES.forEach((side, index) => set(`${base}-${side}`, `${values[index]}px`));
		}
	}
	for (const [key, base] of Object.entries(FORM_NUMBER_VAR_BASES)) {
		if (!Object.prototype.hasOwnProperty.call(theme, key)) continue;
		const raw = theme[key];
		if (raw === null || raw === undefined || raw === '') continue;
		const value = Number(raw);
		if (!Number.isFinite(value) || value < 0) continue;
		if (FORM_NUMBER_AUTO_ZERO.has(key) && value === 0) continue;
		set(base, FORM_NUMBER_UNITLESS.has(key) ? String(value) : `${value}px`);
	}
	set('--cem-form-label-display', theme.form_show_labels === false ? 'none' : 'block');
	for (const [key, base] of Object.entries(SHOP_NUMBER_VAR_BASES)) {
		if (!Object.prototype.hasOwnProperty.call(theme, key)) continue;
		const raw = theme[key];
		if (raw === null || raw === undefined || raw === '') continue;
		const value = Number(raw);
		if (!Number.isFinite(value) || value < 0) continue;
		if (value === 0 && !SHOP_NUMBER_EXPLICIT_ZERO.has(key)) continue;
		set(base, SHOP_NUMBER_UNITLESS.has(key) ? String(value) : `${value}px`);
	}
	// Surcharges mobile des paramètres numériques (0 ou absent = valeur desktop).
	for (const [key, base] of Object.entries(MOBILE_NUMBER_VAR_BASES)) {
		const value = Number(theme[`${key}_mobile`]);
		if (!Number.isFinite(value) || value === 0) continue;
		const formatted = MOBILE_NUMBER_UNITLESS.has(key)
			? value
			: MOBILE_NUMBER_MS.has(key)
				? `${value}ms`
				: `${value}px`;
		set(`${base}-mobile`, formatted);
	}
	// Surcharges mobile des paramètres de boîte (0 partout = valeur desktop).
	for (const [key, base] of Object.entries(MOBILE_BOX_VAR_BASES)) {
		const values = boxValues(theme[`${key}_mobile`]);
		if (values.some((item) => item !== 0)) {
			BOX_SIDES.forEach((side, index) => set(`${base}-mobile-${side}`, `${values[index]}px`));
		}
	}
	// Position X/Y et échelle de chaque objet de fond (décalage ajouté à sa
	// position d'origine ; échelle individuelle appliquée à l'objet lui-même).
	// Sur mobile, l'échelle globale mobile (ou à défaut bureau) est multipliée
	// par l'échelle individuelle mobile (ou à défaut bureau) pour préserver le
	// rendu existant quand aucune échelle par objet n'est réglée.
	const scaleOr = (value, fallback = 1) => {
		if (value === undefined || value === null || value === '') return fallback;
		const num = Number(value);
		return Number.isFinite(num) && num > 0 ? Math.max(0.05, Math.min(5, num)) : fallback;
	};
	const globalDesktopScale = scaleOr(theme.objects_scale, 1);
	const globalMobileScale = scaleOr(theme.objects_scale_mobile, globalDesktopScale);
	for (let index = 1; index <= 4; index += 1) {
		const x = Number(theme[`object_${index}_x`]) || 0;
		const y = Number(theme[`object_${index}_y`]) || 0;
		if (x !== 0) set(`--cem-object-${index}-x`, `${x}px`);
		if (y !== 0) set(`--cem-object-${index}-y`, `${y}px`);
		const mobileX = Number(theme[`object_${index}_x_mobile`]) || 0;
		const mobileY = Number(theme[`object_${index}_y_mobile`]) || 0;
		if (mobileX !== 0) set(`--cem-object-${index}-x-mobile`, `${mobileX}px`);
		if (mobileY !== 0) set(`--cem-object-${index}-y-mobile`, `${mobileY}px`);
		const objectScale = scaleOr(theme[`object_${index}_scale`], 1);
		const objectMobileScale = scaleOr(
			theme[`object_${index}_scale_mobile`],
			objectScale
		);
		set(`--cem-object-${index}-scale`, String(objectScale));
		set(
			`--cem-object-${index}-scale-mobile`,
			String(globalMobileScale * objectMobileScale)
		);
	}
	// Largeur de la poignée de scroll sur mobile (0 = cachée).
	const scrollbarWidthMobile = Number(theme.scrollbar_width_mobile);
	if (Number.isFinite(scrollbarWidthMobile)) {
		const width = Math.max(0, Math.min(60, scrollbarWidthMobile));
		set('--cem-scrollbar-width-mobile', `${width}px`);
		if (width <= 0) {
			set('--cem-scrollbar-mobile-visibility', 'hidden');
			set('--cem-scrollbar-mobile-pointer', 'none');
		}
	}
	const buttonTransition = Number(theme.button_transition);
	if (Number.isFinite(buttonTransition) && buttonTransition >= 0) {
		set('--cem-button-transition', `${buttonTransition}ms`);
	}
	set('--cem-button-transition-easing', theme.button_transition_easing || 'ease');

	// Animation de masquage / réapparition de la barre mobile (durées, délais, courbe).
	const msOr = (value, fallback) => {
		const num = Number(value);
		return Number.isFinite(num) && num >= 0 ? num : fallback;
	};
	const mobileBarHideDuration = msOr(theme.mobile_bar_hide_duration, 700);
	const mobileBarShowDuration = msOr(theme.mobile_bar_show_duration, 600);
	set('--cem-mobile-bar-hide-duration', `${mobileBarHideDuration}ms`);
	set('--cem-mobile-bar-show-duration', `${mobileBarShowDuration}ms`);
	set('--cem-mobile-bar-hide-delay', `${msOr(theme.mobile_bar_hide_delay, 0)}ms`);
	set('--cem-mobile-bar-show-delay', `${msOr(theme.mobile_bar_show_delay, 0)}ms`);
	// Activation indépendante du fondu et du glissement au masquage / à la réapparition.
	const barHideFade = theme.mobile_bar_hide_fade !== false;
	const barHideSlide = theme.mobile_bar_hide_slide !== false;
	const barShowFade = theme.mobile_bar_show_fade !== false;
	const barShowSlide = theme.mobile_bar_show_slide !== false;
	set(
		'--cem-mobile-bar-hide-slide-duration',
		`${barHideSlide ? mobileBarHideDuration : 0}ms`
	);
	set(
		'--cem-mobile-bar-hide-fade-duration',
		`${barHideFade ? mobileBarHideDuration : 0}ms`
	);
	set(
		'--cem-mobile-bar-show-slide-duration',
		`${barShowSlide ? mobileBarShowDuration : 0}ms`
	);
	set(
		'--cem-mobile-bar-show-fade-duration',
		`${barShowFade ? mobileBarShowDuration : 0}ms`
	);
	set('--cem-mobile-bar-hide-transform', barHideSlide ? '-100%' : '0%');
	set('--cem-mobile-bar-hide-opacity', barHideFade || !barHideSlide ? '0' : '1');
	set('--cem-mobile-bar-show-transform', barShowSlide ? '-100%' : '0%');
	set('--cem-mobile-bar-show-opacity', barShowFade || !barShowSlide ? '0' : '1');
	const MOBILE_BAR_EASINGS = new Set([
		'ease',
		'ease-in-out',
		'linear',
		'cubic-bezier(0.16, 1, 0.3, 1)',
		'cubic-bezier(0.33, 1, 0.68, 1)',
		'cubic-bezier(0.22, 1, 0.36, 1)'
	]);
	const mobileBarEasing = String(theme.mobile_bar_easing || '').trim();
	set(
		'--cem-mobile-bar-easing',
		MOBILE_BAR_EASINGS.has(mobileBarEasing) ? mobileBarEasing : 'cubic-bezier(0.16, 1, 0.3, 1)'
	);

	// États normal / survol et dynamiques par type d'élément
	for (const type of ELEMENT_STATE_TYPES) {
		const stateConfig = theme.element_states?.[type] || {};
		const normal = stateConfig.normal || {};
		const hover = stateConfig.hover || {};
		const dyn = resolveDynamic(theme, normal.dynamic);
		const enabled = normal.animation_enabled !== false;
		set(`--cem-anim-${type}-duration`, `${enabled ? dyn.duration : 0}ms`);
		set(`--cem-anim-${type}-delay`, `${enabled ? dyn.delay : 0}ms`);
		set(`--cem-anim-${type}-stagger`, `${enabled ? dyn.stagger : 0}ms`);
		set(`--cem-anim-${type}-easing`, enabled ? dyn.easingCss : 'linear');
		for (const [stateName, state] of [
			['normal', normal],
			['hover', hover]
		]) {
			set(`--cem-state-${type}-${stateName}-tx`, `${Number(state.translate_x) || 0}px`);
			set(`--cem-state-${type}-${stateName}-ty`, `${Number(state.translate_y) || 0}px`);
			set(`--cem-state-${type}-${stateName}-scale`, Number(state.scale ?? 1) || 1);
			set(`--cem-state-${type}-${stateName}-rotate`, `${Number(state.rotate) || 0}deg`);
			set(`--cem-state-${type}-${stateName}-opacity`, Number(state.opacity ?? 1));
			const color = resolveColorValue(theme, state.color, '');
			if (color) set(`--cem-state-${type}-${stateName}-color`, color);
			const bg = resolveColorValue(theme, state.background, '');
			if (bg) set(`--cem-state-${type}-${stateName}-bg`, bg);
		}
	}

	return vars;
}

export function applyThemeVars(theme, root = null) {
	if (typeof document === 'undefined' && !root) return;
	const target = root || document.documentElement;
	if (!theme) return;
	const next = buildThemeVars(theme);
	for (const cssVar of ALL_THEME_VARS) {
		if (next[cssVar] !== undefined) target.style.setProperty(cssVar, next[cssVar]);
		else target.style.removeProperty(cssVar);
	}
}

export function themeStyleText(theme) {
	const vars = buildThemeVars(theme || {});
	const lines = Object.entries(vars).map(([name, value]) => `${name}:${value};`);
	// Spécificité supérieure à :root pour primer sur les valeurs par défaut de app.css.
	return `html:root{${lines.join('')}}`;
}

function cloneSiteData(value) {
	if (value === null || value === undefined) return value;
	try {
		return structuredClone(value);
	} catch {
		// Les proxys réactifs Svelte ne sont pas clonables par structuredClone.
		return JSON.parse(JSON.stringify(value));
	}
}

function mergeSite(published, drafts) {
	const out = cloneSiteData(published || {});
	for (const [key, value] of Object.entries(drafts || {})) {
		if (value === null || value === undefined) continue;
		if (Array.isArray(value)) {
			out[key] = cloneSiteData(value);
		} else if (typeof value === 'object') {
			out[key] = {
				...(out[key] && typeof out[key] === 'object' ? out[key] : {}),
				...cloneSiteData(value)
			};
		} else {
			out[key] = value;
		}
	}
	return out;
}

export async function startEditing(slug, publishedSite) {
	editor.loading = true;
	try {
		const res = await fetch(`/api/edit/state?slug=${encodeURIComponent(slug)}`);
		if (!res.ok) throw new Error('Impossible de charger l’état de la page.');
		const state = await res.json();
		const record = state.page;
		const doc = record?.published || null;
		if (!doc) throw new Error('Page introuvable pour l’édition.');
		editor.slug = slug;
		editor.page = {
			slug,
			title: record.title || doc.title || slug,
			doc: structuredClone(doc)
		};
		editor.site = mergeSite(publishedSite, state.site);
		editor.site.achievements = normalizeAchievements(editor.site.achievements);
		editor.siteBaseline = cloneSiteData(editor.site);
		editor.themeBaseline = cloneSiteData(editor.site.theme || {});
		editor.dirty = false;
		editor.saving = false;
		editor.lastSavedAt = 0;
		editor.status = 'Édition en direct';
		editor.active = true;
		cancelLiveTimers();
		liveInFlight = null;
		liveQueued = false;
		liveFailureNotified = false;
		resetLiveBaseline();
		applyThemeVars(editor.site.theme);
		ensureThemeFonts(editor.site.theme).catch(() => {});
	} catch (error) {
		toast(error.message || 'Erreur lors du chargement de l’éditeur.', 'error');
	} finally {
		editor.loading = false;
	}
}

/**
 * Recharge l'état de la page et du site depuis le serveur (après une
 * modification effectuée par l'assistant IA) sans quitter le mode édition.
 */
export async function reloadEditing() {
	if (!isClient() || !editor.active || !editor.slug) return false;
	const slug = editor.slug;
	try {
		const res = await fetch(`/api/edit/state?slug=${encodeURIComponent(slug)}`);
		if (!res.ok) return false;
		const state = await res.json();
		const record = state.page;
		const doc = record?.published || null;
		if (!doc) return false;
		cancelLiveTimers();
		liveInFlight = null;
		liveQueued = false;
		liveFailureNotified = false;
		editor.slug = slug;
		editor.page = {
			slug,
			title: record.title || doc.title || slug,
			doc: structuredClone(doc)
		};
		editor.site = mergeSite(editor.siteBaseline || editor.site || {}, state.site);
		editor.site.achievements = normalizeAchievements(editor.site.achievements);
		editor.siteBaseline = cloneSiteData(editor.site);
		editor.themeBaseline = cloneSiteData(editor.site.theme || {});
		editor.dirty = false;
		editor.saving = false;
		editor.lastSavedAt = Date.now();
		editor.status = 'En direct — à jour';
		resetLiveBaseline();
		applyThemeVars(editor.site.theme);
		ensureThemeFonts(editor.site.theme).catch(() => {});
		return true;
	} catch (error) {
		console.warn('[editor] rechargement de l’état impossible :', error?.message || error);
		return false;
	}
}

export function stopEditing() {
	cancelLiveTimers();
	liveInFlight = null;
	liveQueued = false;
	liveFailureNotified = false;
	savedPageJson = null;
	savedSiteJson = {};
	savedSlug = '';
	editor.active = false;
	editor.settingsOpen = false;
	editor.mediaOpen = false;
	editor.dirty = false;
	editor.saving = false;
	editor.page = null;
	editor.site = null;
	editor.themeBaseline = null;
	editor.siteBaseline = null;
	if (typeof document !== 'undefined') {
		const styleEl = document.getElementById('cem-theme-vars');
		if (styleEl) {
			// Réapplique le thème enregistré via la feuille de style serveur.
			document.documentElement.removeAttribute('style');
		}
	}
}

export function touch(status = '') {
	if (!editor.active) return;
	editor.dirty = true;
	if (status) editor.status = status;
	else if (!editor.saving) editor.status = 'Enregistrement en direct…';
	scheduleLiveSave();
}

/**
 * Envoie immédiatement les modifications en attente (les modifications déjà
 * en cours d'envoi sont attendues puis suivies d'un second envoi si besoin).
 */
export async function flushLive() {
	if (!isClient() || !editor.active || !editor.page) return true;
	if (liveTimer) {
		clearTimeout(liveTimer);
		liveTimer = null;
	}
	if (liveRetryTimer) {
		clearTimeout(liveRetryTimer);
		liveRetryTimer = null;
	}
	if (liveInFlight) {
		const ok = await liveInFlight;
		if (!ok) return false;
		if (liveQueued) {
			liveQueued = false;
			return flushLive();
		}
		return true;
	}

	const diff = collectLivePayload();
	if (!diff) {
		editor.dirty = false;
		if (editor.active && !editor.saving) editor.status = 'En direct — à jour';
		return true;
	}

	const { payload, pageJson, siteSnapshots, hasPage } = diff;
	editor.saving = true;
	editor.status = 'Enregistrement en direct…';
	let nextDelay = 0;

	const run = (async () => {
		try {
			const res = await fetch('/api/edit/live', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Enregistrement en direct impossible.');
			if (hasPage) savedPageJson = pageJson;
			for (const [key, json] of Object.entries(siteSnapshots)) savedSiteJson[key] = json;
			liveFailureNotified = false;
			editor.lastSavedAt = Date.now();
			const currentPageJson = JSON.stringify(editor.page?.doc ?? null);
			const stillDirty =
				editor.active && editor.page
					? currentPageJson !== savedPageJson ||
						LIVE_SITE_KEYS.some(
							(key) => JSON.stringify(editor.site?.[key] ?? null) !== savedSiteJson[key]
						)
					: false;
			editor.dirty = stillDirty;
			editor.status = stillDirty ? 'Enregistrement en direct…' : 'En direct — enregistré';
			nextDelay = stillDirty || liveQueued ? 20 : 0;
			return true;
		} catch (error) {
			editor.dirty = true;
			editor.status = 'Enregistrement impossible — nouvelle tentative…';
			if (!liveFailureNotified) {
				liveFailureNotified = true;
				toast(error.message || 'Enregistrement en direct impossible.', 'error');
			}
			liveQueued = false;
			if (editor.active && editor.page) {
				if (liveRetryTimer) clearTimeout(liveRetryTimer);
				liveRetryTimer = setTimeout(() => {
					liveRetryTimer = null;
					void flushLive();
				}, 1500);
			}
			return false;
		}
	})();

	liveInFlight = run;
	const ok = await run;
	if (liveInFlight === run) liveInFlight = null;
	editor.saving = false;
	if (ok && nextDelay) {
		liveQueued = false;
		scheduleLiveSave(nextDelay);
	}
	return ok;
}

export async function loadMedia() {
	editor.mediaLoading = true;
	try {
		const res = await fetch('/api/edit/media');
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message || 'Médiathèque indisponible.');
		editor.media = data.items || [];
	} catch (error) {
		toast(error.message, 'error');
	} finally {
		editor.mediaLoading = false;
	}
}

export function openMedia(callback) {
	mediaCallback = callback;
	editor.mediaOpen = true;
	loadMedia();
}

export function chooseMedia(item) {
	if (mediaCallback) mediaCallback(item);
	editor.mediaOpen = false;
	mediaCallback = null;
}

export function closeMedia() {
	editor.mediaOpen = false;
	mediaCallback = null;
}

function injectFontStylesheet(url) {
	if (typeof document === 'undefined' || !url) return;
	if (document.querySelector(`link[data-cem-font="${url}"]`)) return;
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = url;
	link.dataset.cemFont = url;
	document.head.appendChild(link);
}

export async function ensureThemeFonts(theme, roleFilter = null) {
	if (typeof document === 'undefined' || !theme) return { ok: false };
	const ids = roleFilter
		? [theme[roleFilter]].filter(Boolean)
		: [theme.font_display, theme.font_body, theme.font_accent].filter(Boolean);
	const unique = [...new Set(ids)];
	if (!unique.length) return { ok: true, fonts: [] };
	const res = await fetch('/api/edit/fonts', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ fonts: unique })
	});
	const data = await res.json().catch(() => null);
	if (!res.ok) throw new Error(data?.message || 'Téléchargement de la typo impossible.');
	for (const url of data.cssUrls || []) injectFontStylesheet(url);
	return data;
}

export async function uploadMedia(file, alt = '') {
	const data = new FormData();
	data.append('file', file);
	data.append('alt', alt || file.name);
	const res = await fetch('/api/edit/media', { method: 'POST', body: data });
	const payload = await res.json().catch(() => null);
	if (!res.ok) throw new Error(payload?.message || 'Téléversement impossible.');
	editor.media = [payload.record, ...editor.media];
	return payload.record;
}
