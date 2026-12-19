export const SLOTS = [
	{ value: 'matin', label: 'Matin en semaine (9h30 – 12h)' },
	{ value: 'samedi_matin', label: 'Samedi matin (9h30 – 12h)' },
	{ value: 'samedi_apresmidi', label: 'Samedi après-midi (14h – 17h)' }
];

export const COURSES = [
	'Cours adulte',
	'Cours enfant (à partir de 7 ans)',
	'Cours duo / famille',
	'Groupe (sur demande)'
];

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
		footer_copyright: '© 2024 Couleurs En Mosaïque',
		footer_activity: 'Ateliers de mosaïque sur Lille par',
		footer_address: '103 rue Pasteur, 59110 La Madeleine',
		footer_phone: 'Réservation au 06 52 24 15 73',
		page_title: 'Atelier de mosaïque'
	},
	theme: {
		// Couleurs générales
		text_color: '#000000',
		background_color: '#ffffff',
		heading_color: '',
		paragraph_color: '',
		link_color: '',
		link_hover_color: '',
		link_underline: '#000000',
		footer_bg: '',
		footer_color: '',
		form_bg: '',
		// Mise en page générale
		site_width_mode: 'full',
		site_fixed_width: 800,
		site_padding_x: 0,
		site_padding_x_mobile: 0,
		site_padding_top: 0,
		site_padding_bottom: 0,
		main_gap: 0,
		// En-tête et menu
		header_width_mode: 'auto',
		header_fixed_width: 360,
		header_padding_x: 0,
		header_padding_y: 0,
		header_bg: '',
		header_text_color: '',
		logo_font_size: 0,
		logo_weight: 800,
		logo_hover_color: 'rgba(150, 240, 33, 1.0)',
		menu_width: 0,
		menu_gap: 0,
		menu_font_size: 0,
		menu_font_weight: 400,
		menu_letter_spacing: 0,
		menu_align: 'left',
		menu_align_mobile: 'center',
		menu_color: '',
		menu_hover_color: '',
		menu_hover_bg: '',
		menu_item_bg: '',
		menu_item_padding_x: 0,
		menu_item_padding_y: 0,
		menu_item_radius: 0,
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
		// Boutons, images, formulaires
		button_bg: '#32373c',
		button_color: '#ffffff',
		button_hover_bg: 'orange',
		button_hover_color: '#ffffff',
		button_border_width: 0,
		button_border_color: '#32373c',
		button_hover_border_color: 'orange',
		button_transition: 250,
		button_transition_easing: 'ease',
		button_font_size: 0,
		button_padding_x: 0,
		button_padding_y: 0,
		radius: '8px',
		image_radius: 0,
		input_bg: '#ffffff',
		input_border_color: '#eeeeee',
		input_text_color: '#777777',
		// Objets décoratifs et parallaxe
		objects_opacity: 1,
		objects_scale: 1,
		parallax_speed_1: 0.18,
		parallax_speed_2: 0.34,
		parallax_speed_3: 0.1,
		parallax_speed_4: 0.26,
		// Scroll Rolly
		rolly_ease: 0.12,
		rolly_mouse_multiplier: 1,
		rolly_touch_multiplier: 1.7,
		scrollbar_width: 12,
		scrollbar_hover_width: 20,
		scrollbar_color: '#32373c'
	},
	navigation: [
		{ label: 'Atelier', href: '/atelier' },
		{ label: 'Cours & Stages', href: '/cours-stages' },
		{ label: 'Boutique', href: '#' },
		{ label: 'Contact', href: '/contact' }
	],
	reservation: {
		intro:
			'Réservez votre cours ou stage de mosaïque en choisissant une date et un créneau. Nous vous confirmons le rendez-vous par e-mail ou par téléphone.',
		note:
			'Réservation préalable les matins en semaine de 9h30 à 12h et les samedis. Maximum 5 personnes par atelier.',
		max_participants: 5
	}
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
					items: FAQ_ITEMS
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
					]
				},
				{
					id: 'faq',
					type: 'faq',
					heading: 'Questions Fréquentes',
					items: FAQ_ITEMS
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
						'Réservation préalable les matins en semaine de 9h30 à 12h et les samedis. Maximum 5 personnes par atelier.'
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
