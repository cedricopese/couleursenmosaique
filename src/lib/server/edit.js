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

function cleanColor(value, fallback = '#000000') {
	const str = cleanString(value, 80).trim();
	if (!str) return '';
	if (/^#[0-9a-f]{3,8}$/i.test(str)) return str;
	if (/^(rgb|hsl)a?\([\d\s.,%/+-]+\)$/i.test(str)) return str;
	if (/^[a-z]{3,20}$/i.test(str)) return str;
	return fallback;
}

const THEME_COLOR_KEYS = [
	'text_color',
	'background_color',
	'heading_color',
	'paragraph_color',
	'link_color',
	'link_hover_color',
	'link_underline',
	'footer_bg',
	'footer_color',
	'form_bg',
	'header_bg',
	'header_text_color',
	'logo_hover_color',
	'menu_color',
	'menu_hover_color',
	'menu_hover_bg',
	'menu_item_bg',
	'button_bg',
	'button_color',
	'button_hover_bg',
	'button_hover_color',
	'button_border_color',
	'button_hover_border_color',
	'input_bg',
	'input_border_color',
	'input_text_color',
	'scrollbar_color'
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
	paragraph_font_size: [0, 80],
	paragraph_line_height: [0, 3],
	paragraph_weight: [100, 900],
	footer_font_size: [0, 60],
	button_font_size: [0, 80],
	button_padding_x: [0, 120],
	button_padding_y: [0, 120],
	button_border_width: [0, 20],
	button_transition: [0, 2000],
	image_radius: [0, 300],
	objects_opacity: [0, 1],
	objects_scale: [0.1, 3],
	parallax_speed_1: [0, 0.95],
	parallax_speed_2: [0, 0.95],
	parallax_speed_3: [0, 0.95],
	parallax_speed_4: [0, 0.95],
	rolly_ease: [0.02, 0.6],
	rolly_mouse_multiplier: [0.2, 4],
	rolly_touch_multiplier: [0.2, 4],
	scrollbar_width: [4, 40],
	scrollbar_hover_width: [4, 60]
};

const THEME_ENUM_KEYS = {
	site_width_mode: ['full', 'fixed'],
	header_width_mode: ['auto', 'fixed'],
	menu_align: ['left', 'center', 'right'],
	menu_align_mobile: ['left', 'center', 'right'],
	heading_transform: ['none', 'uppercase', 'lowercase', 'capitalize'],
	button_transition_easing: [
		'ease',
		'ease-in-out',
		'linear',
		'cubic-bezier(0.16, 1, 0.3, 1)',
		'cubic-bezier(0.33, 1, 0.68, 1)'
	]
};

const THEME_FONT_KEYS = ['font_display', 'font_body', 'font_accent'];

function sanitizeTheme(input) {
	const theme = {};
	for (const key of THEME_COLOR_KEYS) {
		if (key in input) theme[key] = cleanColor(input[key], '');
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
	if ('radius' in input) {
		const radius = cleanString(input.radius, 40).trim();
		if (radius && (/^\d+(\.\d+)?(px|rem|em|%)$/i.test(radius) || radius === '0')) theme.radius = radius;
	}
	for (const key of THEME_FONT_KEYS) {
		if (!(key in input)) continue;
		const value = cleanString(input[key], 120).trim();
		if (/^[a-z]+:[a-z0-9 .'-]+$/i.test(value)) theme[key] = value;
	}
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
				}))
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
				images: cleanImages(block.images, 60)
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
		default:
			return null;
	}
}

export function sanitizeDoc(doc) {
	if (!doc || typeof doc !== 'object') throw new Error('Document invalide.');
	return {
		title: cleanString(doc.title, 300),
		blocks: (Array.isArray(doc.blocks) ? doc.blocks : []).slice(0, 80).map(cleanBlock).filter(Boolean)
	};
}

export function sanitizeSite(site) {
	if (!site || typeof site !== 'object') return null;
	const out = {};

	if (site.identity && typeof site.identity === 'object') {
		const identity = {};
		for (const [key, value] of Object.entries(site.identity)) {
			if (!/^[a-z_]+$/i.test(key)) continue;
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
			href: cleanUrl(item?.href, '#')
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

	return out;
}
