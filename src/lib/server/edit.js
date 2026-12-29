import { normalizeAchievements } from '$lib/achievements.js';

function cleanString(value, max = 5000) {
	return String(value ?? '')
		.replace(/\0/g, '')
		.slice(0, max);
}

function cleanUrl(value, fallback = '') {
	const str = cleanString(value, 900).trim();
	if (!str) return fallback;
	if (/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(str)) return str;
	if (/^[a-z0-9._/-]+$/i.test(str)) return `/${str.replace(/^\/+/, '')}`;
	return fallback;
}

function cleanBaseUrl(value, fallback = '') {
	const str = cleanString(value, 900).trim();
	if (!str) return fallback;
	if (/^https?:\/\//i.test(str)) return str.replace(/\/+$/, '');
	if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(str)) {
		return `https://${str}`.replace(/\/+$/, '');
	}
	return fallback;
}

function cleanColor(value, fallback = '#000000') {
	const str = cleanString(value, 80).trim();
	if (!str) return '';
	if (/^palette:[a-z0-9_-]+$/i.test(str)) return str.toLowerCase();
	if (/^#[0-9a-f]{3,8}$/i.test(str)) return str;
	if (/^(rgb|hsl)a?\([\d\s.,%/+-]+\)$/i.test(str)) return str;
	if (/^[a-z]{3,20}$/i.test(str)) return str;
	return fallback;
}

function cleanBool(value, fallback = false) {
	if (typeof value === 'boolean') return value;
	if (value === 'true' || value === 1 || value === '1' || value === 'yes') return true;
	if (value === 'false' || value === 0 || value === '0' || value === 'no') return false;
	return fallback;
}

function cleanNumber(value, min, max, fallback = 0) {
	const num = Number(value);
	if (!Number.isFinite(num)) return fallback;
	return Math.max(min, Math.min(max, num));
}

const BLEND_MODES = [
	'normal',
	'multiply',
	'screen',
	'overlay',
	'darken',
	'lighten',
	'color-dodge',
	'color-burn',
	'hard-light',
	'soft-light',
	'difference',
	'exclusion',
	'hue',
	'saturation',
	'color',
	'luminosity'
];

const DYNAMIC_EASINGS = ['fluid', 'soft', 'natural', 'linear', 'stop6', 'stop12'];
const HARMONY_MODES = ['analogous', 'complementary', 'split', 'triadic', 'tetradic', 'square'];
const HALO_PRESETS = ['chrome', 'prism', 'gold', 'opal', 'glacier', 'shatter'];
const HALO_SPECTRUMS = ['full', 'warm', 'cool', 'pearl'];
const HALO_FILTERS = ['none', 'ascii', 'dither'];
const INTRO_APPEAR_EASES = ['back.out(2.2)', 'back.out(1.6)', 'power3.out', 'power2.out'];
const INTRO_POP_EASES = ['back.out(2.6)', 'back.out(1.8)', 'power3.out', 'power2.out'];
const INTRO_SHRINK_EASES = ['back.in(1.7)', 'back.in(2.4)', 'power2.in', 'power3.in', 'elastic.in(1, 0.4)'];
const INTRO_FLIGHT_EASES = [
	'elastic.out(1, 0.62)',
	'elastic.out(1, 0.45)',
	'elastic.out(1, 0.8)',
	'back.out(1.8)',
	'power3.out'
];
const MOSAIC_ANIMATION_TYPES = ['heartbeat', 'assembly'];
const MOSAIC_CUT_TYPES = ['voronoi', 'grid', 'brick', 'triangles'];
const MOSAIC_COLOR_MODES = ['harmony', 'custom', 'theme'];
const MOSAIC_ORDERS = ['random', 'center', 'edges', 'bottom', 'top', 'left', 'right'];
const MOSAIC_EASES = [
	'elastic.out(1, 0.55)',
	'elastic.out(1, 0.65)',
	'elastic.out(1, 0.7)',
	'back.out(1.7)',
	'back.out(2.4)',
	'power2.out',
	'power3.out',
	'power4.out',
	'expo.out',
	'none'
];
const ELEMENT_TYPES = ['menu', 'heading', 'paragraph', 'link'];

const THEME_COLOR_KEYS = [
	'text_color',
	'background_color',
	'heading_color',
	'paragraph_color',
	'paragraph_shadow_color',
	'paragraph_shadow_color_mobile',
	'heading_shadow_color',
	'heading_shadow_color_mobile',
	'link_color',
	'link_hover_color',
	'link_underline',
	'footer_bg',
	'footer_color',
	'form_bg',
	'form_bg_mobile',
	'form_border_color',
	'form_border_color_mobile',
	'form_label_color',
	'form_label_color_mobile',
	'form_placeholder_color',
	'form_placeholder_color_mobile',
	'form_help_color',
	'form_help_color_mobile',
	'form_focus_color',
	'input_bg_mobile',
	'input_border_color_mobile',
	'input_text_color_mobile',
	'header_bg',
	'header_text_color',
	'logo_hover_color',
	'menu_color',
	'menu_hover_color',
	'menu_hover_bg',
	'menu_item_bg',
	'menu_disabled_color',
	'button_bg',
	'button_color',
	'button_hover_bg',
	'button_hover_color',
	'button_border_color',
	'button_hover_border_color',
	'input_bg',
	'input_border_color',
	'input_text_color',
	'scrollbar_color',
	'shop_title_color',
	'shop_price_color',
	'shop_desc_color',
	'shop_pagination_color',
	'shop_pagination_bg',
	'shop_pagination_active_color',
	'shop_pagination_active_bg',
	'shop_pagination_border_color',
	'product_title_color',
	'product_price_color',
	'product_description_color',
	'cart_title_color',
	'cart_price_color',
	'cart_separator_color',
	'cart_line_bg',
	'cart_list_bg',
	'cart_total_bg',
	'cart_notice_border_color',
	'cart_notice_bg',
	'cart_menu_color',
	'cart_menu_hover_color',
	'cart_menu_bg',
	'cart_menu_hover_bg',
	'cart_menu_badge_bg',
	'cart_menu_badge_color'
];

const THEME_NUMBER_KEYS = {
	site_fixed_width: [320, 2400],
	header_fixed_width: [180, 900],
	site_padding_x: [0, 400],
	site_padding_x_mobile: [0, 300],
	site_padding_top: [0, 400],
	site_padding_bottom: [0, 400],
	main_gap: [0, 600],
	header_padding_x: [0, 400],
	header_padding_y: [0, 400],
	logo_font_size: [0, 200],
	logo_weight: [100, 900],
	menu_width: [0, 700],
	menu_gap: [0, 200],
	menu_font_size: [0, 120],
	menu_font_weight: [100, 900],
	menu_letter_spacing: [-10, 30],
	menu_item_padding_x: [0, 100],
	menu_item_padding_y: [0, 100],
	menu_item_radius: [0, 100],
	body_font_size: [0, 60],
	body_line_height: [0, 3],
	body_font_weight: [100, 900],
	heading_weight: [0, 900],
	heading_letter_spacing: [-20, 40],
	h1_font_size: [0, 300],
	h2_font_size: [0, 200],
	h3_font_size: [0, 150],
	h4_font_size: [0, 150],
	h5_font_size: [0, 150],
	h6_font_size: [0, 150],
	paragraph_font_size: [0, 80],
	paragraph_line_height: [0, 3],
	paragraph_weight: [100, 900],
	paragraph_shadow_x: [-100, 100],
	paragraph_shadow_y: [-100, 100],
	paragraph_shadow_blur: [0, 120],
	paragraph_shadow_opacity: [0, 1],
	heading_shadow_x: [-100, 100],
	heading_shadow_y: [-100, 100],
	heading_shadow_blur: [0, 120],
	heading_shadow_opacity: [0, 1],
	footer_font_size: [0, 60],
	button_font_size: [0, 80],
	button_radius: [0, 200],
	button_transition: [0, 2000],
	image_height: [0, 2000],
	image_height_1col: [0, 2000],
	image_height_2col: [0, 2000],
	image_height_3col: [0, 2000],
	image_radius: [0, 300],
	objects_opacity: [0, 1],
	objects_scale: [0.1, 3],
	parallax_speed_1: [0, 0.95],
	parallax_speed_2: [0, 0.95],
	parallax_speed_3: [0, 0.95],
	parallax_speed_4: [0, 0.95],
	scrollbar_width_mobile: [0, 60],
	mobile_bar_height: [36, 160],
	mobile_bar_hide_duration: [0, 5000],
	mobile_bar_show_duration: [0, 5000],
	mobile_bar_hide_delay: [0, 2000],
	mobile_bar_show_delay: [0, 2000],
	form_field_gap: [0, 120],
	form_border_radius: [0, 100],
	form_field_border_width: [0, 12],
	form_field_radius: [0, 120],
	form_text_size: [0, 80],
	form_text_weight: [0, 900],
	form_text_line_height: [0, 3],
	form_text_letter_spacing: [-10, 30],
	form_placeholder_size: [0, 80],
	form_placeholder_weight: [0, 900],
	form_label_size: [8, 60],
	form_label_weight: [100, 900],
	form_label_letter_spacing: [-10, 30],
	rolly_ease: [0.02, 0.6],
	rolly_mouse_multiplier: [0.2, 4],
	rolly_touch_multiplier: [0.2, 4],
	rolly_parallax_heading: [-0.6, 0.6],
	rolly_parallax_paragraph: [-0.6, 0.6],
	rolly_parallax_image: [-0.6, 0.6],
	rolly_parallax_gallery: [-0.6, 0.6],
	rolly_parallax_list: [-0.6, 0.6],
	rolly_parallax_buttons: [-0.6, 0.6],
	brand_info_gap: [0, 200],
	scrollbar_width: [4, 40],
	scrollbar_hover_width: [4, 60],
	object_1_x: [-1000, 1000],
	object_1_y: [-1000, 1000],
	object_2_x: [-1000, 1000],
	object_2_y: [-1000, 1000],
	object_3_x: [-1000, 1000],
	object_3_y: [-1000, 1000],
	object_4_x: [-1000, 1000],
	object_4_y: [-1000, 1000],
	object_1_scale: [0.05, 5],
	object_2_scale: [0.05, 5],
	object_3_scale: [0.05, 5],
	object_4_scale: [0.05, 5],
	header_gap: [0, 200],
	content_gap: [0, 200],
	menu_columns: [1, 6],
	list_columns: [1, 6],
	gallery_columns: [1, 6],
	gallery_gap: [0, 80],
	shop_title_size: [0, 150],
	shop_title_weight: [100, 900],
	shop_title_line_height: [0, 3],
	shop_title_letter_spacing: [-10, 30],
	shop_price_size: [0, 150],
	shop_price_weight: [100, 900],
	shop_price_line_height: [0, 3],
	shop_price_letter_spacing: [-10, 30],
	shop_desc_size: [0, 150],
	shop_desc_weight: [100, 900],
	shop_desc_line_height: [0, 3],
	shop_desc_letter_spacing: [-10, 30],
	shop_image_radius: [0, 300],
	shop_grid_gap: [0, 120],
	shop_grid_columns: [1, 4],
	shop_products_per_page: [1, 100],
	shop_pagination_size: [0, 80],
	shop_pagination_weight: [100, 900],
	shop_pagination_gap: [0, 100],
	shop_pagination_radius: [0, 200],
	shop_pagination_border_width: [0, 20],
	product_title_size: [0, 200],
	product_title_weight: [100, 900],
	product_title_line_height: [0, 3],
	product_title_letter_spacing: [-10, 30],
	product_price_size: [0, 150],
	product_price_weight: [100, 900],
	product_price_line_height: [0, 3],
	product_price_letter_spacing: [-10, 30],
	product_description_size: [0, 200],
	product_description_weight: [100, 900],
	product_description_line_height: [0, 3],
	product_description_letter_spacing: [-10, 30],
	product_image_radius: [0, 300],
	product_image_size: [0, 800],
	product_columns_gap: [0, 300],
	cart_title_size: [0, 150],
	cart_title_weight: [100, 900],
	cart_title_line_height: [0, 3],
	cart_title_letter_spacing: [-10, 30],
	cart_price_size: [0, 150],
	cart_price_weight: [100, 900],
	cart_price_line_height: [0, 3],
	cart_price_letter_spacing: [-10, 30],
	cart_image_radius: [0, 300],
	cart_image_width: [24, 300],
	cart_image_height: [24, 300],
	cart_separator_width: [0, 10],
	cart_list_blur: [0, 60],
	cart_list_radius: [0, 100],
	cart_line_total_size: [0, 150],
	cart_line_total_weight: [100, 900],
	cart_remove_size: [8, 60],
	cart_qty_btn_size: [18, 80],
	cart_qty_btn_radius: [0, 100],
	cart_notice_border_width: [0, 20],
	cart_notice_font_size: [0, 80],
	cart_total_size: [0, 150],
	cart_total_weight: [100, 900],
	cart_total_radius: [0, 100],
	cart_menu_font_size: [0, 120],
	cart_menu_font_weight: [100, 900],
	cart_menu_line_height: [0, 3],
	cart_menu_letter_spacing: [-10, 30],
	cart_menu_radius: [0, 200],
	cart_menu_icon_size: [8, 80],
	cart_menu_badge_size: [12, 80],
	cart_menu_gap: [0, 80]
};

const JUSTIFY_VALUES = ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'];
const ALIGN_VALUES = ['flex-start', 'center', 'flex-end', 'stretch'];

// Paramètres de boîte [haut, droite, bas, gauche], bornes en px.
const THEME_BOX_KEYS = {
	site_padding: 400,
	site_padding_mobile: 300,
	header_padding: 400,
	brand_info_margin: 300,
	brand_info_padding: 400,
	menu_item_padding: 100,
	button_padding: 120,
	button_border_width: 20,
	paragraph_margin: 200,
	paragraph_padding: 200,
	heading_margin: 200,
	heading_padding: 200,
	faq_item_margin: 200,
	faq_item_padding: 200,
	form_padding: 200,
	form_margin: 200,
	form_border_width: 20,
	form_field_padding: 80,
	form_field_margin: 120,
	form_label_margin: 120,
	form_label_padding: 120,
	cart_menu_margin: 200,
	cart_menu_padding: 200,
	cart_list_padding: 100,
	cart_notice_padding: 200,
	cart_total_margin: 200,
	cart_total_padding: 100,
	shop_page_margin: 400,
	shop_page_padding: 400,
	shop_card_footer_margin: 400,
	shop_card_footer_padding: 400,
	shop_pagination_padding: 200,
	shop_pagination_margin: 300,
	shop_image_margin: 200,
	shop_image_padding: 200,
	product_content_margin: 400,
	product_content_padding: 400,
	product_image_margin: 300,
	product_image_padding: 300,
	cart_image_margin: 200,
	cart_image_padding: 200,
	product_title_margin: 300,
	product_title_padding: 300,
	product_price_margin: 300,
	product_price_padding: 300,
	product_description_margin: 300,
	product_description_padding: 300
};
for (let level = 1; level <= 6; level += 1) {
	THEME_BOX_KEYS[`h${level}_margin`] = 300;
	THEME_BOX_KEYS[`h${level}_padding`] = 300;
}

// Surcharges mobiles des paramètres numériques et de boîte : mêmes bornes que
// leur équivalent desktop, stockées sous la clé `<clé>_mobile`.
const MOBILE_NUMBER_BASES = [
	'logo_font_size',
	'menu_width',
	'menu_gap',
	'menu_font_size',
	'menu_item_radius',
	'body_font_size',
	'h1_font_size',
	'h2_font_size',
	'h3_font_size',
	'paragraph_font_size',
	'footer_font_size',
	'button_font_size',
	'button_radius',
	'image_height',
	'image_height_1col',
	'image_height_2col',
	'image_height_3col',
	'image_radius',
	'main_gap',
	'content_gap',
	'header_gap',
	'brand_info_gap',
	'gallery_gap',
	'objects_opacity',
	'objects_scale',
	'logo_weight',
	'menu_font_weight',
	'menu_letter_spacing',
	'menu_columns',
	'body_line_height',
	'body_font_weight',
	'heading_weight',
	'heading_letter_spacing',
	'paragraph_line_height',
	'paragraph_weight',
	'paragraph_shadow_x',
	'paragraph_shadow_y',
	'paragraph_shadow_blur',
	'paragraph_shadow_opacity',
	'heading_shadow_x',
	'heading_shadow_y',
	'heading_shadow_blur',
	'heading_shadow_opacity',
	'object_1_scale',
	'object_2_scale',
	'object_3_scale',
	'object_4_scale',
	'list_columns',
	'gallery_columns',
	'button_transition',
	'parallax_speed_1',
	'parallax_speed_2',
	'parallax_speed_3',
	'parallax_speed_4',
	'rolly_ease',
	'rolly_mouse_multiplier',
	'rolly_touch_multiplier',
	'form_field_gap',
	'form_border_radius',
	'form_field_border_width',
	'form_field_radius',
	'form_text_size',
	'form_text_weight',
	'form_text_line_height',
	'form_text_letter_spacing',
	'form_placeholder_size',
	'form_placeholder_weight',
	'form_label_size',
	'form_label_weight',
	'form_label_letter_spacing',
	'shop_title_size',
	'shop_title_weight',
	'shop_title_line_height',
	'shop_title_letter_spacing',
	'shop_price_size',
	'shop_price_weight',
	'shop_price_line_height',
	'shop_price_letter_spacing',
	'shop_desc_size',
	'shop_desc_weight',
	'shop_desc_line_height',
	'shop_desc_letter_spacing',
	'shop_image_radius',
	'shop_grid_gap',
	'shop_grid_columns',
	'shop_pagination_size',
	'shop_pagination_weight',
	'shop_pagination_gap',
	'shop_pagination_radius',
	'shop_pagination_border_width',
	'product_title_size',
	'product_title_weight',
	'product_title_line_height',
	'product_title_letter_spacing',
	'product_price_size',
	'product_price_weight',
	'product_price_line_height',
	'product_price_letter_spacing',
	'product_description_size',
	'product_description_weight',
	'product_description_line_height',
	'product_description_letter_spacing',
	'product_image_radius',
	'product_image_size',
	'product_columns_gap',
	'cart_title_size',
	'cart_title_weight',
	'cart_title_line_height',
	'cart_title_letter_spacing',
	'cart_price_size',
	'cart_price_weight',
	'cart_price_line_height',
	'cart_price_letter_spacing',
	'cart_image_radius',
	'cart_image_width',
	'cart_image_height',
	'cart_separator_width',
	'cart_list_blur',
	'cart_list_radius',
	'cart_line_total_size',
	'cart_line_total_weight',
	'cart_remove_size',
	'cart_qty_btn_size',
	'cart_qty_btn_radius',
	'cart_notice_border_width',
	'cart_notice_font_size',
	'cart_total_size',
	'cart_total_weight',
	'cart_total_radius',
	'cart_menu_font_size',
	'cart_menu_font_weight',
	'cart_menu_line_height',
	'cart_menu_letter_spacing',
	'cart_menu_radius',
	'cart_menu_icon_size',
	'cart_menu_badge_size',
	'cart_menu_gap'
];
// Paramètres typographiques propres à chaque niveau de titre H1 à H6 (bureau + mobile).
for (let level = 1; level <= 6; level += 1) {
	THEME_NUMBER_KEYS[`h${level}_weight`] = [0, 900];
	THEME_NUMBER_KEYS[`h${level}_letter_spacing`] = [-20, 40];
	THEME_NUMBER_KEYS[`h${level}_line_height`] = [0, 3];
	MOBILE_NUMBER_BASES.push(
		`h${level}_font_size`,
		`h${level}_weight`,
		`h${level}_letter_spacing`,
		`h${level}_line_height`
	);
}
const MOBILE_OBJECT_POSITION_BASES = [
	'object_1_x',
	'object_1_y',
	'object_2_x',
	'object_2_y',
	'object_3_x',
	'object_3_y',
	'object_4_x',
	'object_4_y'
];
const MOBILE_BOX_BASES = [
	'header_padding',
	'brand_info_margin',
	'brand_info_padding',
	'menu_item_padding',
	'button_padding',
	'button_border_width',
	'paragraph_margin',
	'paragraph_padding',
	'heading_margin',
	'heading_padding',
	'faq_item_margin',
	'faq_item_padding',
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
];
for (let level = 1; level <= 6; level += 1) {
	MOBILE_BOX_BASES.push(`h${level}_margin`, `h${level}_padding`);
}
for (const key of MOBILE_OBJECT_POSITION_BASES) {
	THEME_NUMBER_KEYS[`${key}_mobile`] = [-1000, 1000];
}
for (const key of MOBILE_NUMBER_BASES) {
	if (THEME_NUMBER_KEYS[key]) THEME_NUMBER_KEYS[`${key}_mobile`] = THEME_NUMBER_KEYS[key];
}
for (const key of MOBILE_BOX_BASES) {
	THEME_BOX_KEYS[`${key}_mobile`] = THEME_BOX_KEYS[key] || 400;
}

function cleanBox(value, min = 0, max = 500) {
	let arr = [0, 0, 0, 0];
	if (Array.isArray(value)) arr = value;
	else if (value && typeof value === 'object') arr = [value.top, value.right, value.bottom, value.left];
	else if (typeof value === 'number' || typeof value === 'string') {
		const num = Number(value);
		if (Number.isFinite(num)) arr = [num, num, num, num];
	}
	return [0, 1, 2, 3].map((index) => cleanNumber(arr[index], min, max, 0));
}

const THEME_ENUM_KEYS = {
	product_image_ratio: ['1 / 1', '4 / 3', '3 / 4', '16 / 9', '3 / 2', '2 / 3'],
	editor_outlines: ['hover', 'always', 'never'],
	site_width_mode: ['full', 'fixed'],
	header_width_mode: ['auto', 'fixed'],
	header_layout: ['grid', 'list', 'row'],
	header_justify: ['auto', ...JUSTIFY_VALUES],
	header_align: ['auto', ...ALIGN_VALUES],
	header_text_align: ['auto', 'left', 'center', 'right'],
	brand_info_align: ['auto', 'left', 'center', 'right'],
	menu_align: ['left', 'center', 'right'],
	menu_align_mobile: ['left', 'center', 'right'],
	menu_layout: ['list', 'row', 'grid'],
	menu_justify: ['auto', ...JUSTIFY_VALUES],
	list_layout: ['list', 'row', 'grid'],
	list_justify: ['auto', ...JUSTIFY_VALUES],
	list_align: ['auto', ...ALIGN_VALUES],
	buttons_justify: ['auto', ...JUSTIFY_VALUES],
	buttons_align: ['auto', ...ALIGN_VALUES],
	shop_pagination_justify: [...JUSTIFY_VALUES],
	shop_pagination_align: [...ALIGN_VALUES],
	gallery_layout: ['row', 'grid', 'list'],
	gallery_justify: ['auto', ...JUSTIFY_VALUES],
	gallery_align: ['auto', ...ALIGN_VALUES],
	heading_transform: ['none', 'uppercase', 'lowercase', 'capitalize'],
	button_transition_easing: [
		'ease',
		'ease-in-out',
		'linear',
		'cubic-bezier(0.16, 1, 0.3, 1)',
		'cubic-bezier(0.33, 1, 0.68, 1)'
	],
	mobile_bar_easing: [
		'ease',
		'ease-in-out',
		'linear',
		'cubic-bezier(0.16, 1, 0.3, 1)',
		'cubic-bezier(0.33, 1, 0.68, 1)',
		'cubic-bezier(0.22, 1, 0.36, 1)'
	]
};

const THEME_BOOL_KEYS = {
	mobile_bar_hide_fade: true,
	mobile_bar_hide_slide: true,
	mobile_bar_show_fade: true,
	mobile_bar_show_slide: true,
	form_show_labels: true,
	form_focus_random: false,
	shop_show_description: true,
	shop_show_add_button: true,
	product_show_background_objects: false,
	shop_show_background_objects: true
};
for (let level = 1; level <= 6; level += 1) {
	THEME_ENUM_KEYS[`h${level}_transform`] = ['', 'none', 'uppercase', 'lowercase', 'capitalize'];
}

const THEME_FONT_KEYS = ['font_display', 'font_body', 'font_accent'];

import { sanitizeEmailSettings } from '$lib/email-settings.js';
import { DEFAULT_FAQ_CTA, DEFAULT_FAQ_OUTRO } from '$lib/faq-defaults.js';

function sanitizeThemeBoxes(input, theme) {
	for (const [key, max] of Object.entries(THEME_BOX_KEYS)) {
		if (!(key in input)) continue;
		// Les paramètres de marges acceptent des valeurs négatives.
		const min = key.includes('margin') ? -400 : 0;
		theme[key] = cleanBox(input[key], min, max);
	}
}

function sanitizeState(state, isNormal = false, dynamicIds = []) {
	const out = {};
	if (isNormal) {
		out.animation_enabled = cleanBool(state.animation_enabled, true);
		const dynamic = cleanString(state.dynamic, 80).trim();
		out.dynamic = dynamic || dynamicIds[0] || 'fluid';
	}
	out.color = 'color' in state ? cleanColor(state.color, '') : '';
	out.background = 'background' in state ? cleanColor(state.background, '') : '';
	out.translate_x = cleanNumber(state.translate_x, -500, 500, 0);
	out.translate_y = cleanNumber(state.translate_y, -500, 500, 0);
	out.scale = cleanNumber(state.scale, 0.1, 5, 1);
	out.rotate = cleanNumber(state.rotate, -360, 360, 0);
	out.opacity = cleanNumber(state.opacity, 0, 1, 1);
	out.letter_spacing = cleanNumber(state.letter_spacing, -20, 100, 0);
	return out;
}

function sanitizeTheme(input) {
	const theme = {};
	for (const key of THEME_COLOR_KEYS) {
		if (key in input) theme[key] = cleanColor(input[key], '');
	}

	if (Array.isArray(input.theme_colors)) {
		const seen = new Set();
		const colors = [];
		for (let index = 0; index < input.theme_colors.length && colors.length < 40; index += 1) {
			const item = input.theme_colors[index];
			if (!item || typeof item !== 'object') continue;
			let id = cleanString(item.id, 60)
				.toLowerCase()
				.replace(/[^a-z0-9_-]+/g, '-')
				.replace(/^-+|-+$/g, '');
			if (!id) id = `perso-${index + 1}`;
			while (seen.has(id)) id = `${id}-${index + 1}`;
			seen.add(id);
			colors.push({
				id,
				name: cleanString(item.name, 80) || id,
				value: cleanColor(item.value, '#000000') || '#000000'
			});
		}
		if (colors.length) theme.theme_colors = colors;
	}

	const dynamics = [];
	if (Array.isArray(input.motion_dynamics)) {
		for (let index = 0; index < input.motion_dynamics.length && dynamics.length < 30; index += 1) {
			const item = input.motion_dynamics[index];
			if (!item || typeof item !== 'object') continue;
			const id = cleanString(item.id, 60) || `dyn-${index + 1}`;
			dynamics.push({
				id,
				name: cleanString(item.name, 80) || `Dynamique ${index + 1}`,
				duration: Math.round(cleanNumber(item.duration, 40, 6000, 500)),
				delay: Math.round(cleanNumber(item.delay, 0, 3000, 0)),
				stagger: Math.round(cleanNumber(item.stagger, 0, 2000, 80)),
				easing: DYNAMIC_EASINGS.includes(item.easing) ? item.easing : 'fluid'
			});
		}
		if (dynamics.length) theme.motion_dynamics = dynamics;
	}
	const dynamicIds = dynamics.map((item) => item.id);

	if (input.element_states && typeof input.element_states === 'object') {
		const states = {};
		for (const type of ELEMENT_TYPES) {
			const source = input.element_states[type];
			if (!source || typeof source !== 'object') continue;
			const normal = sanitizeState(source.normal && typeof source.normal === 'object' ? source.normal : {}, true, dynamicIds);
			if (!dynamicIds.includes(normal.dynamic) && !normal.dynamic) normal.dynamic = 'fluid';
			states[type] = {
				normal,
				hover: sanitizeState(source.hover && typeof source.hover === 'object' ? source.hover : {}, false)
			};
		}
		if (Object.keys(states).length) theme.element_states = states;
	}

	if (input.page_animation && typeof input.page_animation === 'object') {
		const pa = input.page_animation;
		theme.page_animation = {
			enabled: cleanBool(pa.enabled, true),
			dynamic: cleanString(pa.dynamic, 60) || 'fluid',
			header_duration: Math.round(cleanNumber(pa.header_duration, 100, 4000, 900)),
			header_stagger: Math.round(cleanNumber(pa.header_stagger, 0, 1000, 140)),
			content_duration: Math.round(cleanNumber(pa.content_duration, 40, 4000, 650)),
			content_stagger: Math.round(cleanNumber(pa.content_stagger, 0, 2000, 110)),
			background_delay: Math.round(cleanNumber(pa.background_delay, 0, 2000, 180)),
			background_stagger: Math.round(cleanNumber(pa.background_stagger, 0, 1000, 90)),
			exit_enabled: cleanBool(pa.exit_enabled, true),
			exit_duration: Math.round(cleanNumber(pa.exit_duration, 80, 3000, 420)),
			exit_stagger: Math.round(cleanNumber(pa.exit_stagger, 0, 600, 50))
		};
	}

	if (input.logo_animation && typeof input.logo_animation === 'object') {
		const la = input.logo_animation;
		theme.logo_animation = {
			hover_enabled: cleanBool(la.hover_enabled, true),
			links_enabled: cleanBool(la.links_enabled, true),
			links_amplitude_divisor: cleanNumber(la.links_amplitude_divisor, 1, 20, 2),
			mobile_continuous: cleanBool(la.mobile_continuous, true),
			mobile_auto_enabled: cleanBool(la.mobile_auto_enabled, true),
			mobile_auto_mode: la.mobile_auto_mode === 'regular' ? 'regular' : 'irregular',
			mobile_auto_interval: cleanNumber(la.mobile_auto_interval, 1, 300, 6),
			mobile_auto_interval_min: cleanNumber(la.mobile_auto_interval_min, 1, 300, 3),
			mobile_auto_interval_max: cleanNumber(la.mobile_auto_interval_max, 1, 300, 10),
			dynamic: cleanString(la.dynamic, 60) || 'fluid',
			colors_per_letter: Math.round(cleanNumber(la.colors_per_letter, 2, 12, 4)),
			harmony: HARMONY_MODES.includes(la.harmony) ? la.harmony : 'analogous',
			rotation_amplitude: cleanNumber(la.rotation_amplitude, 0, 360, 24),
			vertical_amplitude: cleanNumber(la.vertical_amplitude, 0, 200, 10),
			base_color: cleanColor(la.base_color, 'palette:logo-hover') || 'palette:logo-hover',
			auto_enabled: cleanBool(la.auto_enabled, false),
			auto_mode: la.auto_mode === 'irregular' ? 'irregular' : 'regular',
			auto_interval: cleanNumber(la.auto_interval, 1, 300, 6),
			auto_interval_min: cleanNumber(la.auto_interval_min, 1, 300, 3),
			auto_interval_max: cleanNumber(la.auto_interval_max, 1, 300, 10),
			h1_load_enabled: cleanBool(la.h1_load_enabled, true),
			h1_hover_enabled: cleanBool(la.h1_hover_enabled, true),
			active_color:
				cleanColor(la.active_color, 'palette:logo-hover') || 'palette:logo-hover',
			active_x: cleanNumber(la.active_x, -200, 200, 0),
			active_y: cleanNumber(la.active_y, -200, 200, 0),
			active_rotation: cleanNumber(la.active_rotation, -180, 180, 0)
		};
	}

	if (input.title_animation && typeof input.title_animation === 'object') {
		const ta = input.title_animation;
		const logo = theme.logo_animation || input.logo_animation || {};
		const core = (key, fallback) =>
			ta[key] !== undefined && ta[key] !== null && ta[key] !== ''
				? ta[key]
				: logo[key] !== undefined && logo[key] !== null && logo[key] !== ''
					? logo[key]
					: fallback;
		theme.title_animation = {
			load_enabled: cleanBool(
				ta.load_enabled,
				cleanBool(logo.h1_load_enabled, true)
			),
			hover_enabled: cleanBool(
				ta.hover_enabled,
				cleanBool(logo.h1_hover_enabled, true)
			),
			dynamic: cleanString(core('dynamic', 'fluid'), 60) || 'fluid',
			colors_per_letter: Math.round(cleanNumber(core('colors_per_letter', 4), 2, 12, 4)),
			harmony: HARMONY_MODES.includes(core('harmony')) ? core('harmony') : 'analogous',
			base_color:
				cleanColor(core('base_color', 'palette:logo-hover'), 'palette:logo-hover') ||
				'palette:logo-hover',
			rotation_amplitude: cleanNumber(core('rotation_amplitude', 24), 0, 360, 24),
			vertical_amplitude: cleanNumber(core('vertical_amplitude', 10), 0, 200, 10)
		};
	}

	if (input.intro_animation && typeof input.intro_animation === 'object') {
		const ia = input.intro_animation;
		// Le cœur visuel reprend les réglages de l'animation du logo s'ils ne
		// sont pas encore présents dans la section Intro (thèmes existants).
		const logo = theme.logo_animation || input.logo_animation || {};
		const core = (key, fallback) =>
			ia[key] !== undefined && ia[key] !== null && ia[key] !== ''
				? ia[key]
				: logo[key] !== undefined && logo[key] !== null && logo[key] !== ''
					? logo[key]
					: fallback;
		const n = (key, min, max, fallback) => cleanNumber(ia[key], min, max, fallback);
		const intro = {
			enabled: cleanBool(ia.enabled, true),
			background_color: cleanColor(ia.background_color, '#ffffff') || '#ffffff',
			logo_size: Math.round(n('logo_size', 20, 500, 140)),
			start_delay: Math.round(n('start_delay', 0, 3000, 0)),
			appear_duration: Math.round(n('appear_duration', 50, 2000, 420)),
			appear_stagger: Math.round(n('appear_stagger', 0, 300, 66)),
			appear_start_scale: n('appear_start_scale', 0.1, 1.5, 0.55),
			appear_start_y: Math.round(n('appear_start_y', 0, 200, 18)),
			appear_ease: INTRO_APPEAR_EASES.includes(ia.appear_ease)
				? ia.appear_ease
				: 'back.out(2.2)',
			color_duration: Math.round(n('color_duration', 50, 3000, 420)),
			settle_duration: Math.round(n('settle_duration', 0, 2000, 350)),
			colors_per_letter: Math.round(
				cleanNumber(core('colors_per_letter', 4), 2, 12, 4)
			),
			dynamic: cleanString(core('dynamic', 'fluid'), 60) || 'fluid',
			harmony: HARMONY_MODES.includes(core('harmony'))
				? core('harmony')
				: 'analogous',
			base_color:
				cleanColor(core('base_color', 'palette:logo-hover'), 'palette:logo-hover') ||
				'palette:logo-hover',
			rotation_amplitude: cleanNumber(core('rotation_amplitude', 24), 0, 360, 24),
			vertical_amplitude: cleanNumber(core('vertical_amplitude', 10), 0, 200, 10),
			desktop_hold_delay: Math.round(n('desktop_hold_delay', 0, 2000, 140)),
			desktop_pop_scale: n('desktop_pop_scale', 1, 2.5, 1.14),
			desktop_pop_duration: Math.round(n('desktop_pop_duration', 40, 1000, 200)),
			desktop_pop_stagger: Math.round(n('desktop_pop_stagger', 0, 200, 0)),
			desktop_pop_ease: INTRO_POP_EASES.includes(ia.desktop_pop_ease)
				? ia.desktop_pop_ease
				: 'back.out(2.6)',
			desktop_shrink_delay: Math.round(n('desktop_shrink_delay', 0, 2000, 0)),
			desktop_shrink_duration: Math.round(n('desktop_shrink_duration', 80, 3000, 600)),
			desktop_shrink_stagger: Math.round(n('desktop_shrink_stagger', 0, 200, 12)),
			desktop_shrink_ease: INTRO_SHRINK_EASES.includes(ia.desktop_shrink_ease)
				? ia.desktop_shrink_ease
				: 'back.in(1.7)',
			desktop_overlay_fade: Math.round(n('desktop_overlay_fade', 0, 2000, 160)),
			mobile_flight_delay: Math.round(n('mobile_flight_delay', 0, 2000, 100)),
			mobile_flight_duration: Math.round(n('mobile_flight_duration', 80, 3000, 840)),
			mobile_flight_stagger: Math.round(n('mobile_flight_stagger', 0, 300, 55)),
			mobile_flight_ease: INTRO_FLIGHT_EASES.includes(ia.mobile_flight_ease)
				? ia.mobile_flight_ease
				: 'elastic.out(1, 0.62)',
			mobile_overlay_fade: Math.round(n('mobile_overlay_fade', 0, 2000, 220)),
			mobile_flight_header_delay: Math.round(
				n('mobile_flight_header_delay', 0, 5000, 0)
			)
		};
		// Surcharges mobiles : conservées uniquement si elles sont définies, afin
		// que sans surcharge la valeur bureau reste utilisée (et suive ses edits).
		const mobileNumbers = {
			logo_size: [20, 500],
			start_delay: [0, 3000],
			appear_duration: [50, 2000],
			appear_stagger: [0, 300],
			appear_start_scale: [0.1, 1.5],
			appear_start_y: [0, 200],
			color_duration: [50, 3000],
			settle_duration: [0, 2000],
			colors_per_letter: [2, 12],
			rotation_amplitude: [0, 360],
			vertical_amplitude: [0, 200]
		};
		const integerKeys = new Set([
			'logo_size',
			'start_delay',
			'appear_duration',
			'appear_stagger',
			'appear_start_y',
			'color_duration',
			'settle_duration',
			'colors_per_letter'
		]);
		for (const [key, [min, max]] of Object.entries(mobileNumbers)) {
			const sourceKey = `${key}_mobile`;
			if (!(sourceKey in ia)) continue;
			const value = cleanNumber(ia[sourceKey], min, max, intro[key]);
			intro[sourceKey] = integerKeys.has(key) ? Math.round(value) : value;
		}
		theme.intro_animation = intro;
	}

	if (input.mosaic_logo_animation && typeof input.mosaic_logo_animation === 'object') {
		const m = input.mosaic_logo_animation;
		const num = (key, min, max, fallback) => cleanNumber(m[key], min, max, fallback);
		const color = (key, fallback) => cleanColor(m[key], fallback) || fallback;
		theme.mosaic_logo_animation = {
			background_color: color('background_color', '#f4efe7'),
			logo_size: Math.round(num('logo_size', 60, 1200, 340)),
			logo_size_mobile: Math.round(num('logo_size_mobile', 30, 800, 170)),
			cut_type: MOSAIC_CUT_TYPES.includes(m.cut_type) ? m.cut_type : 'voronoi',
			piece_count: Math.round(num('piece_count', 8, 240, 90)),
			voronoi_jitter: num('voronoi_jitter', 0, 0.95, 0.42),
			piece_gap: num('piece_gap', 0, 0.6, 0.06),
			seed: Math.round(num('seed', 1, 999999, 7)),
			color_mode: MOSAIC_COLOR_MODES.includes(m.color_mode) ? m.color_mode : 'harmony',
			base_color: color('base_color', 'palette:logo-hover'),
			harmony: HARMONY_MODES.includes(m.harmony) ? m.harmony : 'analogous',
			color_count: Math.round(num('color_count', 2, 12, 6)),
			custom_color_1: color('custom_color_1', '#e4572e'),
			custom_color_2: color('custom_color_2', '#f3a712'),
			custom_color_3: color('custom_color_3', '#2a9d8f'),
			custom_color_4: color('custom_color_4', '#264653'),
			animation_type: MOSAIC_ANIMATION_TYPES.includes(m.animation_type)
				? m.animation_type
				: 'heartbeat',
			start_delay: Math.round(num('start_delay', 0, 5000, 250)),
			heartbeat_beats: Math.round(num('heartbeat_beats', 1, 10, 1)),
			explode_duration: Math.round(num('explode_duration', 80, 5000, 750)),
			explode_ease: MOSAIC_EASES.includes(m.explode_ease)
				? m.explode_ease
				: 'elastic.out(1, 0.55)',
			heartbeat_hold: Math.round(num('heartbeat_hold', 0, 5000, 180)),
			heartbeat_return_duration: Math.round(
				num('heartbeat_return_duration', 80, 5000, 900)
			),
			heartbeat_return_ease: MOSAIC_EASES.includes(m.heartbeat_return_ease)
				? m.heartbeat_return_ease
				: 'elastic.out(1, 0.65)',
			assemble_duration: Math.round(num('assemble_duration', 80, 5000, 900)),
			assemble_stagger: Math.round(num('assemble_stagger', 0, 300, 18)),
			assemble_ease: MOSAIC_EASES.includes(m.assemble_ease) ? m.assemble_ease : 'back.out(1.7)',
			assemble_order: MOSAIC_ORDERS.includes(m.assemble_order) ? m.assemble_order : 'random',
			scatter_distance: Math.round(num('scatter_distance', 0, 2000, 220)),
			scatter_rotation: Math.round(num('scatter_rotation', 0, 360, 45)),
			scatter_scale: num('scatter_scale', 0.05, 2, 0.35),
			start_opacity: num('start_opacity', 0, 1, 0),
			hover_enabled: cleanBool(m.hover_enabled, true),
			hover_radius: Math.round(num('hover_radius', 10, 800, 130)),
			hover_distance: Math.round(num('hover_distance', 0, 300, 26)),
			hover_rotation: Math.round(num('hover_rotation', 0, 180, 12)),
			hover_scale: num('hover_scale', 0.5, 2, 1.06),
			hover_duration: Math.round(num('hover_duration', 40, 3000, 450))
		};
	}

	if (input.image_halo && typeof input.image_halo === 'object') {
		const h = input.image_halo;
		theme.image_halo = {
			enabled: cleanBool(h.enabled, true),
			blend_mode: BLEND_MODES.includes(h.blend_mode) ? h.blend_mode : 'overlay',
			preset: HALO_PRESETS.includes(h.preset) ? h.preset : 'chrome',
			color: cleanColor(h.color, 'palette:halo-base') || 'palette:halo-base',
			metal_color: cleanColor(h.metal_color, 'palette:halo-metal') || 'palette:halo-metal',
			spectrum: HALO_SPECTRUMS.includes(h.spectrum) ? h.spectrum : 'full',
			tile_size: cleanNumber(h.tile_size, 0.2, 6, 1),
			gap: cleanNumber(h.gap, 0, 0.6, 0.08),
			roundness: cleanNumber(h.roundness, 0, 1, 0.15),
			bevel: cleanNumber(h.bevel, 0, 1, 0.35),
			rotation: cleanNumber(h.rotation, -180, 180, 0),
			scatter: cleanNumber(h.scatter, 0, 1, 0.3),
			tilt: cleanNumber(h.tilt, 0, 2, 0.35),
			swirl: cleanNumber(h.swirl, 0, 5, 1),
			ripple: cleanNumber(h.ripple, 0, 3, 0.6),
			bands: cleanNumber(h.bands, 0.3, 3, 1.3),
			softness: cleanNumber(h.softness, 0, 1, 0.5),
			intensity: cleanNumber(h.intensity, 0, 4, 1.25),
			saturation: cleanNumber(h.saturation, 0, 1.5, 0.1),
			glitter: cleanNumber(h.glitter, 0, 1, 0.85),
			sheen: cleanNumber(h.sheen, 0, 2, 0.8),
			grain: cleanNumber(h.grain, 0, 1, 0.08),
			speed: cleanNumber(h.speed, 0, 5, 0.5),
			variation: cleanNumber(h.variation, 0, 1000, 0),
			filter: HALO_FILTERS.includes(h.filter) ? h.filter : 'none',
			filter_size: cleanNumber(h.filter_size, 0.5, 4, 1),
			fade: cleanNumber(h.fade, 0, 1, 0),
			opacity: cleanNumber(h.opacity, 0, 1, 0.9),
			intro: cleanBool(h.intro, true),
			mouse_interaction: cleanBool(h.mouse_interaction, true),
			mouse_strength: cleanNumber(h.mouse_strength, 0, 3, 1),
			mouse_radius: cleanNumber(h.mouse_radius, 0.05, 1, 0.25),
			flip_on_click: cleanBool(h.flip_on_click, true),
			light_mode: cleanBool(h.light_mode, false),
			paused: cleanBool(h.paused, false),
			dpr: cleanNumber(h.dpr, 0.5, 2, 1.5),
			fade_duration: Math.round(cleanNumber(h.fade_duration, 0, 3000, 350))
		};
	}
	for (const [key, [min, max]] of Object.entries(THEME_NUMBER_KEYS)) {
		if (!(key in input)) continue;
		const num = Number(input[key]);
		if (!Number.isFinite(num)) continue;
		theme[key] = Math.max(min, Math.min(max, num));
	}
	for (const [key, allowed] of Object.entries(THEME_ENUM_KEYS)) {
		if (allowed.includes(input[key])) theme[key] = input[key];
	}
	for (const [key, fallback] of Object.entries(THEME_BOOL_KEYS)) {
		if (!(key in input)) continue;
		theme[key] = cleanBool(input[key], fallback);
	}
	if ('radius' in input) {
		const radius = cleanString(input.radius, 40).trim();
		if (radius && (/^\d+(\.\d+)?(px|rem|em|%)$/i.test(radius) || radius === '0')) theme.radius = radius;
	}
	for (const key of THEME_FONT_KEYS) {
		if (!(key in input)) continue;
		const value = cleanString(input[key], 120).trim();
		if (/^[a-z]+:[a-z0-9 .'-]+$/i.test(value)) theme[key] = value;
	}
	sanitizeThemeBoxes(input, theme);
	return theme;
}

function cleanImage(image) {
	if (!image || typeof image !== 'object') return null;
	return {
		src: cleanUrl(image.src, ''),
		alt: cleanString(image.alt, 300)
	};
}

function cleanStrings(list, maxItems = 100) {
	if (!Array.isArray(list)) return [];
	return list.slice(0, maxItems).map((item) => cleanString(item, 5000));
}

function cleanImages(list, maxItems = 40) {
	if (!Array.isArray(list)) return [];
	return list
		.slice(0, maxItems)
		.map(cleanImage)
		.filter((image) => image && image.src);
}

function cleanBlock(block) {
	if (!block || typeof block !== 'object') return null;
	const type = cleanString(block.type, 40);
	const base = { id: cleanString(block.id, 80) || `${type}-${Math.random().toString(36).slice(2, 8)}`, type };

	switch (type) {
		case 'section':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				paragraphs: cleanStrings(block.paragraphs),
				images: cleanImages(block.images),
				image_layout: block.image_layout === 'duo' ? 'duo' : ''
			};
		case 'faq':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				items: (Array.isArray(block.items) ? block.items : []).slice(0, 100).map((item) => ({
					question: cleanString(item?.question, 1000),
					answer: cleanString(item?.answer, 5000)
				})),
				outro: block.outro === undefined ? DEFAULT_FAQ_OUTRO : cleanString(block.outro, 2000),
				cta:
					block.cta === undefined
						? { ...DEFAULT_FAQ_CTA }
						: block.cta && typeof block.cta === 'object'
							? {
									label: cleanString(block.cta.label, 120),
									href: cleanUrl(block.cta.href, '#')
								}
							: null
			};
		case 'list':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				className: cleanString(block.className, 120),
				items: cleanStrings(block.items, 100),
				cta:
					block.cta && typeof block.cta === 'object'
						? {
								label: cleanString(block.cta.label, 120),
								href: cleanUrl(block.cta.href, '#')
							}
						: null
			};
		case 'gallery':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				images: cleanImages(block.images, 60),
				cta:
					block.cta && typeof block.cta === 'object'
						? {
								label: cleanString(block.cta.label, 120),
								href: cleanUrl(block.cta.href, '#')
							}
						: null
			};
		case 'slideshow':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				gallery_id: cleanString(block.gallery_id, 80)
			};
		case 'profile':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				paragraphs: cleanStrings(block.paragraphs),
				images: cleanImages(block.images),
				subsections: (Array.isArray(block.subsections) ? block.subsections : [])
					.slice(0, 30)
					.map((sub) => ({
						heading: cleanString(sub?.heading, 300),
						paragraphs: cleanStrings(sub?.paragraphs)
					}))
			};
		case 'contact':
			return {
				...base,
				text: cleanString(block.text, 3000),
				show_booking: block.show_booking !== false
			};
		case 'reservation':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				text: cleanString(block.text, 3000),
				note: cleanString(block.note, 3000)
			};
		case 'achievements':
			return {
				...base,
				heading: cleanString(block.heading, 300),
				text: cleanString(block.text, 3000)
			};
		default:
			return null;
	}
}

export function sanitizeDoc(doc) {
	if (!doc || typeof doc !== 'object') throw new Error('Document invalide.');
	const out = {
		title: cleanString(doc.title, 300),
		blocks: (Array.isArray(doc.blocks) ? doc.blocks : []).slice(0, 80).map(cleanBlock).filter(Boolean)
	};
	if (doc.seo && typeof doc.seo === 'object') {
		out.seo = {
			title: cleanString(doc.seo.title, 200),
			description: cleanString(doc.seo.description, 500),
			og_image: cleanUrl(doc.seo.og_image, ''),
			robots: doc.seo.robots === 'noindex' ? 'noindex' : 'index'
		};
	}
	return out;
}

export function sanitizeSite(site) {
	if (!site || typeof site !== 'object') return null;
	const out = {};

	if (site.identity && typeof site.identity === 'object') {
		const identity = {};
		for (const [key, value] of Object.entries(site.identity)) {
			if (!/^[a-z0-9_]+$/i.test(key)) continue;
			if (key.endsWith('_href')) identity[key] = cleanUrl(value, '/');
			else identity[key] = cleanString(value, 1000);
		}
		out.identity = identity;
	}

	if (site.theme && typeof site.theme === 'object') {
		out.theme = sanitizeTheme(site.theme);
	}

	if (Array.isArray(site.navigation)) {
		out.navigation = site.navigation.slice(0, 20).map((item) => ({
			label: cleanString(item?.label, 120),
			href: cleanUrl(item?.href, '#'),
			disabled: cleanBool(item?.disabled, false),
			hidden: cleanBool(item?.hidden, false)
		}));
	}

	if (site.reservation && typeof site.reservation === 'object') {
		out.reservation = {
			intro: cleanString(site.reservation.intro, 3000),
			note: cleanString(site.reservation.note, 3000),
			max_participants: Math.max(
				1,
				Math.min(20, Math.floor(Number(site.reservation.max_participants) || 5))
			)
		};
	}

	if (site.payment && typeof site.payment === 'object') {
		const p = site.payment;
		const price = Math.round(Number(p.price_cents));
		const refundDays = Math.floor(Number(p.refund_days));
		const giftRefundDays = Math.floor(Number(p.gift_refund_days));
		const sanitizeProducts = (raw) => {
			const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
			const map = {};
			for (const [key, item] of Object.entries(source).slice(0, 200)) {
				const id = cleanString(key, 80);
				if (!id || !item || typeof item !== 'object') continue;
				const productId = cleanString(item.product_id, 200);
				const priceId = cleanString(item.price_id, 200);
				if (!productId && !priceId) continue;
				const priceCents = Math.round(Number(item.price_cents) || 0);
				map[id] = {
					product_id: productId,
					price_id: priceId,
					price_cents: Number.isFinite(priceCents) && priceCents > 0 ? priceCents : 0,
					synced_at: cleanString(item.synced_at, 80)
				};
			}
			return map;
		};
		out.payment = {
			price_cents: Number.isFinite(price) ? Math.max(100, Math.min(1000000, price)) : 2800,
			currency: 'eur',
			refund_days: Number.isFinite(refundDays) ? Math.max(0, Math.min(365, refundDays)) : 7,
			gift_refund_days: Number.isFinite(giftRefundDays)
				? Math.max(0, Math.min(365, giftRefundDays))
				: 14,
			product_course_id: cleanString(p.product_course_id, 200),
			product_gift_id: cleanString(p.product_gift_id, 200),
			course_products: sanitizeProducts(p.course_products),
			slot_products: sanitizeProducts(p.slot_products)
		};
	}

	if (site.seo && typeof site.seo === 'object') {
		const s = site.seo;
		out.seo = {
			site_name: cleanString(s.site_name, 160),
			title_template: cleanString(s.title_template, 200),
			default_title: cleanString(s.default_title, 200),
			description: cleanString(s.description, 1000),
			keywords: cleanString(s.keywords, 1000),
			canonical_base: cleanBaseUrl(s.canonical_base, ''),
			og_image: cleanUrl(s.og_image, ''),
			twitter_handle: cleanString(s.twitter_handle, 80),
			robots_index: cleanBool(s.robots_index, true),
			google_verification: cleanString(s.google_verification, 200),
			bing_verification: cleanString(s.bing_verification, 200),
			gtm_id: cleanString(s.gtm_id, 60),
			theme_color: cleanColor(s.theme_color, 'palette:background') || 'palette:background',
			business_type: cleanString(s.business_type, 80),
			price_range: cleanString(s.price_range, 60),
			street_address: cleanString(s.street_address, 200),
			postal_code: cleanString(s.postal_code, 30),
			city: cleanString(s.city, 120),
			region: cleanString(s.region, 120),
			country: cleanString(s.country, 10),
			opening_hours: cleanString(s.opening_hours, 300),
			same_as: cleanString(s.same_as, 1000),
			locale: cleanString(s.locale, 20),
			author: cleanString(s.author, 120)
		};
	}

	if (site.emails && typeof site.emails === 'object') {
		out.emails = sanitizeEmailSettings(site.emails);
	}

	if (site.achievements && typeof site.achievements === 'object') {
		out.achievements = normalizeAchievements(site.achievements);
	}

	return out;
}
