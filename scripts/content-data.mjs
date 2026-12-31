import { DEFAULT_EMAIL_SETTINGS } from '../src/lib/email-settings.js';
import { DEFAULT_CATALOG } from '../src/lib/catalog.js';
import { DEFAULT_ACHIEVEMENTS } from '../src/lib/achievements.js';
import { DEFAULT_FAQ_CTA, DEFAULT_FAQ_OUTRO } from '../src/lib/faq-defaults.js';

export const SLOTS = DEFAULT_CATALOG.slots.map((slot) => ({
	value: slot.id,
	label: slot.label
}));

export const COURSES = DEFAULT_CATALOG.courses.map((course) => course.label);

export const FAQ_ITEMS = [
	{
		question: 'Quel matériel faut-il que j’apporte?',
		answer: 'Rien, tout est inclus : support en bois, tesselles de diverses couleurs, pince à couper, colle, etc.'
	},
	{
		question: 'À partir de quel âge les enfants peuvent-ils participer à un atelier de mosaïque?',
		answer: 'À partir de 7 ans pour qu’ils puissent s’initier à la découpe des tesselles.'
	},
	{
		question: 'Combien de personnes peuvent participer à un atelier de mosaïque?',
		answer: 'Nous pouvons accueillir un maximum de 5 personnes par atelier.'
	},
	{
		question: 'Est-ce que je peux repartir de l’atelier avec ma création?',
		answer: 'Oui, une fois les joints faits, votre création est disponible quelques jours plus tard.'
	},
	{
		question: 'Est-ce que je peux créer un motif de mon choix?',
		answer: 'Oui, dans la mesure où votre motif est réalisable durant le temps de l’atelier de 2h30.'
	}
];

export const DEFAULT_SITE_DATA = {
	identity: {
		logo_line1: 'Couleurs',
		logo_line2: 'En Mosaïque',
		tagline: 'Atelier de mosaïque sur Lille',
		author_prefix: 'par',
		author_name: 'Florence Sagnard',
		author_href: '/florence-sagnard',
		address_line1: '103 rue Pasteur,',
		address_line2: '59110 La Madeleine',
		phone_label: 'Réservation au :',
		phone: '06 52 24 15 73',
		phone_href: 'tel:+33652241573',
		email: 'contact@couleursenmosaique.fr',
		footer_copyright: '© 2026 Couleurs En Mosaïque',
		footer_activity: 'Ateliers de mosaïque sur Lille par',
		footer_address: '103 rue Pasteur, 59110 La Madeleine',
		footer_phone: 'Réservation au 06 52 24 15 73',
		footer_credit_prefix: 'Réalisation agence',
		footer_credit_name: 'Attractives',
		footer_credit_href: 'https://attractives.fr',
		footer_legal_label: 'Mentions légales',
		footer_legal_href: '/mentions-legales',
		page_title: 'Atelier de mosaïque'
	},
	theme: {
		// Palette de couleurs du thème (référencée par palette:<id>)
		theme_colors: [
			{ id: 'text', name: 'Texte', value: '#000000' },
			{ id: 'background', name: 'Fond', value: '#ffffff' },
			{ id: 'heading', name: 'Titres', value: '#000000' },
			{ id: 'link', name: 'Liens', value: '#000000' },
			{ id: 'button', name: 'Bouton', value: '#32373c' },
			{ id: 'button-text', name: 'Texte bouton', value: '#ffffff' },
			{ id: 'hover', name: 'Survol', value: '#ffa500' },
			{ id: 'logo-hover', name: 'Logo survol', value: '#96f021' },
			{ id: 'input-bg', name: 'Fond champs', value: '#ffffff' },
			{ id: 'input-border', name: 'Bordure champs', value: '#eeeeee' },
			{ id: 'input-text', name: 'Texte champs', value: '#777777' },
			{ id: 'scrollbar', name: 'Scrollbar', value: '#32373c' },
			{ id: 'halo-base', name: 'Halo Mosaic — base', value: '#14110e' },
			{ id: 'halo-metal', name: 'Halo Mosaic — métal', value: '#e8ebf1' }
		],
		// Couleurs générales (références à la palette ou couleur personnalisée)
		text_color: 'palette:text',
		background_color: 'palette:background',
		heading_color: 'palette:heading',
		paragraph_color: '',
		link_color: 'palette:link',
		link_hover_color: '',
		link_underline: 'palette:link',
		footer_bg: '',
		footer_color: '',
		form_bg: '',
		// Mise en page générale
		site_width_mode: 'full',
		site_fixed_width: 800,
		// [haut, droite, bas, gauche] — 0 partout = valeurs automatiques d'origine
		site_padding: [0, 0, 0, 0],
		site_padding_mobile: [0, 0, 0, 0],
		main_gap: 0,
		content_gap: 0,
		// Pages de la boutique : marges extérieures / intérieures paramétrables
		shop_page_margin: [8, 0, 8, 0],
		shop_page_padding: [32, 32, 32, 32],
		product_content_margin: [0, 0, 0, 0],
		product_content_padding: [0, 0, 0, 0],
		product_columns_gap: 28,
		shop_products_per_page: 12,
		shop_show_description: true,
		shop_show_add_button: true,
		shop_card_footer_margin: [0, 0, 0, 0],
		shop_card_footer_padding: [4, 0, 0, 0],
		// Répartition des listes et galeries
		list_layout: 'list',
		list_columns: 2,
		list_justify: 'auto',
		list_align: 'auto',
		buttons_justify: 'auto',
		buttons_align: 'auto',
		gallery_layout: 'row',
		gallery_columns: 2,
		gallery_justify: 'auto',
		gallery_align: 'auto',
		gallery_gap: 0,
		// En-tête et menu
		header_width_mode: 'auto',
		header_fixed_width: 360,
		header_padding: [0, 0, 0, 0],
		header_layout: 'grid',
		header_justify: 'auto',
		header_align: 'auto',
		header_text_align: 'auto',
		header_gap: 0,
		header_bg: '',
		header_text_color: '',
		logo_font_size: 0,
		logo_weight: 800,
		logo_hover_color: 'palette:logo-hover',
		menu_width: 0,
		menu_gap: 0,
		menu_font_size: 0,
		menu_font_weight: 700,
		menu_letter_spacing: 0,
		menu_align: 'left',
		menu_align_mobile: 'center',
		menu_layout: 'list',
		menu_columns: 2,
		menu_justify: 'auto',
		menu_color: '',
		menu_hover_color: '',
		menu_hover_bg: '',
		menu_item_bg: '',
		menu_disabled_color: '#9ca3af',
		menu_item_padding: [0, 0, 0, 0],
		menu_item_radius: 0,
		// Identité de l'atelier (bloc sous le logo : accroche, auteure, adresse, téléphone)
		brand_info_align: 'auto',
		brand_info_gap: 0,
		brand_info_margin: [0, 0, 0, 0],
		brand_info_padding: [0, 0, 0, 0],
		// Barre mobile compacte (logo + hamburger) : masquage / réapparition au scroll
		mobile_bar_hide_duration: 700,
		mobile_bar_show_duration: 600,
		mobile_bar_hide_delay: 0,
		mobile_bar_show_delay: 0,
		mobile_bar_easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
		// Typographie
		font_display: 'google:Poppins',
		font_body: 'google:Poppins',
		font_accent: 'google:Poppins',
		body_font_size: 0,
		body_line_height: 0,
		body_font_weight: 400,
		heading_weight: 0,
		heading_letter_spacing: 0,
		heading_transform: 'none',
		h1_font_size: 0,
		h2_font_size: 0,
		h3_font_size: 0,
		paragraph_font_size: 0,
		paragraph_line_height: 0,
		paragraph_weight: 400,
		footer_font_size: 0,
		// Espacements des éléments [haut, droite, bas, gauche] (0 = valeurs d'origine)
		paragraph_margin: [0, 0, 0, 0],
		paragraph_padding: [0, 0, 0, 0],
		heading_margin: [0, 0, 0, 0],
		heading_padding: [0, 0, 0, 0],
		faq_item_margin: [0, 0, 0, 0],
		faq_item_padding: [0, 0, 0, 0],
		// Boutons, images, formulaires
		button_bg: 'palette:button',
		button_color: 'palette:button-text',
		button_hover_bg: 'palette:hover',
		button_hover_color: 'palette:button-text',
		button_border_width: [0, 0, 0, 0],
		button_border_color: 'palette:button',
		button_hover_border_color: 'palette:hover',
		button_transition: 250,
		button_transition_easing: 'ease',
		button_font_size: 0,
		button_padding: [0, 0, 0, 0],
		radius: '8px',
		button_radius: 8,
		image_radius: 0,
		input_bg: 'palette:input-bg',
		input_border_color: 'palette:input-border',
		input_text_color: 'palette:input-text',
		// Objets décoratifs et parallaxe
		objects_opacity: 1,
		objects_opacity_mobile: 0.3,
		objects_scale: 1,
		object_1_x: 0,
		object_1_y: 0,
		object_2_x: 0,
		object_2_y: 0,
		object_3_x: 0,
		object_3_y: 0,
		object_4_x: 0,
		object_4_y: 0,
		parallax_speed_1: 0.18,
		parallax_speed_2: 0.34,
		parallax_speed_3: 0.1,
		parallax_speed_4: 0.26,
		// Scroll Rolly
		rolly_ease: 0.12,
		rolly_mouse_multiplier: 1,
		rolly_touch_multiplier: 1.7,
		// Décalage parallaxe des éléments du contenu (0 = normal, positif = plus lent, négatif = plus rapide)
		rolly_parallax_heading: 0,
		rolly_parallax_paragraph: 0,
		rolly_parallax_image: 0,
		rolly_parallax_gallery: 0,
		rolly_parallax_list: 0,
		rolly_parallax_buttons: 0,
		scrollbar_width: 12,
		scrollbar_width_mobile: 2,
		scrollbar_hover_width: 20,
		scrollbar_color: 'palette:scrollbar',
		// Dynamiques d'animations (durée, délai, stagger, easing)
		motion_dynamics: [
			{ id: 'fluid', name: 'Fluide', duration: 650, delay: 0, stagger: 110, easing: 'fluid' },
			{ id: 'soft', name: 'Doux', duration: 480, delay: 0, stagger: 80, easing: 'soft' },
			{ id: 'natural', name: 'Naturel', duration: 560, delay: 40, stagger: 95, easing: 'natural' },
			{ id: 'stop', name: 'Stop motion', duration: 720, delay: 0, stagger: 140, easing: 'stop6' }
		],
		// États normal / survol des éléments (menu, titres, paragraphes, liens, boutons)
		element_states: {
			menu: {
				normal: { animation_enabled: true, dynamic: 'fluid', color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 },
				hover: { color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 }
			},
			heading: {
				normal: { animation_enabled: true, dynamic: 'fluid', color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 },
				hover: { color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 }
			},
			paragraph: {
				normal: { animation_enabled: true, dynamic: 'fluid', color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 },
				hover: { color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 }
			},
			link: {
				normal: { animation_enabled: true, dynamic: 'fluid', color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 },
				hover: { color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 }
			}
		},
		// Animation d'entrée de page
		page_animation: {
			enabled: true,
			dynamic: 'fluid',
			header_duration: 900,
			header_stagger: 140,
			content_duration: 650,
			content_stagger: 110,
			background_delay: 180,
			background_stagger: 90,
			exit_enabled: true,
			exit_duration: 420,
			exit_stagger: 50
		},
		// Animation du logo au survol / automatique
		logo_animation: {
			hover_enabled: true,
			links_enabled: true,
			links_amplitude_divisor: 2,
			mobile_continuous: true,
			mobile_auto_enabled: true,
			mobile_auto_mode: 'irregular',
			mobile_auto_interval: 6,
			mobile_auto_interval_min: 3,
			mobile_auto_interval_max: 10,
			dynamic: 'fluid',
			colors_per_letter: 4,
			harmony: 'analogous',
			rotation_amplitude: 24,
			vertical_amplitude: 10,
			base_color: 'palette:logo-hover',
			auto_enabled: false,
			auto_mode: 'regular',
			auto_interval: 6,
			auto_interval_min: 3,
			auto_interval_max: 10
		},
		// Effet Halo Mosaic (svelte-bits HoloMosaic) au survol des images
		image_halo: {
			enabled: true,
			blend_mode: 'overlay',
			preset: 'chrome',
			color: 'palette:halo-base',
			metal_color: 'palette:halo-metal',
			spectrum: 'full',
			tile_size: 1,
			gap: 0.08,
			roundness: 0.15,
			bevel: 0.35,
			rotation: 0,
			scatter: 0.3,
			tilt: 0.35,
			swirl: 1,
			ripple: 0.6,
			bands: 1.3,
			softness: 0.5,
			intensity: 1.25,
			saturation: 0.1,
			glitter: 0.85,
			sheen: 0.8,
			grain: 0.08,
			speed: 0.5,
			variation: 0,
			filter: 'none',
			filter_size: 1,
			fade: 0,
			opacity: 0.9,
			intro: true,
			mouse_interaction: true,
			mouse_strength: 1,
			mouse_radius: 0.25,
			flip_on_click: true,
			light_mode: false,
			paused: false,
			dpr: 1.5,
			fade_duration: 350
		}
	},
	navigation: [
		{ label: 'Atelier', href: '/atelier' },
		{ label: 'Cours & Stages', href: '/cours-stages' },
		{ label: 'Réalisations', href: '/realisations' },
		{ label: 'Boutique', href: '/boutique' },
		{ label: 'Contact', href: '/contact' }
	],
	reservation: {
		intro:
			'Réservez votre cours ou stage de mosaïque en choisissant une date et un créneau. Nous vous confirmons le rendez-vous par e-mail ou par téléphone.',
		note:
			'Réservation préalable les matins en semaine de 9h30 à 12h et les samedis.\nMaximum 5 personnes par atelier.',
		max_participants: 5
	},
	catalog: structuredClone(DEFAULT_CATALOG),
	galleries: [],
	achievements: structuredClone(DEFAULT_ACHIEVEMENTS),
	seo: {
		site_name: 'Couleurs En Mosaïque',
		title_template: '%s — Couleurs En Mosaïque',
		default_title: 'Couleurs En Mosaïque — Atelier de mosaïque sur Lille',
		description:
			'Couleurs En Mosaïque, atelier de mosaïque à La Madeleine près de Lille : cours et stages adultes et enfants à partir de 7 ans, créations et objets décoratifs en mosaïque par Florence Sagnard.',
		keywords:
			'mosaïque Lille, cours mosaïque Lille, atelier mosaïque, stage mosaïque, La Madeleine, Florence Sagnard, Couleurs En Mosaïque',
		canonical_base: 'https://couleursenmosaique.fr',
		og_image: '/images/atelier-mosaique-1.jpg',
		twitter_handle: '',
		robots_index: true,
		google_verification: '',
		bing_verification: '',
		gtm_id: 'GTM-5JXK2DRN',
		theme_color: 'palette:background',
		business_type: 'LocalBusiness',
		price_range: '28 €',
		street_address: '103 rue Pasteur',
		postal_code: '59110',
		city: 'La Madeleine',
		region: 'Hauts-de-France',
		country: 'FR',
		opening_hours: 'Mo-Sa 09:30-12:00',
		same_as: '',
		locale: 'fr_FR',
		author: 'Florence Sagnard'
	},
	payment: {
		price_cents: 2800,
		currency: 'eur',
		refund_days: 7,
		gift_refund_days: 14,
		product_course_id: '',
		product_gift_id: '',
		course_products: {},
		slot_products: {}
	},
	emails: structuredClone(DEFAULT_EMAIL_SETTINGS)
};


export const PAGES = [
	{
		slug: 'atelier',
		label: 'Atelier',
		title: 'Atelier de mosaïque',
		doc: {
			title: 'Atelier de mosaïque',
			blocks: [
				{
					id: 'presentation',
					type: 'section',
					heading: 'Présentation',
					paragraphs: [
						'Vous désirez partager un moment convivial en famille ou entre amis, à réaliser une mosaïque de votre choix. L’atelier Couleurs En Mosaïque accueille enfants et adultes depuis 2021 à 2 km de Lille pour découvrir la mosaïque de façon ludique à travers la découpe et l’agencement de tesselles.'
					],
					images: [{ src: '/images/atelier-mosaique-1.jpg', alt: 'Atelier de mosaïque Couleurs En Mosaïque' }]
				},
				{
					id: 'mosaique',
					type: 'section',
					heading: 'Qu’est-ce que la mosaïque?',
					paragraphs: [
						'La mosaïque est sans doute l’art décoratif le plus complet des activités manuelles. Elle est particulièrement appréciée pour sa robustesse qui a permis de traverser les épreuves du temps, ses origines remontant à 3000 av. JC.'
					],
					images: [{ src: '/images/atelier-mosaique-2.jpg', alt: 'Mosaïque' }]
				},
				{
					id: 'faq',
					type: 'faq',
					heading: 'Questions Fréquentes',
					items: FAQ_ITEMS,
					outro: DEFAULT_FAQ_OUTRO,
					cta: { ...DEFAULT_FAQ_CTA }
				}
			]
		}
	},
	{
		slug: 'cours-stages',
		label: 'Cours & Stages',
		title: 'Cours & Stages',
		doc: {
			title: 'Cours & Stages',
			blocks: [
				{
					id: 'activite',
					type: 'section',
					heading: 'Une activité manuelle très ludique',
					paragraphs: [
						'L’activité consiste à dessiner sans détails sur une planche de bois, couper avec une pince à roue (par pression seule sans lame coupante) les tesselles à la forme voulue, les coller avec de la colle à bois et finir par joindre les interstices par du joint de couleur blanc, ivoire ou grisâtre.'
					],
					images: [
						{ src: '/images/cours-1.jpg', alt: 'Cours de mosaïque' },
						{ src: '/images/cours-2.jpg', alt: 'Atelier mosaïque' }
					],
					image_layout: 'duo'
				},
				{
					id: 'horaires',
					type: 'list',
					heading: 'Horaires et tarifs',
					className: 'horaires-tarifs',
					items: [
						'Cours/stages adultes et enfants à partir de 7 ans.',
						'Cours enfants et adultes de 2h30/28 euros matériel compris.',
						'Réservation préalable les matins en semaine de 9h30 à 12h et les samedis.',
						'Ouvert pendant les vacances scolaires et l’été.',
						'Tarif de groupe sur demande.'
					],
					cta: { label: 'Réserver', href: '/reservation' }
				},
				{
					id: 'realisations',
					type: 'gallery',
					heading: 'Quelques réalisations faites par nos élèves',
					images: [
						{ src: '/images/realisation-1.jpg', alt: 'Réalisation élève 1' },
						{ src: '/images/realisation-2.jpg', alt: 'Réalisation élève 2' },
						{ src: '/images/realisation-3.jpg', alt: 'Réalisation élève 3' }
					],
					cta: { label: "Voir d'autres réalisations", href: '/realisations' }
				},
				{
					id: 'faq',
					type: 'faq',
					heading: 'Questions Fréquentes',
					items: FAQ_ITEMS,
					outro: DEFAULT_FAQ_OUTRO,
					cta: { ...DEFAULT_FAQ_CTA }
				}
			]
		}
	},
	{
		slug: 'realisations',
		label: 'Réalisations',
		title: 'Réalisations des élèves',
		doc: {
			title: 'Réalisations des élèves',
			blocks: [
				{
					id: 'achievements',
					type: 'achievements',
					heading: 'Au fil des cours et des stages',
					text: 'Des premières mosaïques aux pièces plus ambitieuses, découvrez les créations imaginées et réalisées à l’atelier pendant les cours et les stages. Objets décoratifs, tableaux ou compositions plus personnelles : chaque œuvre reflète une envie de couleurs et un savoir-faire qui se construit pièce après pièce.'
				}
			]
		}
	},
	{
		slug: 'contact',
		label: 'Contact',
		title: 'Contact',
		doc: {
			title: 'Contact',
			blocks: [
				{
					id: 'intro',
					type: 'contact',
					text: 'Pour réserver un cours ou demander une information, vous pouvez nous appeler au 06 52 24 15 73 ou via le formulaire ci dessous.',
					show_booking: true
				}
			]
		}
	},
	{
		slug: 'reservation',
		label: 'Réservation',
		title: 'Réserver un cours',
		doc: {
			title: 'Réserver un cours',
			blocks: [
				{
					id: 'reservation',
					type: 'reservation',
					heading: 'Réservation de cours',
					text:
						'Réservez votre cours ou stage de mosaïque en choisissant une date et un créneau. Nous vous confirmons le rendez-vous par e-mail ou par téléphone.',
					note:
						'Réservation préalable les matins en semaine de 9h30 à 12h et les samedis.\nMaximum 5 personnes par atelier.'
				}
			]
		}
	},
	{
		slug: 'florence-sagnard',
		label: 'Florence Sagnard',
		title: 'Florence Sagnard',
		doc: {
			title: 'Florence Sagnard',
			blocks: [
				{
					id: 'profil',
					type: 'profile',
					heading: 'Docteur en Sciences & Artiste mosaïste',
					paragraphs: [
						'Docteur en Sciences dans le domaine de l’électronique, j’ai travaillé dans divers laboratoires publics pour poursuivre une recherche en amont par passion. Je me suis tournée vers une activité artistique telle que la mosaïque pour y exprimer autrement ma créativité.'
					],
					images: [{ src: '/images/florence-sagnard.png', alt: 'Florence Sagnard' }],
					subsections: [
						{
							heading: 'Vers des activités artistiques',
							paragraphs: [
								'J’ai exprimé ma créativité tout comme je le faisais en sciences, mais sans tenir compte des lois de la physique durant des formations de peinture naturaliste à Paris XIVe et en mosaïque à Lamastre (Ardèche) dans l’atelier d’Isabelle Marlier.',
								'À travers un morcellement de pierres découpées en cubes ou parallélépipèdes (les tesselles), l’artiste effectue une construction intérieure, se découvre et se surprend dans un espace de création et d’assemblage progressivement mûri accompagné de patience et de précision : formes, couleurs et compositions. Dans un monde où la rapidité a pris notre vie physique et matérielle, la mosaïque ouvre une fenêtre sur l’humain où le temps est complètement suspendu car la créativité se développe avec la pensée, la méditation, le silence et les mains.'
							]
						},
						{
							heading: 'L’atelier de mosaïque',
							paragraphs: [
								'L’atelier Couleurs En Mosaïque est un lieu de rencontres, ouvert à tous avec une exposition sur place d’objets décorés. Nous avons la joie de présenter à la procure de Lille quelques unes de nos croix en mosaïque.',
								'Des stages d’initiation et d’approfondissement sont proposés pour tous les âges à La Madeleine (2 km de Lille) pour des créations libres à base de tesselles professionnels de couleurs variées.'
							]
						}
					]
				}
			]
		}
	},
	{
		slug: 'mentions-legales',
		label: 'Mentions légales',
		title: 'Mentions légales',
		doc: {
			title: 'Mentions légales',
			seo: {
				title: 'Mentions légales — Couleurs En Mosaïque',
				description:
					'Mentions légales du site Couleurs En Mosaïque : éditeur, responsable de la publication, hébergeur, propriété intellectuelle et données personnelles.',
				robots: 'index'
			},
			blocks: [
				{
					id: 'editeur',
					type: 'section',
					heading: 'Éditeur du site',
					paragraphs: [
						'Le site couleursenmosaique.fr est édité par Florence Sagnard, artiste mosaïste exerçant sous le nom Couleurs En Mosaïque. Elle exerce en tant qu’entrepreneur individuel et son entreprise est immatriculée sous le SIRET 891 299 059 00016.'
					],
					images: []
				},
				{
					id: 'publication',
					type: 'section',
					heading: 'Responsable de la publication',
					paragraphs: ['Le responsable de la publication est [Cédric Opese](https://cedricopese.com).'],
					images: []
				},
				{
					id: 'hebergement',
					type: 'section',
					heading: 'Hébergement',
					paragraphs: [
						'Le site est hébergé par o2switch, chemin des Pardiaux, 63000 Clermont-Ferrand, France — téléphone : 04 44 44 60 40 — [o2switch.fr](https://www.o2switch.fr).'
					],
					images: []
				},
				{
					id: 'propriete',
					type: 'section',
					heading: 'Propriété intellectuelle',
					paragraphs: [
						'L’ensemble des contenus de ce site (textes, photographies, créations et images de mosaïques) est protégé par le droit d’auteur. Toute reproduction, même partielle, est interdite sans autorisation écrite préalable de Florence Sagnard — Couleurs En Mosaïque.'
					],
					images: []
				},
				{
					id: 'donnees',
					type: 'section',
					heading: 'Données personnelles',
					paragraphs: [
						'Les informations transmises via les formulaires de contact et de réservation sont utilisées uniquement pour répondre à votre demande et gérer votre rendez-vous. Elles ne sont ni vendues ni cédées à des tiers.',
						'Conformément au Règlement général sur la protection des données (RGPD), vous disposez d’un droit d’accès, de rectification, d’effacement et d’opposition sur vos données. Pour l’exercer, écrivez à [contact@couleursenmosaique.fr](mailto:contact@couleursenmosaique.fr).'
					],
					images: []
				},
				{
					id: 'cookies',
					type: 'section',
					heading: 'Cookies et mesure d’audience',
					paragraphs: [
						'Le site peut utiliser Google Tag Manager pour mesurer l’audience et améliorer ses contenus. Vous pouvez à tout moment configurer votre navigateur pour refuser les cookies.'
					],
					images: []
				},
				{
					id: 'credits',
					type: 'section',
					heading: 'Conception et réalisation',
					paragraphs: [
						'Conception et réalisation du site : agence [Attractives](https://attractives.fr).\nResponsable de la publication : [Cédric Opese](https://cedricopese.com).',
						'Portrait et créations : [Florence Sagnard](/florence-sagnard).'
					],
					images: []
				}
			]
		}
	}
];

export const MEDIA_FILES = [
	{ file: 'couleurs_mosaique_objets_1.png', folder: 'decor', alt: 'Objet en mosaïque' },
	{ file: 'couleurs_mosaique_objets_2_croix_1.png', folder: 'decor', alt: 'Croix en mosaïque' },
	{ file: 'couleurs_mosaique_objets_3_lezard.png', folder: 'decor', alt: 'Lézard en mosaïque' },
	{ file: 'couleurs_mosaique_objets_4_marie.png', folder: 'decor', alt: 'Vierge en mosaïque' },
	{ file: 'atelier-mosaique-1.jpg', folder: 'atelier', alt: 'Atelier de mosaïque Couleurs En Mosaïque' },
	{ file: 'atelier-mosaique-2.jpg', folder: 'atelier', alt: 'Mosaïque' },
	{ file: 'cours-1.jpg', folder: 'cours', alt: 'Cours de mosaïque' },
	{ file: 'cours-2.jpg', folder: 'cours', alt: 'Atelier mosaïque' },
	{ file: 'realisation-1.jpg', folder: 'realisations', alt: 'Réalisation élève 1' },
	{ file: 'realisation-2.jpg', folder: 'realisations', alt: 'Réalisation élève 2' },
	{ file: 'realisation-3.jpg', folder: 'realisations', alt: 'Réalisation élève 3' },
	{ file: 'florence-sagnard.png', folder: 'atelier', alt: 'Florence Sagnard' }
];
