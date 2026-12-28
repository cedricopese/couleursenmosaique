<script>
	import { onMount, onDestroy, tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import { browser } from '$app/environment';
	import { invalidateAll, goto } from '$app/navigation';
	import {
		editor,
		touch,
		flushLive,
		stopEditing,
		startEditing,
		reloadEditing,
		ensureThemeFonts,
		resolveColorValue,
		openMedia
	} from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import { withBase } from '$lib/base.js';
	import {
		siteIntro,
		previewSiteIntro,
		toggleIntroLivePreview,
		stopIntroLivePreview,
		toggleIntroPreviewPlayback,
		seekIntroPreview,
		setIntroPreviewLoop
	} from '$lib/intro/site-intro.svelte.js';
	import { resolveIntroConfig } from '$lib/intro/intro-config.js';
	import {
		mosaicLogoView,
		toggleMosaicLogoView,
		replayMosaicLogoView,
		closeMosaicLogoView
	} from '$lib/mosaic-logo/mosaic-logo-view.svelte.js';
	import {
		resolveMosaicLogoConfig,
		MOSAIC_ANIMATION_TYPE_OPTIONS,
		MOSAIC_CUT_TYPE_OPTIONS,
		MOSAIC_COLOR_MODE_OPTIONS,
		MOSAIC_ORDER_OPTIONS,
		MOSAIC_EASE_OPTIONS
	} from '$lib/mosaic-logo/mosaic-logo-config.js';
	import { resolveTitleAnimation } from '$lib/edit/title-animation.js';
	import { DEFAULT_SETTINGS } from '$lib/settings-defaults.js';
	import {
		ACHIEVEMENT_DATE_LAYOUT_OPTIONS,
		ACHIEVEMENT_MASONRY_OPTIONS,
		ACHIEVEMENT_RATIO_OPTIONS,
		ACHIEVEMENT_TITLE_POSITION_OPTIONS,
		DEFAULT_ACHIEVEMENTS_LAYOUT,
		normalizeAchievements
	} from '$lib/achievements.js';
	import { toast } from '$lib/ui/toast.svelte.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import ParamSlider from './ParamSlider.svelte';
	import ChoiceSlider from './ChoiceSlider.svelte';
	import BoxSlider from './BoxSlider.svelte';
	import SwitchField from './SwitchField.svelte';
	import ColorField from './ColorField.svelte';
	import FontField from './FontField.svelte';
	import {
		EMAIL_TEMPLATE_OPTIONS,
		EMAIL_TEMPLATE_FIELDS,
		EMAIL_LABEL_FIELDS,
		EMAIL_STYLE_COLOR_GROUPS,
		EMAIL_STYLE_TEXT_FIELDS,
		EMAIL_STYLE_NUMBER_FIELDS,
		EMAIL_STYLE_HEADER_NUMBER_FIELDS,
		EMAIL_STYLE_BORDER_FIELDS,
		EMAIL_STYLE_RADIUS_FIELDS,
		EMAIL_PLACEHOLDERS,
		DEFAULT_EMAIL_COLORS,
		DEFAULT_EMAIL_SETTINGS,
		normalizeEmailSettings
	} from '$lib/email-settings.js';
	import {
		normalizeBrand,
		adminContactTemplate,
		visitorAckTemplate,
		appointmentConfirmedTemplate,
		appointmentCancelledTemplate,
		appointmentUpdatedTemplate,
		appointmentReminderTemplate,
		appointmentPaymentRequestTemplate,
		appointmentGiftNotificationTemplate,
		appointmentRescheduleTemplate,
		appointmentRefusedTemplate,
		diffAppointment,
		shopOrderTemplate
	} from '$lib/email-templates.js';

	let { site = null, canUseAi = true } = $props();

	let tab = $state('themes');
	let panelView = $state('menu');
	let aiChatOpen = $state(true);
	let aiChatMessages = $state([]);
	let aiChatInput = $state('');
	let aiChatLoading = $state(false);
	let aiChatError = $state('');
	let aiChatListEl = $state(null);
	let themeSection = $state('');
	let buttonState = $state('normal');
	let animSection = $state('');
	let elementType = $state('menu');
	let stateName = $state('normal');
	let newDynamicName = $state('');
	let openDynamicId = $state(null);
	// Mode mobile par paramètre : true = le contrôle édite la valeur `_mobile`.
	let mobileEditing = $state({});
	// Niveau de titre H1 à H6 sélectionné dans les onglets Typographie et Espacements.
	let headingTypoLevel = $state('h1');
	let headingSpacingLevel = $state('h1');
	const HEADING_LEVEL_OPTIONS = [
		['h1', 'H1'],
		['h2', 'H2'],
		['h3', 'H3'],
		['h4', 'H4'],
		['h5', 'H5'],
		['h6', 'H6']
	];
	const HEADING_TRANSFORM_OPTIONS = [
		['', 'Hérite'],
		['none', 'Normale'],
		['uppercase', 'Majuscules'],
		['lowercase', 'Minuscules'],
		['capitalize', 'Capitales']
	];

	const MOBILE_NUMBER_KEYS = new Set([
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
		'object_1_x',
		'object_1_y',
		'object_2_x',
		'object_2_y',
		'object_3_x',
		'object_3_y',
		'object_4_x',
		'object_4_y'
	]);
	// Typographie mobile par niveau de titre : taille, graisse, interligne, interlettrage.
	for (let level = 1; level <= 6; level += 1) {
		MOBILE_NUMBER_KEYS.add(`h${level}_font_size`);
		MOBILE_NUMBER_KEYS.add(`h${level}_weight`);
		MOBILE_NUMBER_KEYS.add(`h${level}_line_height`);
		MOBILE_NUMBER_KEYS.add(`h${level}_letter_spacing`);
	}
	// Paramètres numériques de l'intro disposant d'une valeur mobile dédiée.
	for (const key of [
		'logo_size',
		'start_delay',
		'appear_duration',
		'appear_stagger',
		'appear_start_scale',
		'appear_start_y',
		'color_duration',
		'settle_duration',
		'colors_per_letter',
		'rotation_amplitude',
		'vertical_amplitude'
	]) {
		MOBILE_NUMBER_KEYS.add(key);
	}
	for (const key of [
		'shop_title_size', 'shop_title_weight', 'shop_title_line_height', 'shop_title_letter_spacing',
		'shop_price_size', 'shop_price_weight', 'shop_price_line_height', 'shop_price_letter_spacing',
		'shop_desc_size', 'shop_desc_weight', 'shop_desc_line_height', 'shop_desc_letter_spacing',
		'shop_image_radius', 'shop_grid_gap', 'shop_grid_columns',
		'shop_pagination_size', 'shop_pagination_weight', 'shop_pagination_gap',
		'shop_pagination_radius', 'shop_pagination_border_width',
		'product_title_size', 'product_title_weight', 'product_title_line_height', 'product_title_letter_spacing',
		'product_price_size', 'product_price_weight', 'product_price_line_height', 'product_price_letter_spacing',
		'product_description_size', 'product_description_weight', 'product_description_line_height', 'product_description_letter_spacing',
		'product_image_radius', 'product_image_size', 'product_columns_gap',
		'cart_title_size', 'cart_title_weight', 'cart_title_line_height', 'cart_title_letter_spacing',
		'cart_price_size', 'cart_price_weight', 'cart_price_line_height', 'cart_price_letter_spacing',
		'cart_image_radius', 'cart_image_width', 'cart_image_height', 'cart_separator_width', 'cart_list_blur', 'cart_list_radius',
		'cart_line_total_size', 'cart_line_total_weight', 'cart_qty_btn_size', 'cart_qty_btn_radius',
		'cart_notice_border_width', 'cart_notice_font_size',
		'cart_total_size', 'cart_total_weight', 'cart_total_radius', 'cart_remove_size',
		'cart_menu_font_size', 'cart_menu_font_weight', 'cart_menu_line_height', 'cart_menu_letter_spacing',
		'cart_menu_radius', 'cart_menu_icon_size', 'cart_menu_badge_size', 'cart_menu_gap'
	]) {
		MOBILE_NUMBER_KEYS.add(key);
	}
	const MOBILE_BOX_KEYS = new Set([
		'site_padding',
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
		'product_description_padding',
		...[1, 2, 3, 4, 5, 6].flatMap((level) => [`h${level}_margin`, `h${level}_padding`])
	]);

	// Couleurs du formulaire disposant d'une surcharge mobile (`<clé>_mobile`).
	const MOBILE_COLOR_KEYS = new Set([
		'form_bg',
		'form_border_color',
		'form_label_color',
		'form_placeholder_color',
		'form_help_color',
		'paragraph_shadow_color',
		'heading_shadow_color',
		'input_bg',
		'input_border_color',
		'input_text_color'
	]);

	function fieldSupportsMobile(field) {
		if (!field || !field.key) return false;
		if (field.kind === 'number') return MOBILE_NUMBER_KEYS.has(field.key);
		if (field.kind === 'box') return MOBILE_BOX_KEYS.has(field.key);
		if (field.kind === 'color') return MOBILE_COLOR_KEYS.has(field.key);
		return false;
	}

	function mobileKeyFor(key) {
		return key === 'site_padding' ? 'site_padding_mobile' : `${key}_mobile`;
	}

	function toggleMobileField(key) {
		mobileEditing[key] = !mobileEditing[key];
	}

	const currentTheme = $derived(editor.site?.theme || {});
	const palette = $derived(Array.isArray(currentTheme.theme_colors) ? currentTheme.theme_colors : []);
	const dynamics = $derived(Array.isArray(currentTheme.motion_dynamics) ? currentTheme.motion_dynamics : []);
	const dynamicOptions = $derived(
		(dynamics.length ? dynamics : [{ id: 'fluid', name: 'Fluide', duration: 650, delay: 0, stagger: 110, easing: 'fluid' }]).map(
			(item) => [item.id, `${item.name || item.id} (${Math.round(Number(item.duration) || 0)} ms)`]
		)
	);
	const pageAnim = $derived(currentTheme.page_animation || {});
	const introAnim = $derived(resolveIntroConfig(currentTheme));
	const mosaicAnim = $derived(resolveMosaicLogoConfig(currentTheme));
	const titleAnim = $derived(resolveTitleAnimation(currentTheme));
	const logoAnim = $derived(currentTheme.logo_animation || {});
	const imageHalo = $derived(currentTheme.image_halo || {});
	const siteSeo = $derived(editor.site?.seo || {});
	const siteEmails = $derived(normalizeEmailSettings(editor.site?.emails));
	const rawEmails = $derived(editor.site?.emails || DEFAULT_EMAIL_SETTINGS);
	const emailTemplateValue = (key) =>
		rawEmails.templates?.[emailTemplateId]?.[key] ??
		DEFAULT_EMAIL_SETTINGS.templates[emailTemplateId][key];
	const emailLabelValue = (key) => rawEmails.labels?.[key] ?? DEFAULT_EMAIL_SETTINGS.labels[key];
	const emailColorValue = (key) => rawEmails.style?.colors?.[key] ?? DEFAULT_EMAIL_SETTINGS.style.colors[key];
	const emailStyleValue = (key) => rawEmails.style?.[key] ?? DEFAULT_EMAIL_SETTINGS.style[key];
	const emailStyleNumber = (key, fallback = 0) => {
		const raw = rawEmails.style?.[key];
		const n = Number(raw);
		return raw === '' || raw === null || raw === undefined || !Number.isFinite(n) ? Number(fallback) : n;
	};
	const emailPreviewBrand = $derived.by(() => {
		const base =
			String(editor.site?.seo?.canonical_base || '').trim() ||
			(browser ? window.location.origin : 'https://couleursenmosaique.fr');
		return normalizeBrand(editor.site?.identity || {}, base);
	});
	const emailSitePreviewVisible = $derived(
		Boolean(editor.site && editor.settingsOpen && panelView === 'content' && tab === 'emails')
	);
	const activeEmailTemplateLabel = $derived(
		EMAIL_TEMPLATE_OPTIONS.find(([id]) => id === emailTemplateId)?.[1] || ''
	);
	const emailPreviewCatalog = $derived(editor.site?.catalog || null);
	const emailPreview = $derived.by(() => {
		const emails = siteEmails;
		const brand = emailPreviewBrand;
		const theme = currentTheme;
		try {
			switch (emailTemplateId) {
				case 'contact_ack':
					return visitorAckTemplate({ ...EMAIL_PREVIEW_CONTACT, brand, emails, theme, catalog: emailPreviewCatalog });
				case 'booking_admin':
					return adminContactTemplate({ ...EMAIL_PREVIEW_BOOKING, brand, emails, theme, catalog: emailPreviewCatalog });
				case 'booking_ack':
					return visitorAckTemplate({ ...EMAIL_PREVIEW_BOOKING, brand, emails, theme, catalog: emailPreviewCatalog });
				case 'payment_request':
					return appointmentPaymentRequestTemplate({
						appointment: EMAIL_PREVIEW_APPOINTMENT,
						brand,
						emails,
						theme,
						catalog: emailPreviewCatalog
					});
				case 'gift_notification':
					return appointmentGiftNotificationTemplate({
						appointment: EMAIL_PREVIEW_GIFT,
						brand,
						emails,
						theme,
						catalog: emailPreviewCatalog
					});
				case 'reschedule':
					return appointmentRescheduleTemplate({
						appointment: EMAIL_PREVIEW_APPOINTMENT,
						brand,
						emails,
						theme,
						catalog: emailPreviewCatalog
					});
				case 'refused':
					return appointmentRefusedTemplate({
						appointment: EMAIL_PREVIEW_APPOINTMENT,
						brand,
						emails,
						theme,
						catalog: emailPreviewCatalog
					});
				case 'confirmed':
					return appointmentConfirmedTemplate({
						appointment: EMAIL_PREVIEW_APPOINTMENT,
						brand,
						emails,
						theme,
						catalog: emailPreviewCatalog
					});
				case 'cancelled':
					return appointmentCancelledTemplate({
						appointment: EMAIL_PREVIEW_APPOINTMENT,
						brand,
						emails,
						theme,
						catalog: emailPreviewCatalog
					});
				case 'updated':
					return appointmentUpdatedTemplate({
						appointment: EMAIL_PREVIEW_APPOINTMENT,
						changes: EMAIL_PREVIEW_CHANGES,
						brand,
						emails,
						theme,
						catalog: emailPreviewCatalog
					});
				case 'reminder':
					return appointmentReminderTemplate({
						appointment: EMAIL_PREVIEW_APPOINTMENT,
						brand,
						emails,
						theme,
						catalog: emailPreviewCatalog
					});
				case 'shop_order_confirmation':
				case 'shop_order_preparing':
				case 'shop_order_shipped':
				case 'shop_order_delivered':
				case 'shop_order_cancelled': {
					const fulfillmentByTemplate = {
						shop_order_confirmation: 'pending',
						shop_order_preparing: 'preparing',
						shop_order_shipped: 'shipped',
						shop_order_delivered: 'delivered',
						shop_order_cancelled: 'cancelled'
					};
					const fulfillmentStatus = fulfillmentByTemplate[emailTemplateId] || 'preparing';
					const hasTracking = fulfillmentStatus === 'shipped' || fulfillmentStatus === 'delivered';
					return shopOrderTemplate({
						templateId: emailTemplateId,
						order: {
							...EMAIL_PREVIEW_ORDER,
							fulfillment_status: fulfillmentStatus,
							tracking_number: hasTracking ? '6A123456789' : '',
							tracking_url: hasTracking
								? 'https://www.laposte.fr/outils/suivre-vos-envois?code=6A123456789'
								: ''
						},
						brand,
						emails,
						theme
					});
				}
				default:
					return adminContactTemplate({ ...EMAIL_PREVIEW_CONTACT, brand, emails, theme, catalog: emailPreviewCatalog });
			}
		} catch (error) {
			const message = String(error?.message || error).replace(/</g, '&lt;');
			return { subject: 'Aperçu indisponible', html: `<pre>${message}</pre>` };
		}
	});
	const currentElementState = $derived(
		currentTheme.element_states?.[elementType]?.[stateName] || {}
	);

	let themes = $state([]);
	let themesLoading = $state(false);
	let savingTheme = $state(false);
	let themeName = $state('');

	let pages = $state([]);
	let pagesLoading = $state(false);
	let creating = $state(false);
	let slugTouched = $state(false);
	let newPage = $state({ title: '', slug: '', addToMenu: true });
	let navCreating = $state('');

	// Éditeur d'e-mails transactionnels
	let emailTemplateId = $state('contact_admin');
	let emailOpenSection = $state('');

	function isoPlusDays(days) {
		const d = new Date();
		d.setDate(d.getDate() + days);
		return d.toISOString().slice(0, 10);
	}

	const EMAIL_PREVIEW_APPOINTMENT = {
		id: 'preview',
		reference: 'RDV-2027-0042',
		payment_token: 'preview-token',
		name: 'Dupont',
		firstname: 'Camille',
		email: 'camille.dupont@example.fr',
		phone: '06 12 34 56 78',
		course: 'Cours duo / famille',
		date: isoPlusDays(7),
		slot: 'samedi_matin',
		participants: 2,
		unit_price_cents: 2800,
		amount_cents: 5600,
		currency: 'eur',
		refund_deadline: isoPlusDays(0),
		payment_status: 'unpaid',
		message: 'Bonjour,\nNous souhaitons découvrir la mosaïque en duo.',
		status: 'awaiting_payment'
	};
	const EMAIL_PREVIEW_GIFT = {
		...EMAIL_PREVIEW_APPOINTMENT,
		reference: 'CAD-20261221-AB12',
		gift: true,
		date: '',
		slot: '',
		recipient_name: 'Martin',
		recipient_firstname: 'Léa',
		recipient_email: 'lea.martin@example.fr',
		recipient_phone: '06 98 76 54 32',
		notify_recipient: true,
		recipient_notify_date: isoPlusDays(0),
		payment_status: 'paid',
		status: 'confirmed',
		refund_deadline: isoPlusDays(14)
	};
	const EMAIL_PREVIEW_PREVIOUS = {
		...EMAIL_PREVIEW_APPOINTMENT,
		date: isoPlusDays(5),
		slot: 'matin',
		participants: 1
	};
	const EMAIL_PREVIEW_CONTACT = {
		name: 'Dupont',
		firstname: 'Camille',
		email: 'camille.dupont@example.fr',
		phone: '06 12 34 56 78',
		subject: "Demande d'informations",
		message: 'Bonjour,\nEst-il possible de venir découvrir l’atelier avant de réserver un cours ?\nMerci !'
	};
	const EMAIL_PREVIEW_BOOKING = {
		...EMAIL_PREVIEW_CONTACT,
		subject: 'Réserver un cours',
		message: 'Bonjour,\nNous souhaitons réserver un cours duo le samedi matin.',
		appointment: EMAIL_PREVIEW_APPOINTMENT
	};
	const EMAIL_PREVIEW_CHANGES = diffAppointment(EMAIL_PREVIEW_PREVIOUS, EMAIL_PREVIEW_APPOINTMENT);
	const EMAIL_PREVIEW_ORDER = {
		id: 'preview-order',
		reference: 'CMD-20261227-ABCD',
		email: 'camille.dupont@example.fr',
		customer_name: 'Camille Dupont',
		delivery_first_name: 'Camille',
		delivery_last_name: 'Dupont',
		delivery_phone: '06 12 34 56 78',
		delivery_address_line1: '12 rue des Tests',
		delivery_postal_code: '59110',
		delivery_city: 'La Madeleine',
		delivery_country: 'France',
		items: [
			{
				product_id: 'preview-1',
				title: 'Ange aux ailes d’émeraude',
				price_cents: 24000,
				currency: 'eur',
				quantity: 1
			},
			{
				product_id: 'preview-2',
				title: 'Madone en médaillon bleu',
				price_cents: 12000,
				currency: 'eur',
				quantity: 2
			}
		],
		amount_cents: 48000,
		currency: 'eur',
		status: 'paid',
		fulfillment_status: 'preparing',
		tracking_number: '',
		tracking_url: '',
		paid_at: new Date().toISOString(),
		created: new Date().toISOString()
	};
	const EMAIL_LINK_KEYS = new Set([
		'cta_label',
		'cta_url',
		'secondary1_label',
		'secondary1_url',
		'secondary2_label',
		'secondary2_url'
	]);
	const emailTemplateContentFields = EMAIL_TEMPLATE_FIELDS.filter(
		(field) => !EMAIL_LINK_KEYS.has(field.key)
	);
	const emailTemplateLinkFields = EMAIL_TEMPLATE_FIELDS.filter((field) =>
		EMAIL_LINK_KEYS.has(field.key)
	);
	const EMAIL_SECTIONS = [
		['variables', 'Variables disponibles'],
		['labels', 'Libellés du récapitulatif'],
		['style', 'Apparence & styles']
	];

	// Drag / retractable popover
	let sheetEl = $state(null);
	let dragX = $state(null);
	let dragged = false;
	let previewTimer = null;
	let lastPreviewSignature = null;

	function updatePanelOffset() {
		if (!browser) return;
		const width = sheetEl?.offsetWidth || Math.min(430, window.innerWidth - 32);
		const x = dragX !== null ? dragX : editor.settingsOpen ? 0 : width;
		const visible = Math.max(0, Math.min(width + 32, width + 32 - x));
		document.body.style.setProperty('--cem-panel-offset', `${Math.round(visible)}px`);
		document.documentElement.classList.toggle('cem-panel-dragging', dragX !== null);
	}

	function previewPageEntry() {
		if (!browser) return;
		window.dispatchEvent(new CustomEvent('cem:preview-page-entry'));
	}

	// Le scroll dans le panneau ne doit jamais faire défiler la page (Rolly ou
	// native) : on bloque la propagation des événements de molette/tactile tout
	// en laissant le défilement natif du contenu du panneau fonctionner.
	function containScroll(node) {
		const block = (event) => event.stopPropagation();
		node.addEventListener('wheel', block, { passive: true, capture: true });
		node.addEventListener('touchmove', block, { passive: true, capture: true });
		return {
			destroy() {
				node.removeEventListener('wheel', block, { capture: true });
				node.removeEventListener('touchmove', block, { capture: true });
			}
		};
	}

	$effect(() => {
		if (!editor.settingsOpen) panelView = 'menu';
	});

	// Le scroll Rolly de la page reste actif quand le panneau est ouvert ; seule
	// la molette/le tactile au-dessus du panneau est contenue dans celui-ci
	// (containScroll bloque la propagation vers Rolly, le panneau défile seul).

	$effect(() => {
		if (!browser) return;
		void [sheetEl, dragX, editor.settingsOpen];
		updatePanelOffset();
	});

	// Aperçu en direct des paramètres d'animation d'entrée de page (et de la
	// dynamique utilisée par la page) pendant que le panneau est ouvert.
	// L'aperçu live de l'intro ne reste actif que tant que le panneau est ouvert.
	$effect(() => {
		if (!browser) return;
		if (siteIntro.livePreview && (!editor.active || !editor.settingsOpen)) {
			stopIntroLivePreview();
		}
	});

	// La vue Mosaïque du logo n'est visible que par activation depuis le panneau.
	$effect(() => {
		if (!browser) return;
		if (mosaicLogoView.active && (!editor.active || !editor.settingsOpen)) {
			closeMosaicLogoView();
		}
	});

	$effect(() => {
		if (!browser || !editor.site) return;
		const theme = editor.site.theme || {};
		const pa = theme.page_animation || {};
		const activeDyn = (theme.motion_dynamics || []).find((item) => item.id === pa.dynamic);
		const signature = JSON.stringify({
			enabled: pa.enabled !== false,
			dynamic: pa.dynamic || '',
			header_duration: Number(pa.header_duration) || 0,
			header_stagger: Number(pa.header_stagger) || 0,
			content_duration: Number(pa.content_duration) || 0,
			content_stagger: pa.content_stagger ?? null,
			background_delay: Number(pa.background_delay) || 0,
			background_stagger: Number(pa.background_stagger) || 0,
			exit_enabled: pa.exit_enabled !== false,
			exit_duration: Number(pa.exit_duration) || 0,
			exit_stagger: Number(pa.exit_stagger) || 0,
			dyn: activeDyn
				? [activeDyn.duration, activeDyn.delay, activeDyn.stagger, activeDyn.easing]
				: null
		});
		const open = Boolean(editor.active && editor.settingsOpen);
		if (!open) {
			lastPreviewSignature = signature;
			return;
		}
		if (lastPreviewSignature === null) {
			lastPreviewSignature = signature;
			return;
		}
		if (signature === lastPreviewSignature) return;
		lastPreviewSignature = signature;
		if (previewTimer) clearTimeout(previewTimer);
		previewTimer = setTimeout(previewPageEntry, 280);
	});

	let seenPagesVersion = live.pagesVersion;
	let seenThemesVersion = live.themesVersion;

	// Les listes de pages et de thèmes se rafraîchissent en direct quand un
	// autre onglet (ou cet onglet) modifie PocketBase.
	$effect(() => {
		if (!browser) return;
		if (live.pagesVersion !== seenPagesVersion) {
			seenPagesVersion = live.pagesVersion;
			if (editor.active) void loadPages();
		}
	});
	$effect(() => {
		if (!browser) return;
		if (live.themesVersion !== seenThemesVersion) {
			seenThemesVersion = live.themesVersion;
			if (editor.active) void loadThemes();
		}
	});

	onMount(() => {
		loadPages();
		loadThemes();
		window.addEventListener('resize', updatePanelOffset);
		updatePanelOffset();
	});

	onDestroy(() => {
		if (previewTimer) clearTimeout(previewTimer);
		if (browser) {
			if (siteIntro.livePreview) stopIntroLivePreview();
			window.removeEventListener('resize', updatePanelOffset);
			document.body?.style.removeProperty('--cem-panel-offset');
			document.documentElement.classList.remove('cem-panel-dragging');
		}
	});

	async function loadPages() {
		pagesLoading = true;
		try {
			const res = await fetch('/api/edit/pages');
			const data = await res.json().catch(() => null);
			if (res.ok) pages = data.items || [];
		} catch {
			// best effort
		} finally {
			pagesLoading = false;
		}
	}

	async function loadThemes() {
		themesLoading = true;
		try {
			const res = await fetch('/api/edit/themes');
			const data = await res.json().catch(() => null);
			if (res.ok) themes = data.items || [];
		} catch {
			// best effort
		} finally {
			themesLoading = false;
		}
	}

	/* ------------------------------------------------------------------ */
	/* Poignée rétractable                                                */
	/* ------------------------------------------------------------------ */
	function startDrag(event) {
		if (event.button !== undefined && event.button !== 0) return;
		const width = sheetEl?.offsetWidth || 430;
		const startOffset = editor.settingsOpen ? 0 : width;
		const startX = event.clientX;
		let moved = false;
		dragged = false;
		dragX = startOffset;

		const onMove = (ev) => {
			const delta = ev.clientX - startX;
			if (Math.abs(delta) > 4) moved = true;
			const next = Math.max(0, Math.min(width, startOffset + delta));
			dragX = next;
			if (moved) dragged = true;
		};
		const onUp = () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onUp);
			const finalX = dragX ?? startOffset;
			dragX = null;
			if (!moved) {
				// simple clic : bascule ouvert / fermé
				editor.settingsOpen = !editor.settingsOpen;
				dragged = false;
				return;
			}
			if (editor.settingsOpen) {
				editor.settingsOpen = finalX < width * 0.4;
			} else {
				editor.settingsOpen = finalX < width * 0.6;
			}
			setTimeout(() => {
				dragged = false;
			}, 60);
		};
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onUp);
	}

	/* ------------------------------------------------------------------ */
	/* Thèmes                                                             */
	/* ------------------------------------------------------------------ */
	async function saveCurrentTheme() {
		const name = themeName.trim();
		if (!name) {
			toast('Donnez un nom au thème à enregistrer.', 'error');
			return;
		}
		savingTheme = true;
		try {
			const res = await fetch('/api/edit/themes', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ name, theme: editor.site.theme })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Enregistrement du thème impossible.');
			themes = data.items || themes;
			themeName = '';
			toast(`Thème « ${name} » enregistré.`, 'success');
		} catch (error) {
			toast(error.message, 'error');
		} finally {
			savingTheme = false;
		}
	}

	async function applySavedTheme(theme, name) {
		const defaults = structuredClone(DEFAULT_SETTINGS.theme);
		const saved = structuredClone(theme || {});
		const merged = { ...defaults, ...saved };
		for (const key of ['page_animation', 'title_animation', 'intro_animation', 'logo_animation', 'image_halo']) {
			if (saved[key] && typeof saved[key] === 'object') {
				merged[key] = { ...(defaults[key] || {}), ...saved[key] };
			}
		}
		if (saved.element_states && typeof saved.element_states === 'object') {
			const states = { ...defaults.element_states };
			for (const type of Object.keys(states)) {
				states[type] = {
					normal: { ...states[type].normal, ...(saved.element_states[type]?.normal || {}) },
					hover: { ...states[type].hover, ...(saved.element_states[type]?.hover || {}) }
				};
			}
			merged.element_states = states;
		}
		if (saved.button_radius === undefined) {
			const legacyRadius = Number.parseFloat(String(saved.radius ?? '').trim());
			if (Number.isFinite(legacyRadius)) {
				merged.button_radius = Math.max(0, Math.min(200, legacyRadius));
			}
		}
		editor.site.theme = merged;
		editor.themeBaseline = cloneResetValue(merged);
		if (editor.siteBaseline) editor.siteBaseline.theme = cloneResetValue(merged);
		touch(`Thème « ${name} » appliqué`);
		try {
			await ensureThemeFonts(editor.site.theme);
		} catch (error) {
			toast(error.message, 'error');
		}
		toast(`Thème « ${name} » appliqué.`, 'success');
	}

	async function deleteSavedTheme(item) {
		if (!confirm(`Supprimer le thème « ${item.name} » ?`)) return;
		try {
			const res = await fetch(`/api/edit/themes/${item.id}`, { method: 'DELETE' });
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Suppression impossible.');
			themes = themes.filter((entry) => entry.id !== item.id);
			toast('Thème supprimé.', 'success');
		} catch (error) {
			toast(error.message, 'error');
		}
	}

	/* ------------------------------------------------------------------ */
	/* Pages                                                              */
	/* ------------------------------------------------------------------ */
	function slugify(value) {
		return String(value || '')
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 90);
	}

	function hrefToSlug(href) {
		const clean = String(href || '').trim();
		if (!clean.startsWith('/') || clean === '/' || clean.startsWith('//')) return '';
		return clean.replace(/^\/+|\/+$/g, '').split('/')[0].split('?')[0].split('#')[0];
	}

	function pageExists(slug) {
		return pages.some((page) => page.slug === slug);
	}

	async function openPage(slug) {
		const ok = await flushLive();
		if (!ok) return;
		const latestSite = JSON.parse(JSON.stringify(editor.site));
		editor.settingsOpen = false;
		stopEditing();
		await invalidateAll();
		await goto(withBase(slug === 'atelier' ? '/' : `/${slug}`));
		await tick();
		await startEditing(slug, latestSite);
	}

	async function createPageAndOpen({ title, slug, addToMenu = false, existing = null }) {
		if (creating) return;
		const cleanTitle = String(title || '').trim();
		const cleanSlug = slugify(slug || title);
		if (!cleanTitle) {
			toast('Le titre de la page est obligatoire.', 'error');
			return;
		}
		if (!cleanSlug) {
			toast('Le nom de la page est invalide.', 'error');
			return;
		}
		creating = true;
		try {
			let page = existing || pages.find((item) => item.slug === cleanSlug);
			if (!page) {
				const res = await fetch('/api/edit/pages', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ title: cleanTitle, slug: cleanSlug })
				});
				const data = await res.json().catch(() => null);
				if (!res.ok) throw new Error(data?.message || 'Création de la page impossible.');
				page = data.page;
				pages = [...pages, page];
				toast(`Page « ${cleanTitle} » créée.`, 'success');
			}
			if (addToMenu && editor.site) {
				const href = `/${page.slug}`;
				if (!editor.site.navigation.some((item) => item.href === href)) {
					editor.site.navigation.push({ label: cleanTitle, href });
					touch();
				}
			}
			await openPage(page.slug);
		} catch (error) {
			toast(error.message, 'error');
		} finally {
			creating = false;
		}
	}

	async function createFromNavItem(item) {
		const slug = hrefToSlug(item.href);
		if (!slug || navCreating) return;
		navCreating = slug;
		try {
			await createPageAndOpen({ title: item.label || slug, slug, addToMenu: false });
		} finally {
			navCreating = '';
		}
	}

	/* ------------------------------------------------------------------ */
	/* Paramètres                                                         */
	/* ------------------------------------------------------------------ */
	const identityFields = [
		['logo_line1', 'Logo — ligne 1'],
		['logo_line2', 'Logo — ligne 2'],
		['tagline', 'Accroche'],
		['author_prefix', 'Préfixe auteur (« par »)'],
		['author_name', 'Nom de l’auteure'],
		['author_href', 'Lien de l’auteure'],
		['address_line1', 'Adresse — ligne 1'],
		['address_line2', 'Adresse — ligne 2'],
		['phone_label', 'Libellé téléphone'],
		['phone', 'Téléphone affiché'],
		['phone_href', 'Lien téléphone (tel:)'],
		['email', 'E-mail de contact'],
		['footer_copyright', 'Pied de page — copyright'],
		['footer_activity', 'Pied de page — activité'],
		['footer_address', 'Pied de page — adresse'],
		['footer_phone', 'Pied de page — téléphone'],
		['footer_credit_prefix', 'Pied de page — préfixe crédit (« Réalisation agence »)'],
		['footer_credit_name', 'Pied de page — nom de l’agence'],
		['footer_credit_href', 'Pied de page — lien de l’agence'],
		['footer_legal_label', 'Pied de page — libellé mentions légales'],
		['footer_legal_href', 'Pied de page — lien mentions légales']
	];

	const themeSections = [
		['layout', 'Largeurs & marges'],
		['menu', 'En-tête & menu'],
		['distribution', 'Listes & grilles'],
		['colors', 'Couleurs'],
		['typo', 'Typographie'],
		['spacing', 'Espacements'],
		['buttons', 'Boutons'],
		['form', 'Formulaire de contact'],
		['shop', 'Boutique & panier'],
		['radius', 'Arrondis'],
		['images', 'Images'],
		['objects', 'Objets'],
		['rolly', 'Rolly'],
		['edition', 'Édition']
	];

	const animSections = [
		['elements', 'Survol'],
		['dynamics', 'Dynamiques'],
		['titles', 'Titres'],
		['page', 'Entrée de page'],
		['intro', 'Intro'],
		['logo', 'Logo'],
		['mosaic', 'Mosaïque'],
		['halo', 'Images']
	];

	// Groupes de paramètres : séparateurs uniquement entre les groupes.
	const FIELD_GROUPS = {
		site_width_mode: 'Largeur du site',
		site_fixed_width: 'Largeur du site',
		site_padding: 'Marges intérieures du site',
		site_padding_mobile: 'Marges intérieures du site',
		main_gap: 'Espacement du contenu',
		content_gap: 'Espacement du contenu',
		header_width_mode: "Largeur de l'en-tête",
		header_fixed_width: "Largeur de l'en-tête",
		header_padding: "Marges intérieures de l'en-tête",
		header_layout: "Disposition de l'en-tête",
		header_justify: "Disposition de l'en-tête",
		header_align: "Disposition de l'en-tête",
		header_text_align: "Disposition de l'en-tête",
		header_gap: "Disposition de l'en-tête",
		menu_layout: 'Disposition du menu',
		menu_columns: 'Disposition du menu',
		menu_justify: 'Disposition du menu',
		logo_font_size: 'Logo',
		logo_weight: 'Logo',
		menu_width: 'Liens du menu',
		menu_gap: 'Liens du menu',
		menu_font_size: 'Liens du menu',
		menu_font_weight: 'Liens du menu',
		menu_letter_spacing: 'Liens du menu',
		menu_align: 'Liens du menu',
		menu_align_mobile: 'Liens du menu',
		menu_item_padding: 'Liens du menu',
		menu_item_radius: 'Liens du menu',
		brand_info_align: "Identité de l'atelier (sous le logo)",
		brand_info_gap: "Identité de l'atelier (sous le logo)",
		brand_info_margin: "Identité de l'atelier (sous le logo)",
		brand_info_padding: "Identité de l'atelier (sous le logo)",
		mobile_bar_height: 'Barre mobile (logo + hamburger)',
		mobile_bar_hide_fade: 'Animation hide / reveal de la barre mobile',
		mobile_bar_hide_slide: 'Animation hide / reveal de la barre mobile',
		mobile_bar_show_fade: 'Animation hide / reveal de la barre mobile',
		mobile_bar_show_slide: 'Animation hide / reveal de la barre mobile',
		mobile_bar_hide_duration: 'Animation hide / reveal de la barre mobile',
		mobile_bar_show_duration: 'Animation hide / reveal de la barre mobile',
		mobile_bar_hide_delay: 'Animation hide / reveal de la barre mobile',
		mobile_bar_show_delay: 'Animation hide / reveal de la barre mobile',
		mobile_bar_easing: 'Animation hide / reveal de la barre mobile',
		list_layout: 'Listes à puces',
		list_columns: 'Listes à puces',
		list_justify: 'Listes à puces',
		list_align: 'Listes à puces',
		buttons_justify: 'Boutons',
		buttons_align: 'Boutons',
		button_radius: 'Boutons',
		image_radius: 'Images',
		shop_page_padding: 'Boutique - Pages : marges',
		shop_page_margin: 'Boutique - Pages : marges',
		shop_title_size: 'Boutique - Titre du produit',
		shop_title_weight: 'Boutique - Titre du produit',
		shop_title_line_height: 'Boutique - Titre du produit',
		shop_title_letter_spacing: 'Boutique - Titre du produit',
		shop_title_color: 'Boutique - Titre du produit',
		shop_price_size: 'Boutique - Prix',
		shop_price_weight: 'Boutique - Prix',
		shop_price_line_height: 'Boutique - Prix',
		shop_price_letter_spacing: 'Boutique - Prix',
		shop_price_color: 'Boutique - Prix',
		shop_desc_size: 'Boutique - Description',
		shop_desc_weight: 'Boutique - Description',
		shop_desc_line_height: 'Boutique - Description',
		shop_desc_letter_spacing: 'Boutique - Description',
		shop_desc_color: 'Boutique - Description',
		shop_image_radius: 'Boutique - Images & grille',
		shop_image_margin: 'Boutique - Images & grille',
		shop_image_padding: 'Boutique - Images & grille',
		shop_card_footer_margin: 'Boutique - Pied de carte (prix)',
		shop_card_footer_padding: 'Boutique - Pied de carte (prix)',
		shop_products_per_page: 'Boutique - Pagination',
		shop_pagination_size: 'Boutique - Pagination',
		shop_pagination_weight: 'Boutique - Pagination',
		shop_pagination_color: 'Boutique - Pagination',
		shop_pagination_bg: 'Boutique - Pagination',
		shop_pagination_active_color: 'Boutique - Pagination',
		shop_pagination_active_bg: 'Boutique - Pagination',
		shop_pagination_gap: 'Boutique - Pagination',
		shop_pagination_padding: 'Boutique - Pagination',
		shop_pagination_margin: 'Boutique - Pagination',
		shop_pagination_radius: 'Boutique - Pagination',
		shop_pagination_border_width: 'Boutique - Pagination',
		shop_pagination_border_color: 'Boutique - Pagination',
		shop_pagination_justify: 'Boutique - Pagination',
		shop_pagination_align: 'Boutique - Pagination',
		shop_grid_gap: 'Boutique - Images & grille',
		shop_grid_columns: 'Boutique - Grille (colonnes)',
		shop_show_description: 'Boutique - Affichage',
		shop_show_add_button: 'Boutique - Affichage',
		shop_show_background_objects: 'Boutique - Fond',
		product_image_ratio: 'Images produit - Ratio',

		product_content_padding: 'Page produit - Contenu (texte)',
		product_content_margin: 'Page produit - Contenu (texte)',
		product_columns_gap: 'Page produit - Colonnes',
		product_title_size: 'Page produit - Titre',
		product_title_weight: 'Page produit - Titre',
		product_title_line_height: 'Page produit - Titre',
		product_title_letter_spacing: 'Page produit - Titre',
		product_title_color: 'Page produit - Titre',
		product_title_margin: 'Page produit - Titre',
		product_title_padding: 'Page produit - Titre',
		product_price_size: 'Page produit - Prix',
		product_price_weight: 'Page produit - Prix',
		product_price_line_height: 'Page produit - Prix',
		product_price_letter_spacing: 'Page produit - Prix',
		product_price_color: 'Page produit - Prix',
		product_price_margin: 'Page produit - Prix',
		product_price_padding: 'Page produit - Prix',
		product_description_size: 'Page produit - Description',
		product_description_weight: 'Page produit - Description',
		product_description_line_height: 'Page produit - Description',
		product_description_letter_spacing: 'Page produit - Description',
		product_description_color: 'Page produit - Description',
		product_description_margin: 'Page produit - Description',
		product_description_padding: 'Page produit - Description',
		product_image_radius: 'Page produit - Image',
		product_image_margin: 'Page produit - Image',
		product_image_padding: 'Page produit - Image',
		product_image_size: 'Page produit - Image',
		product_show_background_objects: 'Page produit - Fond',
		cart_title_size: 'Panier - Titre du produit',
		cart_title_weight: 'Panier - Titre du produit',
		cart_title_line_height: 'Panier - Titre du produit',
		cart_title_letter_spacing: 'Panier - Titre du produit',
		cart_title_color: 'Panier - Titre du produit',
		cart_price_size: 'Panier - Prix',
		cart_price_weight: 'Panier - Prix',
		cart_price_line_height: 'Panier - Prix',
		cart_price_letter_spacing: 'Panier - Prix',
		cart_price_color: 'Panier - Prix',
		cart_remove_size: 'Panier - Bouton Retirer',
		cart_image_radius: 'Panier - Liste & séparations',
		cart_separator_color: 'Panier - Liste & séparations',
		cart_separator_width: 'Panier - Liste & séparations',
		cart_line_bg: 'Panier - Liste & séparations',
		cart_list_bg: 'Panier - Conteneur liste',
		cart_list_blur: 'Panier - Conteneur liste',
		cart_list_radius: 'Panier - Conteneur liste',
		cart_list_padding: 'Panier - Conteneur liste',
		cart_notice_padding: 'Panier - Carte paiement annulé',
		cart_notice_border_width: 'Panier - Carte paiement annulé',
		cart_notice_border_color: 'Panier - Carte paiement annulé',
		cart_notice_bg: 'Panier - Carte paiement annulé',
		cart_notice_font_size: 'Panier - Carte paiement annulé',
		cart_total_bg: 'Panier - Ligne Total',
		cart_total_margin: 'Panier - Ligne Total',
		cart_total_padding: 'Panier - Ligne Total',
		cart_total_radius: 'Panier - Ligne Total',
		cart_line_total_size: 'Panier - Total de la ligne (quantité x prix)',
		cart_line_total_weight: 'Panier - Total de la ligne (quantité x prix)',
		cart_image_width: 'Panier - Image produit',
		cart_image_margin: 'Panier - Image produit',
		cart_image_padding: 'Panier - Image produit',
		cart_image_height: 'Panier - Image produit',
		cart_qty_btn_size: 'Panier - Boutons quantité (- +)',
		cart_qty_btn_radius: 'Panier - Boutons quantité (- +)',
		cart_total_size: 'Panier - Prix total',
		cart_total_weight: 'Panier - Prix total',
		cart_menu_font_size: 'Menu « Mon panier » - Texte',
		cart_menu_font_weight: 'Menu « Mon panier » - Texte',
		cart_menu_line_height: 'Menu « Mon panier » - Texte',
		cart_menu_letter_spacing: 'Menu « Mon panier » - Texte',
		cart_menu_color: 'Menu « Mon panier » - Texte',
		cart_menu_hover_color: 'Menu « Mon panier » - Texte',
		cart_menu_bg: 'Menu « Mon panier » - Fond & forme',
		cart_menu_hover_bg: 'Menu « Mon panier » - Fond & forme',
		cart_menu_radius: 'Menu « Mon panier » - Fond & forme',
		cart_menu_padding: 'Menu « Mon panier » - Espacements',
		cart_menu_margin: 'Menu « Mon panier » - Espacements',
		cart_menu_gap: 'Menu « Mon panier » - Espacements',
		cart_menu_icon_size: 'Menu « Mon panier » - Icône & badge',
		cart_menu_badge_size: 'Menu « Mon panier » - Icône & badge',
		cart_menu_badge_bg: 'Menu « Mon panier » - Icône & badge',
		cart_menu_badge_color: 'Menu « Mon panier » - Icône & badge',
		gallery_layout: "Galeries d'images",
		gallery_columns: "Galeries d'images",
		gallery_justify: "Galeries d'images",
		gallery_align: "Galeries d'images",
		gallery_gap: "Galeries d'images",
		text_color: 'Couleurs générales',
		background_color: 'Couleurs générales',
		heading_color: 'Couleurs générales',
		paragraph_color: 'Couleurs générales',
		link_color: 'Couleurs générales',
		link_hover_color: 'Couleurs générales',
		link_underline: 'Couleurs générales',
		header_bg: "En-tête & menu",
		header_text_color: "En-tête & menu",
		logo_hover_color: "En-tête & menu",
		menu_color: "En-tête & menu",
		menu_hover_color: "En-tête & menu",
		menu_hover_bg: "En-tête & menu",
		menu_item_bg: "En-tête & menu",
		menu_disabled_color: "En-tête & menu",
		footer_bg: 'Pied de page',
		footer_color: 'Pied de page',
		form_bg: 'Conteneur du formulaire',
		form_border_color: 'Conteneur du formulaire',
		form_border_width: 'Conteneur du formulaire',
		form_border_radius: 'Conteneur du formulaire',
		form_margin: 'Conteneur du formulaire',
		form_padding: 'Conteneur du formulaire',
		input_bg: 'Champs du formulaire',
		input_border_color: 'Champs du formulaire',
		input_text_color: 'Champs du formulaire',
		form_label_color: 'Champs du formulaire',
		form_placeholder_color: 'Champs du formulaire',
		form_help_color: 'Champs du formulaire',
		form_field_border_width: 'Champs du formulaire',
		form_field_radius: 'Champs du formulaire',
		form_field_padding: 'Champs du formulaire',
		form_field_margin: 'Champs du formulaire',
		form_field_gap: 'Champs du formulaire',
		form_text_size: 'Typographie — textes saisis',
		form_text_weight: 'Typographie — textes saisis',
		form_text_line_height: 'Typographie — textes saisis',
		form_text_letter_spacing: 'Typographie — textes saisis',
		form_placeholder_size: 'Typographie — placeholders',
		form_placeholder_weight: 'Typographie — placeholders',
		form_show_labels: 'Labels',
		form_label_size: 'Labels',
		form_label_weight: 'Labels',
		form_label_letter_spacing: 'Labels',
		form_label_margin: 'Labels',
		form_label_padding: 'Labels',
		form_focus_random: 'Focus des champs',
		form_focus_color: 'Focus des champs',
		font_display: 'Polices',
		font_body: 'Polices',
		font_accent: 'Polices',
		body_font_size: 'Texte courant',
		body_line_height: 'Texte courant',
		body_font_weight: 'Texte courant',
		paragraph_font_size: 'Paragraphes',
		paragraph_line_height: 'Paragraphes',
		paragraph_weight: 'Paragraphes',
		paragraph_shadow_color: 'Paragraphes',
		paragraph_shadow_opacity: 'Paragraphes',
		paragraph_shadow_x: 'Paragraphes',
		paragraph_shadow_y: 'Paragraphes',
		paragraph_shadow_blur: 'Paragraphes',
		heading_weight: 'Titres — réglages communs',
		heading_letter_spacing: 'Titres — réglages communs',
		heading_transform: 'Titres — réglages communs',
		heading_shadow_color: 'Ombres des titres (H1 à H6)',
		heading_shadow_opacity: 'Ombres des titres (H1 à H6)',
		heading_shadow_x: 'Ombres des titres (H1 à H6)',
		heading_shadow_y: 'Ombres des titres (H1 à H6)',
		heading_shadow_blur: 'Ombres des titres (H1 à H6)',
		footer_font_size: 'Pied de page',
		paragraph_margin: 'Paragraphes',
		paragraph_padding: 'Paragraphes',
		heading_margin: 'Titres — réglages communs (repli)',
		heading_padding: 'Titres — réglages communs (repli)',
		faq_item_margin: 'Questions FAQ',
		faq_item_padding: 'Questions FAQ',
		button_bg: 'Couleurs du bouton',
		button_color: 'Couleurs du bouton',
		button_border_color: 'Bordure',
		button_border_width: 'Bordure',
		button_padding: 'Dimensions',
		button_hover_bg: 'Couleurs au survol',
		button_hover_color: 'Couleurs au survol',
		button_hover_border_color: 'Couleurs au survol',
		button_transition: 'Transition',
		button_transition_easing: 'Transition',
		input_bg: 'Champs du formulaire',
		input_border_color: 'Champs du formulaire',
		input_text_color: 'Champs du formulaire',
		image_height: 'Hauteur des images',
		objects_opacity: 'Opacité & échelle globale',
		objects_scale: 'Opacité & échelle globale',
		object_1_scale: 'Échelle de chaque objet',
		object_2_scale: 'Échelle de chaque objet',
		object_3_scale: 'Échelle de chaque objet',
		object_4_scale: 'Échelle de chaque objet',
		object_1_x: 'Position des objets de fond (X / Y)',
		object_1_y: 'Position des objets de fond (X / Y)',
		object_2_x: 'Position des objets de fond (X / Y)',
		object_2_y: 'Position des objets de fond (X / Y)',
		object_3_x: 'Position des objets de fond (X / Y)',
		object_3_y: 'Position des objets de fond (X / Y)',
		object_4_x: 'Position des objets de fond (X / Y)',
		object_4_y: 'Position des objets de fond (X / Y)',
		parallax_speed_1: 'Vitesses de parallaxe',
		parallax_speed_2: 'Vitesses de parallaxe',
		parallax_speed_3: 'Vitesses de parallaxe',
		parallax_speed_4: 'Vitesses de parallaxe',
		editor_outlines: 'Mode édition',
		rolly_ease: 'Scroll Rolly',
		rolly_mouse_multiplier: 'Scroll Rolly',
		rolly_touch_multiplier: 'Scroll Rolly',
		rolly_parallax_heading: 'Décalage des éléments (parallaxe)',
		rolly_parallax_paragraph: 'Décalage des éléments (parallaxe)',
		rolly_parallax_image: 'Décalage des éléments (parallaxe)',
		rolly_parallax_gallery: 'Décalage des éléments (parallaxe)',
		rolly_parallax_list: 'Décalage des éléments (parallaxe)',
		rolly_parallax_buttons: 'Décalage des éléments (parallaxe)',
		scrollbar_width: 'Barre de défilement',
		scrollbar_width_mobile: 'Barre de défilement',
		scrollbar_hover_width: 'Barre de défilement',
		scrollbar_color: 'Barre de défilement',
		enabled: 'Séquence',
		dynamic: 'Dynamique',
		header_duration: 'Durée du header',
		header_stagger: 'Durée du header',
		background_delay: 'Objets de fond',
		background_stagger: 'Objets de fond',
		hover_enabled: 'Survol',
		colors_per_letter: 'Couleurs & harmonie',
		harmony: 'Couleurs & harmonie',
		base_color: 'Couleurs & harmonie',
		rotation_amplitude: 'Mouvement',
		vertical_amplitude: 'Mouvement',
		auto_enabled: 'Lancement automatique',
		auto_mode: 'Lancement automatique',
		auto_interval: 'Lancement automatique',
		auto_interval_min: 'Lancement automatique',
		auto_interval_max: 'Lancement automatique',
		blend_mode: 'Fond & fusion',
		color: 'Teintes',
		metal_color: 'Teintes',
		spectrum: 'Teintes',
		filter: 'Filtre',
		filter_size: 'Filtre',
		tile_size: 'Tuiles & géométrie',
		gap: 'Tuiles & géométrie',
		roundness: 'Tuiles & géométrie',
		bevel: 'Tuiles & géométrie',
		rotation: 'Tuiles & géométrie',
		scatter: 'Tuiles & géométrie',
		tilt: 'Tuiles & géométrie',
		swirl: 'Lumière & mouvement',
		ripple: 'Lumière & mouvement',
		bands: 'Lumière & mouvement',
		softness: 'Lumière & mouvement',
		intensity: 'Lumière & mouvement',
		saturation: 'Lumière & mouvement',
		glitter: 'Lumière & mouvement',
		sheen: 'Lumière & mouvement',
		grain: 'Lumière & mouvement',
		speed: 'Lumière & mouvement',
		variation: 'Lumière & mouvement',
		fade: 'Rendu & interactions',
		opacity: 'Rendu & interactions',
		fade_duration: 'Rendu & interactions',
		dpr: 'Rendu & interactions',
		intro: 'Rendu & interactions',
		mouse_interaction: 'Rendu & interactions',
		mouse_strength: 'Rendu & interactions',
		mouse_radius: 'Rendu & interactions',
		flip_on_click: 'Rendu & interactions',
		light_mode: 'Rendu & interactions',
		paused: 'Rendu & interactions'
	};

	const TAB_LABELS = {
		themes: 'Thèmes',
		identity: 'Identité',
		navigation: 'Navigation',
		pages: 'Pages',
		theme: 'Thème & mise en page',
		animations: 'Animations',
		seo: 'SEO',
		reservation: 'Réservation',
		achievements: 'Réalisations',
		emails: 'E-mails'
	};

	const achievementLayout = $derived(
		normalizeAchievements(editor.site?.achievements || {}).layout
	);

	function ensureAchievementsSettings() {
		if (!editor.site) return null;
		if (!editor.site.achievements || typeof editor.site.achievements !== 'object') {
			editor.site.achievements = normalizeAchievements(null);
		} else {
			const normalized = normalizeAchievements(editor.site.achievements);
			if (!editor.site.achievements.layout || typeof editor.site.achievements.layout !== 'object') {
				editor.site.achievements.layout = structuredClone(normalized.layout);
			}
			if (!Array.isArray(editor.site.achievements.items)) {
				editor.site.achievements.items = [];
			}
		}
		return editor.site.achievements;
	}

	function setAchievementLayout(key, value) {
		const settings = ensureAchievementsSettings();
		if (!settings) return;
		settings.layout[key] = value;
		touch();
	}

	function toggleAchievementRatio(ratio) {
		const settings = ensureAchievementsSettings();
		if (!settings) return;
		if (!settings.layout || typeof settings.layout !== 'object') {
			settings.layout = structuredClone(DEFAULT_ACHIEVEMENTS_LAYOUT);
		}
		const next = normalizeAchievements(settings).layout;
		const set = new Set(next.ratios || []);
		if (set.has(ratio)) {
			if (set.size <= 1) return;
			set.delete(ratio);
		} else {
			set.add(ratio);
		}
		settings.layout.ratios = ACHIEVEMENT_RATIO_OPTIONS.map(([value]) => value).filter((value) =>
			set.has(value)
		);
		touch();
	}

	function resetAchievementsLayout() {
		const settings = ensureAchievementsSettings();
		if (!settings) return;
		settings.layout = structuredClone(DEFAULT_ACHIEVEMENTS_LAYOUT);
		touch();
	}

	const JUSTIFY_OPTIONS = [
		['auto', 'Automatique'],
		['flex-start', 'Début'],
		['center', 'Centré'],
		['flex-end', 'Fin'],
		['space-between', 'Entre'],
		['space-around', 'Autour'],
		['space-evenly', 'Uniforme']
	];
	const ALIGN_OPTIONS = [
		['auto', 'Automatique'],
		['flex-start', 'Début'],
		['center', 'Centré'],
		['flex-end', 'Fin'],
		['stretch', 'Étiré']
	];

	const layoutFields = [
		{
			key: 'site_width_mode',
			label: 'Mode de largeur du site',
			kind: 'choice',
			options: [
				['full', 'Pleine largeur'],
				['fixed', 'Largeur fixe']
			]
		},
		{
			key: 'site_fixed_width',
			label: 'Largeur fixe du contenu',
			kind: 'number',
			min: 320,
			max: 2400,
			step: 10,
			unit: 'px',
			help: 'Utilisée quand le mode « Largeur fixe » est actif.',
			showIf: (t) => t.site_width_mode === 'fixed'
		},
		{ key: 'site_padding', label: 'Marges intérieures du site (padding)', kind: 'box', min: 0, max: 300, step: 2, unit: 'px' },
		{ key: 'main_gap', label: 'Espace entre les blocs', kind: 'number', min: 0, max: 600, step: 5, unit: 'px' },
		{
			key: 'header_width_mode',
			label: 'Largeur de l’en-tête',
			kind: 'choice',
			options: [
				['auto', 'Automatique'],
				['fixed', 'Largeur fixe']
			]
		},
		{
			key: 'header_fixed_width',
			label: 'Largeur fixe de l’en-tête',
			kind: 'number',
			min: 180,
			max: 900,
			step: 10,
			unit: 'px',
			showIf: (t) => t.header_width_mode === 'fixed'
		},
		{ key: 'header_padding', label: "Marges intérieures de l'en-tête", kind: 'box', min: 0, max: 300, step: 2, unit: 'px' }
	];

	const menuFields = [
		{
			key: 'header_layout',
			label: "Disposition de l'en-tête",
			kind: 'choice',
			options: [
				['grid', 'Grille (2 rangées)'],
				['list', 'Liste verticale'],
				['row', 'Liste horizontale']
			],
			help: 'Grille : logo/infos puis menu sur deux rangées. Liste verticale/horizontale : disposition flexible.'
		},
		{
			key: 'header_justify',
			label: "Répartition / justification de l'en-tête",
			kind: 'choice',
			options: JUSTIFY_OPTIONS,
			help: 'Grille et liste verticale : répartition verticale des blocs. Liste horizontale : répartition horizontale.'
		},
		{
			key: 'header_align',
			label: "Alignement transversal des blocs de l'en-tête",
			kind: 'choice',
			options: ALIGN_OPTIONS
		},
		{
			key: 'header_text_align',
			label: "Alignement du texte de l'en-tête",
			kind: 'choice',
			options: [
				['auto', 'Automatique'],
				['left', 'Gauche'],
				['center', 'Centré'],
				['right', 'Droite']
			]
		},
		{ key: 'header_gap', label: "Espace entre les blocs de l'en-tête", kind: 'number', min: 0, max: 200, step: 2, unit: 'px', help: '0 = automatique' },
		{
			key: 'menu_layout',
			label: 'Disposition du menu',
			kind: 'choice',
			options: [
				['list', 'Liste verticale'],
				['row', 'Liste horizontale'],
				['grid', 'Grille']
			]
		},
		{
			key: 'menu_columns',
			label: 'Colonnes de la grille du menu',
			kind: 'number',
			min: 1,
			max: 6,
			step: 1,
			showIf: (t) => t.menu_layout === 'grid'
		},
		{
			key: 'menu_justify',
			label: 'Répartition / justification du menu',
			kind: 'choice',
			options: JUSTIFY_OPTIONS,
			help: 'Espacement des liens sur l’axe principal (vertical en liste, horizontal en ligne/grille).'
		},
		{ key: 'logo_font_size', label: 'Taille du logo', kind: 'number', min: 0, max: 120, step: 1, unit: 'px', help: '0 = automatique / responsive' },
		{ key: 'logo_weight', label: 'Graisse du logo', kind: 'number', min: 100, max: 900, step: 10 },
		{ key: 'menu_width', label: 'Largeur du menu', kind: 'number', min: 0, max: 700, step: 5, unit: 'px', help: '0 = automatique' },
		{ key: 'menu_gap', label: 'Espace entre les liens', kind: 'number', min: 0, max: 200, step: 1, unit: 'px', help: '0 = automatique / responsive' },
		{ key: 'menu_font_size', label: 'Taille du texte du menu', kind: 'number', min: 0, max: 120, step: 1, unit: 'px', help: '0 = automatique / responsive' },
		{ key: 'menu_font_weight', label: 'Graisse du menu', kind: 'number', min: 100, max: 900, step: 10 },
		{ key: 'menu_letter_spacing', label: 'Interlettrage du menu', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px' },
		{
			key: 'menu_align',
			label: 'Alignement du menu (desktop)',
			kind: 'choice',
			options: [
				['left', 'Gauche'],
				['center', 'Centré'],
				['right', 'Droite']
			]
		},
		{
			key: 'menu_align_mobile',
			label: 'Alignement du menu (mobile)',
			kind: 'choice',
			options: [
				['left', 'Gauche'],
				['center', 'Centré'],
				['right', 'Droite']
			]
		},
		{ key: 'menu_item_padding', label: 'Marges intérieures des liens (padding)', kind: 'box', min: 0, max: 80, step: 1, unit: 'px' },
		{ key: 'menu_item_radius', label: 'Arrondi des liens du menu', kind: 'number', min: 0, max: 100, step: 1, unit: 'px' },
		{
			key: 'brand_info_align',
			label: 'Alignement du bloc identité',
			kind: 'choice',
			options: [
				['auto', 'Automatique'],
				['left', 'Gauche'],
				['center', 'Centré'],
				['right', 'Droite']
			]
		},
		{
			key: 'brand_info_gap',
			label: 'Espace entre les lignes (gap)',
			kind: 'number',
			min: 0,
			max: 200,
			step: 2,
			unit: 'px',
			help: '0 = automatique (20 px)'
		},
		{ key: 'brand_info_margin', label: 'Marges extérieures (margin)', kind: 'box', min: -300, max: 300, step: 2, unit: 'px' },
		{ key: 'brand_info_padding', label: 'Marges intérieures (padding)', kind: 'box', min: 0, max: 400, step: 2, unit: 'px' },
		{
			key: 'mobile_bar_height',
			label: 'Barre mobile - hauteur de la barre',
			kind: 'number',
			min: 36,
			max: 160,
			step: 1,
			unit: 'px',
			default: 56
		},
		{
			key: 'mobile_bar_hide_fade',
			label: 'Masquage - fondu (fade)',
			kind: 'choice',
			options: [
				[true, 'Oui'],
				[false, 'Non']
			]
		},
		{
			key: 'mobile_bar_hide_slide',
			label: 'Masquage - glissement (slide)',
			kind: 'choice',
			options: [
				[true, 'Oui'],
				[false, 'Non']
			]
		},
		{
			key: 'mobile_bar_show_fade',
			label: 'Réapparition - fondu (fade)',
			kind: 'choice',
			options: [
				[true, 'Oui'],
				[false, 'Non']
			]
		},
		{
			key: 'mobile_bar_show_slide',
			label: 'Réapparition - glissement (slide)',
			kind: 'choice',
			options: [
				[true, 'Oui'],
				[false, 'Non']
			]
		},
		{
			key: 'mobile_bar_hide_duration',
			label: 'Barre mobile - durée de masquage (descente)',
			kind: 'number',
			min: 0,
			max: 3000,
			step: 10,
			unit: 'ms',
			default: 700
		},
		{
			key: 'mobile_bar_show_duration',
			label: 'Barre mobile — durée de réapparition (remontée)',
			kind: 'number',
			min: 0,
			max: 3000,
			step: 10,
			unit: 'ms',
			default: 600
		},
		{
			key: 'mobile_bar_hide_delay',
			label: 'Barre mobile — délai avant masquage',
			kind: 'number',
			min: 0,
			max: 1000,
			step: 10,
			unit: 'ms',
			default: 0
		},
		{
			key: 'mobile_bar_show_delay',
			label: 'Barre mobile — délai avant réapparition',
			kind: 'number',
			min: 0,
			max: 1000,
			step: 10,
			unit: 'ms',
			default: 0
		},
		{
			key: 'mobile_bar_easing',
			label: 'Barre mobile — courbe d’animation',
			kind: 'choice',
			options: [
				['cubic-bezier(0.16, 1, 0.3, 1)', 'Fluide (expo)'],
				['cubic-bezier(0.22, 1, 0.36, 1)', 'Douce'],
				['cubic-bezier(0.33, 1, 0.68, 1)', 'Naturelle'],
				['ease-in-out', 'Ease in-out'],
				['ease', 'Ease'],
				['linear', 'Linéaire']
			]
		}
	];

	const spacingFields = [
		{ key: 'content_gap', label: 'Espace entre les éléments d’un bloc', kind: 'number', min: 0, max: 200, step: 2, unit: 'px' },
		{ key: 'paragraph_margin', label: 'Marges des paragraphes (margin)', kind: 'box', min: -300, max: 300, step: 1, unit: 'px' },
		{ key: 'paragraph_padding', label: 'Marges intérieures des paragraphes (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px' }
	];

	const faqSpacingFields = [
		{ key: 'faq_item_margin', label: 'Marges des questions FAQ (margin)', kind: 'box', min: -300, max: 300, step: 1, unit: 'px' },
		{ key: 'faq_item_padding', label: 'Marges intérieures des questions FAQ (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px' }
	];

	const headingCommonSpacingFields = [
		{ key: 'heading_margin', label: 'Marges des titres (repli commun)', kind: 'box', min: -300, max: 300, step: 1, unit: 'px' },
		{ key: 'heading_padding', label: 'Marges intérieures des titres (repli commun)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px' }
	];

	function headingSpacingFieldsFor(level) {
		return [
			{
				key: `${level}_margin`,
				label: 'Marges extérieures (margin)',
				kind: 'box',
				min: -300,
				max: 300,
				step: 1,
				unit: 'px'
			},
			{
				key: `${level}_padding`,
				label: 'Marges intérieures (padding)',
				kind: 'box',
				min: 0,
				max: 300,
				step: 1,
				unit: 'px'
			}
		];
	}

	const distributionFields = [
		{
			key: 'list_layout',
			label: 'Disposition des listes à puces',
			kind: 'choice',
			options: [
				['list', 'Liste verticale'],
				['row', 'Liste horizontale'],
				['grid', 'Grille']
			]
		},
		{
			key: 'list_columns',
			label: 'Colonnes de la grille (listes)',
			kind: 'number',
			min: 1,
			max: 6,
			step: 1,
			showIf: (t) => t.list_layout === 'grid'
		},
		{ key: 'list_justify', label: 'Répartition / justification des listes', kind: 'choice', options: JUSTIFY_OPTIONS },
		{ key: 'list_align', label: 'Alignement transversal des listes', kind: 'choice', options: ALIGN_OPTIONS },
		{ key: 'buttons_justify', label: 'Répartition / justification des boutons', kind: 'choice', options: JUSTIFY_OPTIONS },
		{ key: 'buttons_align', label: 'Alignement transversal des boutons', kind: 'choice', options: ALIGN_OPTIONS },
		{
			key: 'gallery_layout',
			label: 'Disposition des galeries d’images',
			kind: 'choice',
			options: [
				['row', 'Bande horizontale'],
				['grid', 'Grille'],
				['list', 'Liste verticale']
			]
		},
		{
			key: 'gallery_columns',
			label: 'Colonnes de la grille (galeries)',
			kind: 'number',
			min: 1,
			max: 6,
			step: 1,
			showIf: (t) => t.gallery_layout === 'grid'
		},
		{ key: 'gallery_justify', label: 'Répartition / justification des galeries', kind: 'choice', options: JUSTIFY_OPTIONS },
		{ key: 'gallery_align', label: 'Alignement transversal des galeries', kind: 'choice', options: ALIGN_OPTIONS },
		{ key: 'gallery_gap', label: 'Espace entre les images (galeries et duos)', kind: 'number', min: 0, max: 80, step: 2, unit: 'px', help: '0 = automatique' }
	];

	const colorFields = [
		{ key: 'text_color', label: 'Texte principal', kind: 'color', fallback: '#000000' },
		{ key: 'background_color', label: 'Fond de page', kind: 'color', fallback: '#ffffff' },
		{ key: 'heading_color', label: 'Titres', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'paragraph_color', label: 'Paragraphes', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'link_color', label: 'Liens', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'link_hover_color', label: 'Liens au survol', kind: 'color', allowAuto: true, fallback: 'link' },
		{ key: 'link_underline', label: 'Soulignement des liens', kind: 'color', fallback: '#000000' },
		{ key: 'header_bg', label: 'Fond de l’en-tête', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'header_text_color', label: 'Texte de l’en-tête', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'logo_hover_color', label: 'Logo au survol', kind: 'color', fallback: '#96f021' },
		{ key: 'menu_color', label: 'Liens du menu', kind: 'color', allowAuto: true, fallback: 'link' },
		{ key: 'menu_hover_color', label: 'Liens du menu au survol', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'menu_hover_bg', label: 'Fond des liens au survol', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'menu_item_bg', label: 'Fond des liens du menu', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'menu_disabled_color', label: 'Lien du menu grisé', kind: 'color', allowAuto: true, fallback: '#9ca3af' },
		{ key: 'footer_bg', label: 'Fond du pied de page', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'footer_color', label: 'Texte du pied de page', kind: 'color', allowAuto: true, fallback: 'text' }
	];

	const typoFields = [
		{ key: 'font_display', label: 'Police des titres', kind: 'font', help: 'Google Fonts, Fontshare ou polices système — téléchargées et servies en local.' },
		{ key: 'font_body', label: 'Police du texte', kind: 'font' },
		{ key: 'font_accent', label: 'Police des menus & boutons', kind: 'font' },
		{ key: 'body_font_size', label: 'Taille du texte général', kind: 'number', min: 0, max: 60, step: 1, unit: 'px', help: '0 = automatique / responsive' },
		{ key: 'body_line_height', label: 'Interligne général', kind: 'number', min: 0, max: 3, step: 0.05, help: '0 = automatique (1.8)' },
		{ key: 'body_font_weight', label: 'Graisse du texte', kind: 'number', min: 100, max: 900, step: 10 },
		{ key: 'paragraph_font_size', label: 'Taille des paragraphes', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', help: '0 = hérite du texte général' },
		{ key: 'paragraph_line_height', label: 'Interligne des paragraphes', kind: 'number', min: 0, max: 3, step: 0.05, help: '0 = hérite du texte général' },
		{ key: 'paragraph_weight', label: 'Graisse des paragraphes', kind: 'number', min: 100, max: 900, step: 10 },
		{ key: 'paragraph_shadow_color', label: 'Couleur de l’ombre des paragraphes', kind: 'color', allowAuto: true, fallback: '#000000', help: 'Propriété CSS : text-shadow (couleur, opacité, décalages X/Y, flou). Auto = pas d’ombre.' },
		{ key: 'paragraph_shadow_opacity', label: 'Opacité de l’ombre des paragraphes', kind: 'number', min: 0, max: 1, step: 0.05, default: 1 },
		{ key: 'paragraph_shadow_x', label: 'Décalage horizontal de l’ombre', kind: 'number', min: -50, max: 50, step: 1, unit: 'px', default: 2 },
		{ key: 'paragraph_shadow_y', label: 'Décalage vertical de l’ombre', kind: 'number', min: -50, max: 50, step: 1, unit: 'px', default: 2 },
		{ key: 'paragraph_shadow_blur', label: 'Flou de l’ombre', kind: 'number', min: 0, max: 50, step: 1, unit: 'px', default: 4 }
	];

	// Paramètres propres au niveau de titre sélectionné (H1 à H6) dans Typographie.
	function headingTypoFieldsFor(level) {
		const maxSize = level === 'h1' ? 300 : level === 'h2' ? 200 : 150;
		return [
			{ key: `${level}_font_size`, label: 'Taille', kind: 'number', min: 0, max: maxSize, step: 1, unit: 'px', help: '0 = automatique' },
			{ key: `${level}_weight`, label: 'Graisse', kind: 'number', min: 0, max: 900, step: 10, help: '0 = hérite du réglage commun' },
			{ key: `${level}_line_height`, label: 'Interligne', kind: 'number', min: 0, max: 3, step: 0.05, help: '0 = hérite du réglage général' },
			{ key: `${level}_letter_spacing`, label: 'Interlettrage', kind: 'number', min: -20, max: 40, step: 0.5, unit: 'px', help: '0 = hérite du réglage commun' },
			{ key: `${level}_transform`, label: 'Casse', kind: 'choice', options: HEADING_TRANSFORM_OPTIONS }
		];
	}

	const headingCommonTypoFields = [
		{ key: 'heading_weight', label: 'Graisse des titres', kind: 'number', min: 0, max: 900, step: 10, help: '0 = automatique' },
		{ key: 'heading_letter_spacing', label: 'Interlettrage des titres', kind: 'number', min: -20, max: 40, step: 0.5, unit: 'px', help: '0 = automatique' },
		{
			key: 'heading_transform',
			label: 'Casse des titres',
			kind: 'choice',
			options: [
				['none', 'Normale'],
				['uppercase', 'Majuscules'],
				['lowercase', 'Minuscules'],
				['capitalize', 'Capitales']
			]
		},
		{ key: 'heading_shadow_color', label: 'Couleur de l’ombre des titres', kind: 'color', allowAuto: true, fallback: '#000000', help: 'Propriété CSS : text-shadow (couleur, opacité, décalages X/Y, flou). Auto = pas d’ombre.' },
		{ key: 'heading_shadow_opacity', label: 'Opacité de l’ombre des titres', kind: 'number', min: 0, max: 1, step: 0.05, default: 1 },
		{ key: 'heading_shadow_x', label: 'Décalage horizontal de l’ombre des titres', kind: 'number', min: -50, max: 50, step: 1, unit: 'px', default: 2 },
		{ key: 'heading_shadow_y', label: 'Décalage vertical de l’ombre des titres', kind: 'number', min: -50, max: 50, step: 1, unit: 'px', default: 2 },
		{ key: 'heading_shadow_blur', label: 'Flou de l’ombre des titres', kind: 'number', min: 0, max: 50, step: 1, unit: 'px', default: 4 }
	];

	const typoFooterFields = [
		{ key: 'footer_font_size', label: 'Taille du pied de page', kind: 'number', min: 0, max: 60, step: 1, unit: 'px', help: '0 = automatique / responsive' }
	];

	const buttonNormalFields = [
		{ key: 'button_bg', label: 'Fond', kind: 'color', fallback: '#32373c' },
		{ key: 'button_color', label: 'Texte', kind: 'color', fallback: '#ffffff' },
		{ key: 'button_border_color', label: 'Bordure', kind: 'color', fallback: 'button' },
		{ key: 'button_border_width', label: 'Épaisseur de bordure', kind: 'box', min: 0, max: 12, step: 1, unit: 'px' },
		{ key: 'button_padding', label: 'Marges intérieures (padding)', kind: 'box', min: 0, max: 100, step: 1, unit: 'px' }
	];

	const buttonHoverFields = [
		{ key: 'button_hover_bg', label: 'Fond au survol', kind: 'color', fallback: '#ffa500' },
		{ key: 'button_hover_color', label: 'Texte au survol', kind: 'color', fallback: '#ffffff' },
		{ key: 'button_hover_border_color', label: 'Bordure au survol', kind: 'color', fallback: 'button' }
	];

	const buttonTransitionFields = [
		{ key: 'button_transition', label: 'Durée de la transition', kind: 'number', min: 0, max: 1200, step: 10, unit: 'ms' },
		{
			key: 'button_transition_easing',
			label: 'Courbe de transition',
			kind: 'choice',
			options: [
				['ease', 'Douce'],
				['ease-in-out', 'Fluide'],
				['cubic-bezier(0.16, 1, 0.3, 1)', 'Expo'],
				['cubic-bezier(0.33, 1, 0.68, 1)', 'Naturelle'],
				['linear', 'Linéaire']
			]
		}
	];

	const formFields = [
		// Conteneur du formulaire
		{ key: 'form_bg', label: 'Fond du formulaire', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'form_border_color', label: 'Couleur de la bordure du formulaire', kind: 'color', fallback: '#eeeeee' },
		{ key: 'form_border_width', label: 'Épaisseur de la bordure (bordure)', kind: 'box', min: 0, max: 20, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'form_border_radius', label: 'Arrondi du formulaire', kind: 'number', min: 0, max: 100, step: 1, unit: 'px', default: 0 },
		{ key: 'form_margin', label: 'Marges extérieures (margin)', kind: 'box', min: -200, max: 200, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'form_padding', label: 'Marges intérieures (padding)', kind: 'box', min: 0, max: 200, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		// Champs, labels et textes
		{ key: 'input_bg', label: 'Fond des champs', kind: 'color', fallback: '#ffffff' },
		{ key: 'input_border_color', label: 'Bordure des champs', kind: 'color', fallback: '#eeeeee' },
		{ key: 'input_text_color', label: 'Texte saisi / des champs', kind: 'color', fallback: '#777777' },
		{ key: 'form_label_color', label: 'Couleur des labels', kind: 'color', fallback: '#575757' },
		{ key: 'form_placeholder_color', label: 'Couleur des placeholders', kind: 'color', fallback: '#9a9a9a' },
		{ key: 'form_help_color', label: 'Couleur des textes d’aide', kind: 'color', fallback: '#575757' },
		{ key: 'form_field_border_width', label: 'Épaisseur de bordure des champs', kind: 'number', min: 0, max: 12, step: 1, unit: 'px', default: 1 },
		{ key: 'form_field_radius', label: 'Arrondi des champs', kind: 'number', min: 0, max: 120, step: 1, unit: 'px', default: 8 },
		{ key: 'form_field_padding', label: 'Marges intérieures des champs (padding)', kind: 'box', min: 0, max: 80, step: 1, unit: 'px', default: [8, 15, 8, 15] },
		{ key: 'form_field_margin', label: 'Marges extérieures des champs (margin)', kind: 'box', min: -80, max: 80, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'form_field_gap', label: 'Espace entre les champs (gap)', kind: 'number', min: 0, max: 120, step: 1, unit: 'px', default: 15 },
		// Typographie des textes saisis
		{ key: 'form_text_size', label: 'Taille du texte saisi', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', default: 0, help: '0 = taille des paragraphes' },
		{ key: 'form_text_weight', label: 'Graisse du texte saisi', kind: 'number', min: 0, max: 900, step: 10, default: 0, help: '0 = graisse des paragraphes' },
		{ key: 'form_text_line_height', label: 'Interligne du texte saisi', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne des paragraphes' },
		{ key: 'form_text_letter_spacing', label: 'Interlettrage du texte saisi', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		// Typographie des placeholders
		{ key: 'form_placeholder_size', label: 'Taille du placeholder', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', default: 0, help: '0 = taille des paragraphes' },
		{ key: 'form_placeholder_weight', label: 'Graisse du placeholder', kind: 'number', min: 0, max: 900, step: 10, default: 0, help: '0 = graisse des paragraphes' },
		// Labels
		{ key: 'form_show_labels', label: 'Afficher les labels', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']], default: true },
		{ key: 'form_label_size', label: 'Taille des labels', kind: 'number', min: 8, max: 60, step: 1, unit: 'px', default: 12 },
		{ key: 'form_label_weight', label: 'Graisse des labels', kind: 'number', min: 100, max: 900, step: 10, default: 500 },
		{ key: 'form_label_letter_spacing', label: 'Interlettrage des labels', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'form_label_margin', label: 'Marges extérieures des labels (margin)', kind: 'box', min: -80, max: 80, step: 1, unit: 'px', default: [0, 0, 4, 0] },
		{ key: 'form_label_padding', label: 'Marges intérieures des labels (padding)', kind: 'box', min: 0, max: 80, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		// Focus
		{ key: 'form_focus_random', label: 'Couleur de focus aléatoire (harmonie du logo)', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']], default: false },
		{ key: 'form_focus_color', label: 'Couleur de focus par défaut', kind: 'color', fallback: '#32373c' }
	];

	const shopFields = [
		// Marges générales des pages de la boutique (boutique, fiche produit, panier)
		{ key: 'shop_page_padding', label: 'Marges intérieures des pages boutique (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px', default: [32, 32, 32, 32] },
		{ key: 'shop_page_margin', label: 'Marges extérieures des pages boutique (margin)', kind: 'box', min: -200, max: 300, step: 1, unit: 'px', default: [8, 0, 8, 0] },
		// Page Boutique
		{ key: 'shop_title_size', label: 'Taille du titre du produit', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'shop_title_weight', label: 'Graisse du titre du produit', kind: 'number', min: 100, max: 900, step: 10, default: 600 },
		{ key: 'shop_title_line_height', label: 'Interligne du titre du produit', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'shop_title_letter_spacing', label: 'Interlettrage du titre du produit', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'shop_title_color', label: 'Couleur du titre du produit', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'shop_price_size', label: 'Taille du prix', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'shop_price_weight', label: 'Graisse du prix', kind: 'number', min: 100, max: 900, step: 10, default: 700, help: 'Gras par défaut (700)' },
		{ key: 'shop_price_line_height', label: 'Interligne du prix', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'shop_price_letter_spacing', label: 'Interlettrage du prix', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'shop_price_color', label: 'Couleur du prix', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'shop_desc_size', label: 'Taille de la description', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'shop_desc_weight', label: 'Graisse de la description', kind: 'number', min: 100, max: 900, step: 10, default: 400 },
		{ key: 'shop_desc_line_height', label: 'Interligne de la description', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'shop_desc_letter_spacing', label: 'Interlettrage de la description', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'shop_desc_color', label: 'Couleur de la description', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'shop_image_radius', label: 'Arrondi des images des produits', kind: 'number', min: 0, max: 300, step: 1, unit: 'px', default: 0, help: 'Non réglé = arrondi global des images ; 0 = coins carrés' },
		{ key: 'shop_image_margin', label: 'Marges extérieures des images (margin)', kind: 'box', min: -80, max: 200, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'shop_image_padding', label: 'Marges intérieures des images (padding)', kind: 'box', min: 0, max: 200, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'shop_grid_gap', label: 'Espace entre les produits', kind: 'number', min: 0, max: 120, step: 2, unit: 'px', default: 26, help: '0 = espace par défaut (26 px)' },
		{ key: 'shop_grid_columns', label: 'Nombre de colonnes des produits', kind: 'number', min: 1, max: 4, step: 1, default: 2 },
		{ key: 'shop_card_footer_margin', label: 'Pied de carte (prix) — marges extérieures (margin)', kind: 'box', min: -200, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'shop_card_footer_padding', label: 'Pied de carte (prix) — marges intérieures (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px', default: [4, 0, 0, 0] },
		// Pagination de la boutique
		{ key: 'shop_products_per_page', label: 'Nombre de produits par page', kind: 'number', min: 1, max: 100, step: 1, default: 12 },
		{ key: 'shop_pagination_size', label: 'Pagination — taille du texte', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'shop_pagination_weight', label: 'Pagination — graisse du texte', kind: 'number', min: 100, max: 900, step: 10, default: 600 },
		{ key: 'shop_pagination_color', label: 'Pagination — couleur du texte', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'shop_pagination_bg', label: 'Pagination — fond des boutons', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'shop_pagination_active_color', label: 'Pagination — couleur du bouton actif', kind: 'color', allowAuto: true, fallback: '#ffffff' },
		{ key: 'shop_pagination_active_bg', label: 'Pagination — fond du bouton actif', kind: 'color', allowAuto: true, fallback: 'button' },
		{ key: 'shop_pagination_gap', label: 'Pagination — espace entre les éléments (gap)', kind: 'number', min: 0, max: 100, step: 2, unit: 'px', default: 10, help: '0 = éléments collés' },
		{ key: 'shop_pagination_padding', label: 'Pagination — marges intérieures des boutons (padding)', kind: 'box', min: 0, max: 200, step: 1, unit: 'px', default: [8, 12, 8, 12] },
		{ key: 'shop_pagination_margin', label: 'Pagination — marges extérieures du bloc (margin)', kind: 'box', min: -200, max: 300, step: 1, unit: 'px', default: [24, 0, 0, 0] },
		{ key: 'shop_pagination_radius', label: 'Pagination — arrondi des boutons', kind: 'number', min: 0, max: 200, step: 1, unit: 'px', default: 8, help: '0 = coins carrés' },
		{ key: 'shop_pagination_border_width', label: 'Pagination — épaisseur de la bordure', kind: 'number', min: 0, max: 20, step: 1, unit: 'px', default: 0, help: '0 = sans bordure' },
		{ key: 'shop_pagination_border_color', label: 'Pagination — couleur de la bordure', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'shop_pagination_justify', label: 'Pagination — justification horizontale', kind: 'choice', options: JUSTIFY_OPTIONS.filter(([value]) => value !== 'auto'), default: 'center' },
		{ key: 'shop_pagination_align', label: 'Pagination — alignement vertical', kind: 'choice', options: ALIGN_OPTIONS.filter(([value]) => value !== 'auto'), default: 'center' },
		{ key: 'shop_show_description', label: 'Afficher la description des produits sur la page Boutique', kind: 'choice', options: [[true, 'Oui (affichée)'], [false, 'Non (masquée)']], default: true },
		{ key: 'shop_show_add_button', label: 'Afficher le bouton « Ajouter au panier » sur la page Boutique', kind: 'choice', options: [[true, 'Oui (affiché)'], [false, 'Non (masqué)']], default: true },
		{ key: 'shop_show_background_objects', label: 'Afficher les images de fond sur la page Boutique', kind: 'choice', options: [[true, 'Oui (visibles)'], [false, 'Non (masquées)']], default: true },
		{ key: 'product_image_ratio', label: 'Ratio des images produit', kind: 'choice', options: [['1 / 1', '1:1 (carré)'], ['4 / 3', '4:3 (paysage)'], ['3 / 4', '3:4 (portrait)'], ['16 / 9', '16:9'], ['3 / 2', '3:2'], ['2 / 3', '2:3']], default: '1 / 1' },
		// Page produit
		{ key: 'product_content_padding', label: 'Marges intérieures du contenu texte (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_content_margin', label: 'Marges extérieures du contenu texte (margin)', kind: 'box', min: -300, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_columns_gap', label: 'Espacement entre les colonnes image / texte (gap)', kind: 'number', min: 0, max: 300, step: 2, unit: 'px', default: 28, help: '0 = colonnes collées' },
		{ key: 'product_title_size', label: 'Taille du titre du produit', kind: 'number', min: 0, max: 200, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'product_title_weight', label: 'Graisse du titre du produit', kind: 'number', min: 100, max: 900, step: 10, default: 600 },
		{ key: 'product_title_line_height', label: 'Interligne du titre du produit', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'product_title_letter_spacing', label: 'Interlettrage du titre du produit', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'product_title_color', label: 'Couleur du titre du produit', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'product_title_margin', label: 'Marges extérieures du titre (margin)', kind: 'box', min: -300, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_title_padding', label: 'Marges intérieures du titre (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_price_size', label: 'Taille du prix', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'product_price_weight', label: 'Graisse du prix', kind: 'number', min: 100, max: 900, step: 10, default: 700, help: 'Gras par défaut (700)' },
		{ key: 'product_price_line_height', label: 'Interligne du prix', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'product_price_letter_spacing', label: 'Interlettrage du prix', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'product_price_color', label: 'Couleur du prix', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'product_price_margin', label: 'Marges extérieures du prix (margin)', kind: 'box', min: -300, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_price_padding', label: 'Marges intérieures du prix (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_description_size', label: 'Taille de la description du produit', kind: 'number', min: 0, max: 200, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'product_description_weight', label: 'Graisse de la description du produit', kind: 'number', min: 100, max: 900, step: 10, default: 400 },
		{ key: 'product_description_line_height', label: 'Interligne de la description du produit', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'product_description_letter_spacing', label: 'Interlettrage de la description du produit', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'product_description_color', label: 'Couleur de la description du produit', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'product_description_margin', label: 'Marges extérieures de la description (margin)', kind: 'box', min: -300, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_description_padding', label: 'Marges intérieures de la description (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_image_radius', label: "Arrondi image du produit", kind: 'number', min: 0, max: 300, step: 1, unit: 'px', default: 0, help: 'Non réglé = arrondi global des images ; 0 = coins carrés' },
		{ key: 'product_image_size', label: "Taille de l'image du produit (largeur)", kind: 'number', min: 0, max: 800, step: 10, unit: 'px', default: 0, help: "L'image occupe désormais toute la largeur disponible sur la fiche produit ; ce réglage est conservé pour compatibilité." },
		{ key: 'product_image_margin', label: 'Marges extérieures de l image (margin)', kind: 'box', min: -100, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_image_padding', label: 'Marges intérieures de l image (padding)', kind: 'box', min: 0, max: 300, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'product_show_background_objects', label: 'Afficher les images de fond sur la fiche produit', kind: 'choice', options: [[false, 'Non (masquées)'], [true, 'Oui (visibles)']], default: false },
		// Page panier
		{ key: 'cart_title_size', label: 'Taille du titre du produit', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'cart_title_weight', label: 'Graisse du titre du produit', kind: 'number', min: 100, max: 900, step: 10, default: 600 },
		{ key: 'cart_title_line_height', label: 'Interligne du titre du produit', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'cart_title_letter_spacing', label: 'Interlettrage du titre du produit', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'cart_title_color', label: 'Couleur du titre du produit', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'cart_price_size', label: 'Taille du prix', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'cart_price_weight', label: 'Graisse du prix', kind: 'number', min: 100, max: 900, step: 10, default: 600 },
		{ key: 'cart_price_line_height', label: 'Interligne du prix', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'cart_price_letter_spacing', label: 'Interlettrage du prix', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'cart_price_color', label: 'Couleur du prix', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'cart_remove_size', label: 'Taille du bouton Retirer', kind: 'number', min: 8, max: 60, step: 1, unit: 'px', default: 14 },
		{ key: 'cart_image_radius', label: 'Arrondi des images du panier', kind: 'number', min: 0, max: 300, step: 1, unit: 'px', default: 0, help: 'Non réglé = arrondi global des images ; 0 = coins carrés' },
		{ key: 'cart_separator_color', label: 'Couleur des séparateurs', kind: 'color', allowAuto: true, fallback: '#e9e4dc' },
		{ key: 'cart_separator_width', label: 'Epaisseur des séparateurs', kind: 'number', min: 0, max: 10, step: 1, unit: 'px', default: 1, help: '0 = masquer les séparateurs' },
		{ key: 'cart_line_bg', label: 'Fond de chaque ligne produit', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'cart_list_bg', label: 'Fond du conteneur de la liste', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'cart_list_blur', label: 'Flou d arrière-plan (backdrop blur)', kind: 'number', min: 0, max: 60, step: 1, unit: 'px', default: 0, help: '0 = aucun flou' },
		{ key: 'cart_list_radius', label: 'Arrondi du conteneur', kind: 'number', min: 0, max: 100, step: 1, unit: 'px', default: 0 },
		{ key: 'cart_list_padding', label: 'Marges intérieures du conteneur (padding)', kind: 'box', min: 0, max: 100, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		// Carte « paiement annulé »
		{ key: 'cart_notice_padding', label: 'Marges intérieures de la carte (padding)', kind: 'box', min: 0, max: 200, step: 1, unit: 'px', default: [12, 14, 12, 14] },
		{ key: 'cart_notice_border_width', label: 'Épaisseur de la bordure', kind: 'number', min: 0, max: 20, step: 1, unit: 'px', default: 1, help: '0 = sans bordure' },
		{ key: 'cart_notice_border_color', label: 'Couleur de la bordure', kind: 'color', allowAuto: true, fallback: 'text', help: 'Auto = bordure discrète du thème' },
		{ key: 'cart_notice_bg', label: 'Fond de la carte', kind: 'color', allowAuto: true, fallback: 'transparent', help: 'Auto = fond discret du thème' },
		{ key: 'cart_notice_font_size', label: 'Taille du texte', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'cart_line_total_size', label: 'Taille du total de la ligne', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'cart_line_total_weight', label: 'Graisse du total de la ligne', kind: 'number', min: 100, max: 900, step: 10, default: 700 },
		{ key: 'cart_image_width', label: "Largeur de l'image produit", kind: 'number', min: 24, max: 300, step: 2, unit: 'px', default: 96 },
		{ key: 'cart_image_height', label: "Hauteur de l'image produit", kind: 'number', min: 24, max: 300, step: 2, unit: 'px', default: 76 },
		{ key: 'cart_image_margin', label: 'Marges extérieures de l image (margin)', kind: 'box', min: -100, max: 200, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'cart_image_padding', label: 'Marges intérieures de l image (padding)', kind: 'box', min: 0, max: 150, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'cart_qty_btn_size', label: 'Taille des boutons - et +', kind: 'number', min: 18, max: 80, step: 1, unit: 'px', default: 30 },
		{ key: 'cart_qty_btn_radius', label: 'Arrondi des boutons - et +', kind: 'number', min: 0, max: 100, step: 1, unit: 'px', default: 15, help: '15 px = cercle pour un bouton de 30 px' },
		{ key: 'cart_total_size', label: 'Taille du prix total', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', default: 0, help: '0 = taille par défaut' },
		{ key: 'cart_total_weight', label: 'Graisse du prix total', kind: 'number', min: 100, max: 900, step: 10, default: 700 },
		{ key: 'cart_total_bg', label: 'Fond de la ligne Total', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'cart_total_radius', label: 'Arrondi de la ligne Total', kind: 'number', min: 0, max: 100, step: 1, unit: 'px', default: 0 },
		{ key: 'cart_total_margin', label: 'Marges extérieures de la ligne Total (margin)', kind: 'box', min: -100, max: 200, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'cart_total_padding', label: 'Marges intérieures de la ligne Total (padding)', kind: 'box', min: 0, max: 100, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		// Menu Mon panier
		{ key: 'cart_menu_font_size', label: 'Taille du texte', kind: 'number', min: 0, max: 120, step: 1, unit: 'px', default: 0, help: '0 = taille du menu principal' },
		{ key: 'cart_menu_font_weight', label: 'Graisse du texte', kind: 'number', min: 100, max: 900, step: 10, default: 700 },
		{ key: 'cart_menu_line_height', label: 'Interligne', kind: 'number', min: 0, max: 3, step: 0.05, default: 0, help: '0 = interligne par défaut' },
		{ key: 'cart_menu_letter_spacing', label: 'Interlettrage', kind: 'number', min: -10, max: 30, step: 0.5, unit: 'px', default: 0, help: '0 = normal' },
		{ key: 'cart_menu_color', label: 'Couleur du texte', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'cart_menu_hover_color', label: 'Couleur du texte au survol', kind: 'color', allowAuto: true, fallback: 'link' },
		{ key: 'cart_menu_bg', label: 'Fond', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'cart_menu_hover_bg', label: 'Fond au survol', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'cart_menu_radius', label: 'Arrondi', kind: 'number', min: 0, max: 200, step: 1, unit: 'px', default: 8 },
		{ key: 'cart_menu_margin', label: 'Décalage supplémentaire (marge)', kind: 'box', min: -200, max: 200, step: 1, unit: 'px', default: [0, 0, 0, 0] },
		{ key: 'cart_menu_padding', label: 'Marges intérieures (padding)', kind: 'box', min: 0, max: 80, step: 1, unit: 'px', default: [6, 10, 6, 10] },
		{ key: 'cart_menu_gap', label: 'Espace entre icône, texte et badge', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', default: 8 },
		{ key: 'cart_menu_icon_size', label: 'Taille icone panier', kind: 'number', min: 8, max: 80, step: 1, unit: 'px', default: 22 },
		{ key: 'cart_menu_badge_size', label: 'Taille du badge (nombre)', kind: 'number', min: 12, max: 80, step: 1, unit: 'px', default: 22 },
		{ key: 'cart_menu_badge_bg', label: 'Fond du badge', kind: 'color', allowAuto: true, fallback: 'button' },
		{ key: 'cart_menu_badge_color', label: 'Couleur du texte du badge', kind: 'color', allowAuto: true, fallback: '#ffffff' }
	];

	const imageFields = [
		{
			key: 'image_height',
			label: 'Hauteur des images (réglage général)',
			kind: 'number',
			min: 0,
			max: 1200,
			step: 5,
			unit: 'px',
			default: 0,
			help: '0 = hauteur automatique (format de l’image : 16:9, 1:1 ou 3:4 selon le bloc). Sert aussi de repli aux groupes ci-dessous lorsque leur hauteur est à 0.'
		},
		{
			key: 'image_height_1col',
			label: 'Hauteur — images seules (groupe 1 colonne)',
			kind: 'number',
			min: 0,
			max: 1200,
			step: 5,
			unit: 'px',
			default: 0,
			help: '0 = reprend la hauteur générale / automatique'
		},
		{
			key: 'image_height_2col',
			label: 'Hauteur — groupe 2 colonnes (duo, galerie 2 colonnes)',
			kind: 'number',
			min: 0,
			max: 1200,
			step: 5,
			unit: 'px',
			default: 0,
			help: '0 = reprend la hauteur générale / automatique'
		},
		{
			key: 'image_height_3col',
			label: 'Hauteur — groupe 3 colonnes (galerie 3 colonnes)',
			kind: 'number',
			min: 0,
			max: 1200,
			step: 5,
			unit: 'px',
			default: 0,
			help: '0 = reprend la hauteur générale / automatique'
		}
	];

	// Arrondis des boutons et des images, réglables séparément pour bureau et mobile.
	const radiusFields = [
		{
			key: 'button_radius',
			label: 'Arrondi des boutons',
			kind: 'number',
			min: 0,
			max: 120,
			step: 1,
			unit: 'px',
			default: 8,
			help: '0 = coins carrés'
		},
		{
			key: 'image_radius',
			label: 'Arrondi des images',
			kind: 'number',
			min: 0,
			max: 300,
			step: 1,
			unit: 'px',
			help: '0 = arrondi automatique (10 à 20 px selon l’écran)'
		}
	];

	const objectFields = [
		{ key: 'objects_opacity', label: 'Opacité des objets de fond', kind: 'number', min: 0, max: 1, step: 0.05 },
		{ key: 'objects_scale', label: 'Échelle globale des objets de fond', kind: 'number', min: 0.2, max: 2, step: 0.05 },
		{ key: 'object_1_scale', label: 'Objet 1 (rond) — échelle', kind: 'number', min: 0.2, max: 3, step: 0.05, default: 1, help: '1 = échelle normale' },
		{ key: 'object_2_scale', label: 'Objet 2 (croix) — échelle', kind: 'number', min: 0.2, max: 3, step: 0.05, default: 1, help: '1 = échelle normale' },
		{ key: 'object_3_scale', label: 'Objet 3 (lézard) — échelle', kind: 'number', min: 0.2, max: 3, step: 0.05, default: 1, help: '1 = échelle normale' },
		{ key: 'object_4_scale', label: 'Objet 4 (Vierge) — échelle', kind: 'number', min: 0.2, max: 3, step: 0.05, default: 1, help: '1 = échelle normale' },
		{ key: 'object_1_x', label: 'Objet 1 (rond) — position X', kind: 'number', min: -600, max: 600, step: 2, unit: 'px' },
		{ key: 'object_1_y', label: 'Objet 1 (rond) — position Y', kind: 'number', min: -600, max: 600, step: 2, unit: 'px' },
		{ key: 'object_2_x', label: 'Objet 2 (croix) — position X', kind: 'number', min: -600, max: 600, step: 2, unit: 'px' },
		{ key: 'object_2_y', label: 'Objet 2 (croix) — position Y', kind: 'number', min: -600, max: 600, step: 2, unit: 'px' },
		{ key: 'object_3_x', label: 'Objet 3 (lézard) — position X', kind: 'number', min: -600, max: 600, step: 2, unit: 'px' },
		{ key: 'object_3_y', label: 'Objet 3 (lézard) — position Y', kind: 'number', min: -600, max: 600, step: 2, unit: 'px' },
		{ key: 'object_4_x', label: 'Objet 4 (Vierge) — position X', kind: 'number', min: -600, max: 600, step: 2, unit: 'px' },
		{ key: 'object_4_y', label: 'Objet 4 (Vierge) — position Y', kind: 'number', min: -600, max: 600, step: 2, unit: 'px' },
		{ key: 'parallax_speed_1', label: 'Objet 1 (rond) - vitesse parallaxe', kind: 'number', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_2', label: 'Objet 2 (croix) — vitesse parallaxe', kind: 'number', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_3', label: 'Objet 3 (lézard) — vitesse parallaxe', kind: 'number', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_4', label: 'Objet 4 (Vierge) — vitesse parallaxe', kind: 'number', min: 0, max: 0.8, step: 0.02 }
	];

	const rollyFields = [
		{ key: 'rolly_ease', label: 'Douceur du scroll (ease)', kind: 'number', min: 0.02, max: 0.4, step: 0.01 },
		{ key: 'rolly_mouse_multiplier', label: 'Sensibilité souris / molette', kind: 'number', min: 0.2, max: 3, step: 0.1 },
		{ key: 'rolly_touch_multiplier', label: 'Sensibilité tactile', kind: 'number', min: 0.5, max: 4, step: 0.1 },
		{ key: 'rolly_parallax_heading', label: 'Titres', kind: 'number', min: -0.6, max: 0.6, step: 0.02 },
		{ key: 'rolly_parallax_paragraph', label: 'Paragraphes', kind: 'number', min: -0.6, max: 0.6, step: 0.02 },
		{ key: 'rolly_parallax_image', label: 'Images', kind: 'number', min: -0.6, max: 0.6, step: 0.02 },
		{ key: 'rolly_parallax_gallery', label: 'Galeries', kind: 'number', min: -0.6, max: 0.6, step: 0.02 },
		{ key: 'rolly_parallax_list', label: 'Listes', kind: 'number', min: -0.6, max: 0.6, step: 0.02 },
		{ key: 'rolly_parallax_buttons', label: 'Boutons', kind: 'number', min: -0.6, max: 0.6, step: 0.02 },
		{ key: 'scrollbar_width', label: 'Largeur de la poignée de scroll', kind: 'number', min: 4, max: 40, step: 1, unit: 'px' },
		{
			key: 'scrollbar_width_mobile',
			label: 'Largeur de la poignée sur mobile (0 = cachée)',
			kind: 'number',
			min: 0,
			max: 40,
			step: 1,
			unit: 'px',
			default: 2
		},
		{ key: 'scrollbar_hover_width', label: 'Largeur au survol', kind: 'number', min: 4, max: 60, step: 1, unit: 'px' },
		{ key: 'scrollbar_color', label: 'Couleur de la poignée de scroll', kind: 'color', fallback: '#32373c' }
	];

	const CORE_PALETTE_IDS = new Set([
		'text',
		'background',
		'heading',
		'link',
		'button',
		'button-text',
		'hover',
		'logo-hover',
		'input-bg',
		'input-border',
		'input-text',
		'scrollbar',
		'halo-base',
		'halo-metal'
	]);

	const ANIM_ELEMENT_OPTIONS = [
		['menu', 'Menu'],
		['heading', 'Titres'],
		['paragraph', 'Paragraphes'],
		['link', 'Liens']
	];
	const ANIM_STATE_OPTIONS = [
		['normal', 'Normal'],
		['hover', 'Survol']
	];
	const ANIM_EASING_OPTIONS = [
		['fluid', 'Fluide'],
		['soft', 'Doux'],
		['natural', 'Naturel'],
		['linear', 'Linéaire'],
		['stop6', 'Stop motion 6'],
		['stop12', 'Stop motion 12']
	];
	const HARMONY_OPTIONS = [
		['analogous', 'Analogues'],
		['complementary', 'Complémentaires'],
		['split', 'Complémentaires divisées'],
		['triadic', 'Triadiques'],
		['tetradic', 'Tétradiques'],
		['square', 'Carrées']
	];
	const INTRO_APPEAR_EASE_OPTIONS = [
		['back.out(2.2)', 'Rebond (back.out)'],
		['back.out(1.6)', 'Rebond doux'],
		['power3.out', 'Fluide'],
		['power2.out', 'Doux']
	];
	const INTRO_POP_EASE_OPTIONS = [
		['back.out(2.6)', 'Rebond (back.out)'],
		['back.out(1.8)', 'Rebond doux'],
		['power3.out', 'Fluide'],
		['power2.out', 'Doux']
	];
	const INTRO_SHRINK_EASE_OPTIONS = [
		['back.in(1.7)', 'Élastique (back.in)'],
		['back.in(2.4)', 'Très élastique'],
		['power2.in', 'Accélération'],
		['power3.in', 'Accélération forte'],
		['elastic.in(1, 0.4)', 'Élastique marqué']
	];
	const INTRO_FLIGHT_EASE_OPTIONS = [
		['elastic.out(1, 0.62)', 'Élastique'],
		['elastic.out(1, 0.45)', 'Très élastique'],
		['elastic.out(1, 0.8)', 'Élastique doux'],
		['back.out(1.8)', 'Rebond'],
		['power3.out', 'Fluide']
	];
	const BLEND_MODE_OPTIONS = [
		['normal', 'Normal'],
		['multiply', 'Produit (multiply)'],
		['screen', 'Écran (screen)'],
		['overlay', 'Incrustation (overlay)'],
		['darken', 'Obscurcir (darken)'],
		['lighten', 'Éclaircir (lighten)'],
		['color-dodge', 'Densité couleur + (color-dodge)'],
		['color-burn', 'Densité couleur - (color-burn)'],
		['hard-light', 'Lumière crue (hard-light)'],
		['soft-light', 'Lumière douce (soft-light)'],
		['difference', 'Différence'],
		['exclusion', 'Exclusion'],
		['hue', 'Teinte'],
		['saturation', 'Saturation'],
		['color', 'Couleur'],
		['luminosity', 'Luminosité']
	];
	const HALO_PRESET_DEFAULTS = {
		chrome: {},
		prism: { metal_color: '#c8cdd8', scatter: 0.12, tilt: 0.12, bands: 1, intensity: 1, saturation: 1, glitter: 0.4, sheen: 0.5 },
		gold: { metal_color: '#f0c674', spectrum: 'warm', tile_size: 1.25, roundness: 0.22, ripple: 0.45, swirl: 0.8, sheen: 0.9, glitter: 0.55, scatter: 0.12, tilt: 0.12, bands: 1, intensity: 1, saturation: 1 },
		opal: { metal_color: '#f2e9e2', spectrum: 'pearl', saturation: 0.85, tile_size: 1.7, gap: 0.05, roundness: 0.35, bevel: 0.6, swirl: 0.65, bands: 0.8, ripple: 0.35, glitter: 0.25, speed: 0.35 },
		glacier: { metal_color: '#cfe3ff', spectrum: 'cool', tile_size: 0.75, rotation: 45, tilt: 0.2, ripple: 0.9, bands: 1.2, glitter: 0.5, scatter: 0.12, intensity: 1, saturation: 1, sheen: 0.5 },
		shatter: { metal_color: '#c8cdd8', tile_size: 0.6, gap: 0.12, roundness: 0.25, scatter: 1, tilt: 0.3, ripple: 0, glitter: 0.6, speed: 0.7, bands: 1, intensity: 1, saturation: 1, sheen: 0.5 }
	};
	const HALO_PRESET_OPTIONS = [
		['chrome', 'Chrome'],
		['prism', 'Prism'],
		['gold', 'Gold'],
		['opal', 'Opal'],
		['glacier', 'Glacier'],
		['shatter', 'Shatter']
	];

	const statePropertyFields = [
		{ key: 'color', label: 'Couleur', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'background', label: 'Fond', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'translate_x', label: 'Déplacement horizontal', kind: 'number', min: -200, max: 200, step: 1, unit: 'px' },
		{ key: 'translate_y', label: 'Déplacement vertical', kind: 'number', min: -200, max: 200, step: 1, unit: 'px' },
		{ key: 'scale', label: 'Échelle', kind: 'number', min: 0.5, max: 2, step: 0.02 },
		{ key: 'rotate', label: 'Rotation', kind: 'number', min: -180, max: 180, step: 1, unit: '°' },
		{ key: 'opacity', label: 'Opacité', kind: 'number', min: 0, max: 1, step: 0.05 },
	];

	const pageAnimationFields = [
		{ key: 'enabled', label: 'Animation d’entrée activée', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'dynamic', label: 'Dynamique', kind: 'dynamic' },
		{ key: 'header_duration', label: 'Durée d’apparition du header', kind: 'number', min: 100, max: 3000, step: 10, unit: 'ms' },
		{ key: 'header_stagger', label: 'Décalage entre éléments du header', kind: 'number', min: 0, max: 800, step: 10, unit: 'ms' },
		{ key: 'content_duration', label: 'Durée d’apparition du contenu', kind: 'number', min: 40, max: 4000, step: 10, unit: 'ms' },
		{ key: 'content_stagger', label: 'Décalage entre éléments du contenu', kind: 'number', min: 0, max: 800, step: 10, unit: 'ms' },
		{ key: 'exit_enabled', label: 'Animation de sortie de page activée', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'exit_duration', label: 'Durée de disparition d’un élément', kind: 'number', min: 80, max: 2000, step: 10, unit: 'ms' },
		{ key: 'exit_stagger', label: 'Décalage entre éléments (haut → bas)', kind: 'number', min: 0, max: 400, step: 5, unit: 'ms' },
		{ key: 'background_delay', label: 'Délai des images de fond après le contenu', kind: 'number', min: 0, max: 2000, step: 10, unit: 'ms' },
		{ key: 'background_stagger', label: 'Décalage entre images de fond', kind: 'number', min: 0, max: 800, step: 10, unit: 'ms' }
	];

	const editionFields = [
		{
			key: 'editor_outlines',
			label: 'Contours pointillés des éléments modifiables',
			kind: 'choice',
			options: [
				['hover', 'Au survol / à la demande'],
				['always', 'Toujours visibles'],
				['never', 'Jamais']
			],
			default: 'hover'
		}
	];

	const titleAnimationFields = [
		{ key: 'load_enabled', label: 'Animer les titres H1 au chargement de chaque page', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'hover_enabled', label: 'Animer les titres H1 au survol', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'dynamic', label: 'Dynamique (durée, délai, stagger, easing)', kind: 'dynamic' },
		{ key: 'colors_per_letter', label: 'Nombre de couleurs par lettre', kind: 'number', min: 2, max: 12, step: 1, default: 4 },
		{ key: 'harmony', label: 'Mode harmonique', kind: 'choice', options: HARMONY_OPTIONS },
		{ key: 'base_color', label: 'Couleur de base de l’harmonie', kind: 'color', fallback: '#96f021' },
		{ key: 'rotation_amplitude', label: 'Amplitude de rotation aléatoire', kind: 'number', min: 0, max: 180, step: 1, unit: '°', default: 24 },
		{ key: 'vertical_amplitude', label: 'Amplitude de déplacement vertical aléatoire', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', default: 10 }
	];

	const introAnimationFields = [
		{ key: 'enabled', label: "Activer l'introduction", kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'background_color', label: 'Fond de l’introduction', kind: 'color', fallback: '#ffffff' },
		{ key: 'logo_size', label: 'Taille du logo d’introduction', kind: 'number', min: 20, max: 500, step: 1, unit: 'px', default: 140 },
		{ key: 'start_delay', label: 'Délai avant le début', kind: 'number', min: 0, max: 3000, step: 10, unit: 'ms', default: 0 },
		{ key: 'appear_duration', label: 'Durée d’apparition d’une lettre', kind: 'number', min: 50, max: 2000, step: 10, unit: 'ms', default: 420 },
		{ key: 'appear_stagger', label: 'Décalage entre les lettres', kind: 'number', min: 0, max: 300, step: 5, unit: 'ms', default: 66 },
		{ key: 'appear_start_scale', label: 'Échelle de départ des lettres', kind: 'number', min: 0.1, max: 1.5, step: 0.05, default: 0.55 },
		{ key: 'appear_start_y', label: 'Décalage vertical de départ', kind: 'number', min: 0, max: 200, step: 1, unit: 'px', default: 18 },
		{ key: 'appear_ease', label: 'Courbe d’apparition', kind: 'choice', options: INTRO_APPEAR_EASE_OPTIONS },
		{ key: 'color_duration', label: 'Durée du cycle couleurs & amplitudes', kind: 'number', min: 50, max: 3000, step: 10, unit: 'ms', default: 420 },
		{ key: 'settle_duration', label: 'Durée du retour au repos (amplitudes)', kind: 'number', min: 0, max: 2000, step: 10, unit: 'ms', default: 350 },
		{ key: 'colors_per_letter', label: 'Nombre de couleurs par lettre', kind: 'number', min: 2, max: 12, step: 1, default: 4 },
		{ key: 'dynamic', label: 'Dynamique (courbe des couleurs et mouvements)', kind: 'dynamic' },
		{ key: 'harmony', label: 'Mode harmonique', kind: 'choice', options: HARMONY_OPTIONS },
		{ key: 'base_color', label: 'Couleur de base de l’harmonie', kind: 'color', fallback: '#96f021' },
		{ key: 'rotation_amplitude', label: 'Amplitude de rotation aléatoire', kind: 'number', min: 0, max: 180, step: 1, unit: '°', default: 24 },
		{ key: 'vertical_amplitude', label: 'Amplitude de déplacement vertical aléatoire', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', default: 10 },
		{ key: 'desktop_hold_delay', label: 'Pause avant la sortie', kind: 'number', min: 0, max: 2000, step: 10, unit: 'ms', default: 140 },
		{ key: 'desktop_pop_scale', label: 'Agrandissement cartoon (échelle)', kind: 'number', min: 1, max: 2.5, step: 0.01, default: 1.14 },
		{ key: 'desktop_pop_duration', label: 'Durée de l’agrandissement', kind: 'number', min: 40, max: 1000, step: 10, unit: 'ms', default: 200 },
		{ key: 'desktop_pop_stagger', label: 'Décalage entre lettres (agrandissement)', kind: 'number', min: 0, max: 200, step: 1, unit: 'ms', default: 0 },
		{ key: 'desktop_pop_ease', label: 'Courbe de l’agrandissement', kind: 'choice', options: INTRO_POP_EASE_OPTIONS },
		{ key: 'desktop_shrink_delay', label: 'Délai entre agrandissement et réduction (par lettre)', kind: 'number', min: 0, max: 2000, step: 10, unit: 'ms', default: 0 },
		{ key: 'desktop_shrink_duration', label: 'Durée de réduction d’une lettre', kind: 'number', min: 80, max: 3000, step: 10, unit: 'ms', default: 600 },
		{ key: 'desktop_shrink_stagger', label: 'Décalage entre lettres (réduction)', kind: 'number', min: 0, max: 200, step: 1, unit: 'ms', default: 12 },
		{ key: 'desktop_shrink_ease', label: 'Courbe de réduction', kind: 'choice', options: INTRO_SHRINK_EASE_OPTIONS },
		{ key: 'desktop_overlay_fade', label: 'Durée du fondu de sortie', kind: 'number', min: 0, max: 2000, step: 10, unit: 'ms', default: 160 },
		{ key: 'mobile_flight_delay', label: 'Pause avant l’envol', kind: 'number', min: 0, max: 2000, step: 10, unit: 'ms', default: 100 },
		{ key: 'mobile_flight_duration', label: 'Durée du vol d’une lettre', kind: 'number', min: 80, max: 3000, step: 10, unit: 'ms', default: 840 },
		{ key: 'mobile_flight_stagger', label: 'Décalage entre lettres (vol)', kind: 'number', min: 0, max: 300, step: 1, unit: 'ms', default: 55 },
		{ key: 'mobile_flight_ease', label: 'Courbe de l’envol', kind: 'choice', options: INTRO_FLIGHT_EASE_OPTIONS },
		{ key: 'mobile_overlay_fade', label: 'Durée du fondu de sortie mobile', kind: 'number', min: 0, max: 2000, step: 10, unit: 'ms', default: 220 },
		{ key: 'mobile_flight_header_delay', label: 'Délai entre l’envol et le départ de l’animation du header', kind: 'number', min: 0, max: 5000, step: 10, unit: 'ms', default: 0, help: 'L’overlay reste posé sur le logo pendant ce délai, puis l’animation du header et le fondu de sortie mobile démarrent ensemble.' }
	];

	const logoAnimationFields = [
		{ key: 'hover_enabled', label: 'Animation au survol activée', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'links_enabled', label: 'Animer tous les liens comme le logo', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'links_amplitude_divisor', label: 'Diviseur d’amplitude pour les liens', kind: 'number', min: 1, max: 10, step: 0.5, default: 2 },
		{ key: 'mobile_continuous', label: 'Logo animé en continu sur mobile', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{
			key: 'mobile_auto_enabled',
			label: 'Lancement automatique sur mobile',
			kind: 'choice',
			options: [[true, 'Oui'], [false, 'Non']],
			showIf: (t) => t.mobile_continuous === false
		},
		{
			key: 'mobile_auto_mode',
			label: 'Mode de lancement automatique mobile',
			kind: 'choice',
			options: [['regular', 'Régulier'], ['irregular', 'Irrégulier']],
			showIf: (t) => t.mobile_continuous === false && t.mobile_auto_enabled !== false
		},
		{
			key: 'mobile_auto_interval',
			label: 'Intervalle régulier mobile',
			kind: 'number',
			min: 1,
			max: 300,
			step: 1,
			unit: 's',
			default: 6,
			showIf: (t) =>
				t.mobile_continuous === false &&
				t.mobile_auto_enabled !== false &&
				(t.mobile_auto_mode || 'irregular') !== 'irregular'
		},
		{
			key: 'mobile_auto_interval_min',
			label: 'Intervalle minimum mobile (irrégulier)',
			kind: 'number',
			min: 1,
			max: 300,
			step: 1,
			unit: 's',
			default: 3,
			showIf: (t) =>
				t.mobile_continuous === false &&
				t.mobile_auto_enabled !== false &&
				(t.mobile_auto_mode || 'irregular') === 'irregular'
		},
		{
			key: 'mobile_auto_interval_max',
			label: 'Intervalle maximum mobile (irrégulier)',
			kind: 'number',
			min: 1,
			max: 300,
			step: 1,
			unit: 's',
			default: 10,
			showIf: (t) =>
				t.mobile_continuous === false &&
				t.mobile_auto_enabled !== false &&
				(t.mobile_auto_mode || 'irregular') === 'irregular'
		},
		{ key: 'dynamic', label: 'Dynamique (durée, délai, stagger, easing)', kind: 'dynamic' },
		{ key: 'colors_per_letter', label: 'Nombre de couleurs par lettre', kind: 'number', min: 2, max: 12, step: 1 },
		{ key: 'harmony', label: 'Mode harmonique', kind: 'choice', options: HARMONY_OPTIONS },
		{ key: 'rotation_amplitude', label: 'Amplitude de rotation aléatoire', kind: 'number', min: 0, max: 180, step: 1, unit: '°' },
		{ key: 'vertical_amplitude', label: 'Amplitude de déplacement vertical aléatoire', kind: 'number', min: 0, max: 80, step: 1, unit: 'px' },
		{ key: 'base_color', label: 'Couleur de base de l’harmonie', kind: 'color', fallback: '#96f021' },
		{ key: 'auto_enabled', label: 'Lancement automatique', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'auto_mode', label: 'Mode de lancement automatique', kind: 'choice', options: [['regular', 'Régulier'], ['irregular', 'Irrégulier']], showIf: (t) => Boolean(t.auto_enabled) },
		{ key: 'auto_interval', label: 'Intervalle régulier', kind: 'number', min: 1, max: 300, step: 1, unit: 's', showIf: (t) => Boolean(t.auto_enabled) && t.auto_mode !== 'irregular' },
		{ key: 'auto_interval_min', label: 'Intervalle minimum (irrégulier)', kind: 'number', min: 1, max: 300, step: 1, unit: 's', showIf: (t) => Boolean(t.auto_enabled) && t.auto_mode === 'irregular' },
		{ key: 'auto_interval_max', label: 'Intervalle maximum (irrégulier)', kind: 'number', min: 1, max: 300, step: 1, unit: 's', showIf: (t) => Boolean(t.auto_enabled) && t.auto_mode === 'irregular' },
		{ key: 'active_color', label: 'Menu actif - couleur de base des lettres', kind: 'color', fallback: '#96f021' },
		{ key: 'active_x', label: 'Menu actif - déplacement horizontal', kind: 'number', min: -100, max: 100, step: 1, unit: 'px' },
		{ key: 'active_y', label: 'Menu actif - déplacement vertical', kind: 'number', min: -60, max: 60, step: 1, unit: 'px' },
		{ key: 'active_rotation', label: 'Menu actif - rotation', kind: 'number', min: -180, max: 180, step: 1, unit: '°' }
	];

	const isMosaicAssembly = (t) => (t.animation_type || 'heartbeat') === 'assembly';
	const isMosaicHeartbeat = (t) => (t.animation_type || 'heartbeat') !== 'assembly';

	const mosaicLogoFields = [
		{ key: 'background_color', label: 'Fond de la vue', kind: 'color', fallback: '#f4efe7' },
		{ key: 'logo_size', label: 'Taille du logo', kind: 'number', min: 60, max: 1200, step: 1, unit: 'px', default: 340, help: 'Bouton Mobile pour la taille sur mobile (170 px par défaut)' },
		{ key: 'cut_type', label: 'Type de découpe', kind: 'choice', options: MOSAIC_CUT_TYPE_OPTIONS },
		{ key: 'piece_count', label: 'Nombre de morceaux', kind: 'number', min: 8, max: 240, step: 1, default: 90, help: 'Total réparti lettre par lettre (au moins un morceau par lettre ; la découpe ne traverse jamais deux lettres).' },
		{ key: 'voronoi_jitter', label: 'Irrégularité des cellules Voronoï', kind: 'number', min: 0, max: 0.95, step: 0.01, default: 0.42, showIf: (t) => t.cut_type === 'voronoi' },
		{ key: 'piece_gap', label: 'Épaisseur des joints (écart entre morceaux)', kind: 'number', min: 0, max: 0.6, step: 0.01, default: 0.06 },
		{ key: 'seed', label: 'Graine aléatoire (motif)', kind: 'number', min: 1, max: 999999, step: 1, default: 7 },
		{ key: 'color_mode', label: 'Mode de couleurs des morceaux', kind: 'choice', options: MOSAIC_COLOR_MODE_OPTIONS },
		{ key: 'base_color', label: 'Couleur de base de l’harmonie', kind: 'color', fallback: '#96f021', showIf: (t) => t.color_mode === 'harmony' },
		{ key: 'harmony', label: 'Mode harmonique', kind: 'choice', options: HARMONY_OPTIONS, showIf: (t) => t.color_mode === 'harmony' },
		{ key: 'color_count', label: 'Nombre de couleurs de la palette', kind: 'number', min: 2, max: 12, step: 1, default: 6, showIf: (t) => t.color_mode === 'harmony' },
		{ key: 'custom_color_1', label: 'Couleur personnalisée 1', kind: 'color', fallback: '#e4572e', showIf: (t) => t.color_mode === 'custom' },
		{ key: 'custom_color_2', label: 'Couleur personnalisée 2', kind: 'color', fallback: '#f3a712', showIf: (t) => t.color_mode === 'custom' },
		{ key: 'custom_color_3', label: 'Couleur personnalisée 3', kind: 'color', fallback: '#2a9d8f', showIf: (t) => t.color_mode === 'custom' },
		{ key: 'custom_color_4', label: 'Couleur personnalisée 4', kind: 'color', fallback: '#264653', showIf: (t) => t.color_mode === 'custom' },
		{ key: 'animation_type', label: 'Type d’animation (ouverture / Rejouer)', kind: 'choice', options: MOSAIC_ANIMATION_TYPE_OPTIONS, help: 'Le battement de cœur disperse tous les morceaux comme un feu d’artifice (élastique), marque un léger délai puis les rassemble (élastique). L’assemblage part de l’éclaté.' },
		{ key: 'start_delay', label: 'Délai avant le début de l’animation', kind: 'number', min: 0, max: 5000, step: 10, unit: 'ms', default: 250 },
		{ key: 'heartbeat_beats', label: 'Nombre de battements', kind: 'number', min: 1, max: 10, step: 1, default: 1, showIf: isMosaicHeartbeat },
		{ key: 'explode_duration', label: 'Durée de la dispersion (feu d’artifice)', kind: 'number', min: 80, max: 5000, step: 10, unit: 'ms', default: 750, showIf: isMosaicHeartbeat },
		{ key: 'explode_ease', label: 'Courbe de dispersion', kind: 'choice', options: MOSAIC_EASE_OPTIONS, showIf: isMosaicHeartbeat },
		{ key: 'heartbeat_hold', label: 'Délai entre la dispersion et le retour', kind: 'number', min: 0, max: 5000, step: 10, unit: 'ms', default: 180, showIf: isMosaicHeartbeat },
		{ key: 'heartbeat_return_duration', label: 'Durée du retour (rassemblement)', kind: 'number', min: 80, max: 5000, step: 10, unit: 'ms', default: 900, showIf: isMosaicHeartbeat },
		{ key: 'heartbeat_return_ease', label: 'Courbe de retour', kind: 'choice', options: MOSAIC_EASE_OPTIONS, showIf: isMosaicHeartbeat },
		{ key: 'scatter_distance', label: 'Distance de dispersion (éclaté / feu d’artifice)', kind: 'number', min: 0, max: 2000, step: 5, unit: 'px', default: 220 },
		{ key: 'scatter_rotation', label: 'Rotation aléatoire en dispersion', kind: 'number', min: 0, max: 360, step: 1, unit: '°', default: 45 },
		{ key: 'scatter_scale', label: 'Échelle des morceaux dispersés', kind: 'number', min: 0.05, max: 2, step: 0.05, default: 0.35 },
		{ key: 'assemble_duration', label: 'Durée d’assemblage d’un morceau', kind: 'number', min: 80, max: 5000, step: 10, unit: 'ms', default: 900, showIf: isMosaicAssembly },
		{ key: 'assemble_stagger', label: 'Décalage entre morceaux', kind: 'number', min: 0, max: 300, step: 1, unit: 'ms', default: 18, showIf: isMosaicAssembly },
		{ key: 'assemble_ease', label: 'Courbe d’assemblage', kind: 'choice', options: MOSAIC_EASE_OPTIONS, showIf: isMosaicAssembly },
		{ key: 'assemble_order', label: 'Ordre d’assemblage', kind: 'choice', options: MOSAIC_ORDER_OPTIONS, showIf: isMosaicAssembly },
		{ key: 'start_opacity', label: 'Opacité initiale des morceaux', kind: 'number', min: 0, max: 1, step: 0.01, default: 0, showIf: isMosaicAssembly },
		{ key: 'hover_enabled', label: 'Interaction au survol des morceaux', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'hover_radius', label: 'Rayon d’influence du survol', kind: 'number', min: 10, max: 800, step: 5, unit: 'px', default: 130, showIf: (t) => t.hover_enabled !== false, help: 'Le pointeur agit comme un aimant répulsif sur les morceaux proches de la même lettre ou d’une lettre voisine, y compris dans les joints et espaces vides, avec une force qui décroît jusqu’à ce rayon.' },
		{ key: 'hover_distance', label: 'Déplacement maximal des morceaux', kind: 'number', min: 0, max: 300, step: 1, unit: 'px', default: 26, showIf: (t) => t.hover_enabled !== false },
		{ key: 'hover_rotation', label: 'Rotation maximale au survol', kind: 'number', min: 0, max: 180, step: 1, unit: '°', default: 12, showIf: (t) => t.hover_enabled !== false },
		{ key: 'hover_scale', label: 'Échelle des morceaux au survol', kind: 'number', min: 0.5, max: 2, step: 0.01, default: 1.06, showIf: (t) => t.hover_enabled !== false },
		{ key: 'hover_duration', label: 'Durée du déplacement / retour au survol', kind: 'number', min: 40, max: 3000, step: 10, unit: 'ms', default: 450, showIf: (t) => t.hover_enabled !== false }
	];

	const haloFields = [
		{ key: 'enabled', label: 'Effet Halo Mosaic au survol des images', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'blend_mode', label: 'Mode de fusion avec l’image', kind: 'select', options: BLEND_MODE_OPTIONS },
		{ key: 'color', label: 'Couleur des tuiles', kind: 'color', fallback: '#14110e' },
		{ key: 'metal_color', label: 'Couleur du métal / reflets', kind: 'color', fallback: '#e8ebf1' },
		{ key: 'spectrum', label: 'Spectre lumineux', kind: 'choice', options: [['full', 'Complet'], ['warm', 'Chaud'], ['cool', 'Froid'], ['pearl', 'Perle']] },
		{ key: 'filter', label: 'Filtre', kind: 'choice', options: [['none', 'Aucun'], ['ascii', 'ASCII'], ['dither', 'Dither']] },
		{ key: 'filter_size', label: 'Taille du filtre', kind: 'number', min: 0.5, max: 4, step: 0.05 },
		{ key: 'tile_size', label: 'Taille des tuiles', kind: 'number', min: 0.2, max: 6, step: 0.05 },
		{ key: 'gap', label: 'Épaisseur des joints', kind: 'number', min: 0, max: 0.6, step: 0.01 },
		{ key: 'roundness', label: 'Arrondi des tuiles', kind: 'number', min: 0, max: 1, step: 0.01 },
		{ key: 'bevel', label: 'Biseau des tuiles', kind: 'number', min: 0, max: 1, step: 0.01 },
		{ key: 'rotation', label: 'Rotation de la grille', kind: 'number', min: -180, max: 180, step: 1, unit: '°' },
		{ key: 'scatter', label: 'Dispersion par tuile', kind: 'number', min: 0, max: 1, step: 0.01 },
		{ key: 'tilt', label: 'Inclinaison des tuiles', kind: 'number', min: 0, max: 2, step: 0.01 },
		{ key: 'swirl', label: 'Tourbillon des couleurs', kind: 'number', min: 0, max: 5, step: 0.05 },
		{ key: 'ripple', label: 'Ondulations', kind: 'number', min: 0, max: 3, step: 0.05 },
		{ key: 'bands', label: 'Bandes de couleur', kind: 'number', min: 0.3, max: 3, step: 0.05 },
		{ key: 'softness', label: 'Douceur de la lumière', kind: 'number', min: 0, max: 1, step: 0.01 },
		{ key: 'intensity', label: 'Intensité des couleurs', kind: 'number', min: 0, max: 4, step: 0.05 },
		{ key: 'saturation', label: 'Saturation', kind: 'number', min: 0, max: 1.5, step: 0.01 },
		{ key: 'glitter', label: 'Scintillement (glitter)', kind: 'number', min: 0, max: 1, step: 0.01 },
		{ key: 'sheen', label: 'Reflet (sheen)', kind: 'number', min: 0, max: 2, step: 0.05 },
		{ key: 'grain', label: 'Grain', kind: 'number', min: 0, max: 1, step: 0.01 },
		{ key: 'speed', label: 'Vitesse', kind: 'number', min: 0, max: 5, step: 0.05 },
		{ key: 'variation', label: 'Variation du motif', kind: 'number', min: 0, max: 1000, step: 1 },
		{ key: 'fade', label: 'Fondu des bords', kind: 'number', min: 0, max: 1, step: 0.01 },
		{ key: 'opacity', label: 'Opacité de l’effet', kind: 'number', min: 0, max: 1, step: 0.01 },
		{ key: 'fade_duration', label: 'Durée du fondu au survol', kind: 'number', min: 0, max: 3000, step: 10, unit: 'ms' },
		{ key: 'dpr', label: 'Résolution maximale (DPR)', kind: 'number', min: 0.5, max: 2, step: 0.1 },
		{ key: 'intro', label: 'Animation d’introduction des tuiles', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'mouse_interaction', label: 'Interaction souris', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'mouse_strength', label: 'Force de l’interaction souris', kind: 'number', min: 0, max: 3, step: 0.05 },
		{ key: 'mouse_radius', label: 'Rayon de l’interaction souris', kind: 'number', min: 0.05, max: 1, step: 0.01 },
		{ key: 'flip_on_click', label: 'Vague de retournement au clic', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'light_mode', label: 'Mode clair', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] },
		{ key: 'paused', label: 'Effet en pause', kind: 'choice', options: [[true, 'Oui'], [false, 'Non']] }
	];

	const seoFields = [
		{ key: 'site_name', label: 'Nom du site', kind: 'text' },
		{ key: 'default_title', label: 'Titre par défaut (accueil)', kind: 'text' },
		{ key: 'title_template', label: 'Modèle de titre (%s = titre de la page)', kind: 'text' },
		{ key: 'description', label: 'Description meta par défaut', kind: 'textarea' },
		{ key: 'keywords', label: 'Mots-clés', kind: 'textarea' },
		{ key: 'canonical_base', label: 'URL canonique de base', kind: 'text' },
		{ key: 'og_image', label: 'Image de partage (URL ou /images/…)', kind: 'text' },
		{ key: 'twitter_handle', label: 'Compte Twitter / X (optionnel)', kind: 'text' },
		{ key: 'robots_index', label: 'Indexation par les moteurs de recherche', kind: 'choice', options: [[true, 'Autorisée'], [false, 'Bloquée']] },
		{ key: 'google_verification', label: 'Code Google Search Console', kind: 'text' },
		{ key: 'bing_verification', label: 'Code Bing Webmaster Tools', kind: 'text' },
		{ key: 'gtm_id', label: 'ID Google Tag Manager', kind: 'text' },
		{ key: 'theme_color', label: 'Couleur du navigateur (theme-color)', kind: 'color', fallback: '#ffffff' },
		{
			key: 'business_type',
			label: 'Type d’établissement (données structurées)',
			kind: 'choice',
			options: [
				['LocalBusiness', 'Commerce local'],
				['ProfessionalService', 'Professionnel'],
				['Organization', 'Organisation'],
				['Store', 'Boutique'],
				['ArtGallery', 'Galerie d’art']
			]
		},
		{ key: 'price_range', label: 'Fourchette de prix', kind: 'text' },
		{ key: 'street_address', label: 'Adresse', kind: 'text' },
		{ key: 'postal_code', label: 'Code postal', kind: 'text' },
		{ key: 'city', label: 'Ville', kind: 'text' },
		{ key: 'region', label: 'Région', kind: 'text' },
		{ key: 'country', label: 'Pays (code ISO)', kind: 'text' },
		{ key: 'opening_hours', label: 'Horaires (schema.org, ex. Mo-Sa 09:30-12:00)', kind: 'text' },
		{ key: 'same_as', label: 'Autres profils (une URL par ligne)', kind: 'textarea' },
		{
			key: 'locale',
			label: 'Locale',
			kind: 'choice',
			options: [
				['fr_FR', 'Français (France)'],
				['fr_BE', 'Français (Belgique)'],
				['fr_CA', 'Français (Canada)'],
				['en_US', 'English (US)']
			]
		},
		{ key: 'author', label: 'Auteur / artiste', kind: 'text' }
	];

	function addThemeColor() {
		const theme = editor.site.theme;
		if (!Array.isArray(theme.theme_colors)) theme.theme_colors = [];
		const used = new Set(theme.theme_colors.map((item) => item.id));
		let index = 1;
		while (used.has(`perso-${index}`)) index += 1;
		theme.theme_colors.push({ id: `perso-${index}`, name: `Couleur ${index}`, value: '#64748b' });
		touch();
	}

	function replacePaletteRefs(value, ref, replacement) {
		if (typeof value === 'string') return value === ref ? replacement : value;
		if (Array.isArray(value)) return value.map((item) => replacePaletteRefs(item, ref, replacement));
		if (value && typeof value === 'object') {
			for (const key of Object.keys(value)) {
				value[key] = replacePaletteRefs(value[key], ref, replacement);
			}
		}
		return value;
	}

	function removeThemeColor(index) {
		const theme = editor.site.theme;
		const colors = theme.theme_colors || [];
		const [removed] = colors.splice(index, 1);
		if (!removed) return;
		replacePaletteRefs(theme, `palette:${removed.id}`, removed.value || '');
		touch();
	}

	function addDynamic() {
		const theme = editor.site.theme;
		if (!Array.isArray(theme.motion_dynamics)) theme.motion_dynamics = [];
		const id = `dyn-${Date.now().toString(36)}`;
		theme.motion_dynamics.push({
			id,
			name: newDynamicName.trim() || `Dynamique ${theme.motion_dynamics.length + 1}`,
			duration: 650,
			delay: 0,
			stagger: 110,
			easing: 'fluid'
		});
		newDynamicName = '';
		openDynamicId = id;
		touch();
	}

	function removeDynamic(index) {
		const list = editor.site.theme.motion_dynamics || [];
		if (list.length <= 1) {
			toast('Au moins une dynamique est nécessaire.', 'error');
			return;
		}
		const [removed] = list.splice(index, 1);
		const fallback = list[0]?.id || 'fluid';
		// Réaffecte les éléments qui utilisaient la dynamique supprimée.
		const replaceDynamic = (obj) => {
			if (!obj || typeof obj !== 'object') return;
			if (obj.dynamic === removed.id) obj.dynamic = fallback;
		};
		replaceDynamic(editor.site.theme.page_animation);
		replaceDynamic(editor.site.theme.title_animation);
		replaceDynamic(editor.site.theme.intro_animation);
		replaceDynamic(editor.site.theme.logo_animation);
		for (const type of Object.values(editor.site.theme.element_states || {})) {
			replaceDynamic(type?.normal);
		}
		touch();
	}

	function applyHaloPreset(presetId) {
		if (!editor.site.theme.image_halo) editor.site.theme.image_halo = {};
		const halo = editor.site.theme.image_halo;
		halo.preset = presetId;
		const defaults = {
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
			speed: 0.5,
			spectrum: 'full',
			metal_color: resolveColorValue(editor.site.theme, 'palette:halo-metal', '#e8ebf1')
		};
		Object.assign(halo, defaults, HALO_PRESET_DEFAULTS[presetId] || {});
		touch();
	}

	function setField(group, key, value) {
		if (!editor.site) return;
		editor.site[group][key] = value;
		touch();
	}

	function ensureEmailSettings() {
		if (!editor.site) return null;
		if (!editor.site.emails || typeof editor.site.emails !== 'object') {
			editor.site.emails = structuredClone(DEFAULT_EMAIL_SETTINGS);
		}
		const emails = editor.site.emails;
		if (!emails.style || typeof emails.style !== 'object') {
			emails.style = structuredClone(DEFAULT_EMAIL_SETTINGS.style);
		}
		if (!emails.style.colors || typeof emails.style.colors !== 'object') {
			emails.style.colors = structuredClone(DEFAULT_EMAIL_SETTINGS.style.colors);
		}
		if (!emails.labels || typeof emails.labels !== 'object') {
			emails.labels = structuredClone(DEFAULT_EMAIL_SETTINGS.labels);
		}
		if (!emails.templates || typeof emails.templates !== 'object') {
			emails.templates = structuredClone(DEFAULT_EMAIL_SETTINGS.templates);
		}
		if (!emails.templates[emailTemplateId] || typeof emails.templates[emailTemplateId] !== 'object') {
			emails.templates[emailTemplateId] = structuredClone(
				DEFAULT_EMAIL_SETTINGS.templates[emailTemplateId]
			);
		}
		return emails;
	}

	function setEmailTemplateField(key, value) {
		const emails = ensureEmailSettings();
		if (!emails) return;
		emails.templates[emailTemplateId][key] = value;
		touch();
	}

	function setEmailLabel(key, value) {
		const emails = ensureEmailSettings();
		if (!emails) return;
		emails.labels[key] = value;
		touch();
	}

	function setEmailStyle(key, value) {
		const emails = ensureEmailSettings();
		if (!emails) return;
		emails.style[key] = value;
		touch();
	}

	function setEmailStyleColor(key, value) {
		const emails = ensureEmailSettings();
		if (!emails) return;
		emails.style.colors[key] = value;
		touch();
	}

	function resetEmailTemplate() {
		const emails = ensureEmailSettings();
		if (!emails) return;
		emails.templates[emailTemplateId] = structuredClone(
			DEFAULT_EMAIL_SETTINGS.templates[emailTemplateId]
		);
		touch();
	}

	function resetEmailSettings() {
		if (!editor.site) return;
		editor.site.emails = structuredClone(DEFAULT_EMAIL_SETTINGS);
		touch();
	}

	function toggleEmailSection(id) {
		emailOpenSection = emailOpenSection === id ? '' : id;
	}

	function resetEmailStyleColor(key) {
		const emails = ensureEmailSettings();
		if (!emails) return;
		emails.style.colors[key] = DEFAULT_EMAIL_COLORS[key];
		touch();
	}

	function resetEmailStyleKey(key) {
		const emails = ensureEmailSettings();
		if (!emails) return;
		emails.style[key] = DEFAULT_EMAIL_SETTINGS.style[key];
		touch();
	}

	function mediaItemUrl(item) {
		return item?.url || (item?.file ? `/pb/api/files/${item.collectionId}/${item.id}/${item.file}` : '');
	}

	function setTheme(key, value) {
		if (!editor.site) return;
		editor.site.theme[key] = value;
		touch();
	}

	function setThemeSection(section, key, value) {
		if (!editor.site) return;
		const theme = editor.site.theme;
		if (!theme[section] || typeof theme[section] !== 'object') theme[section] = {};
		theme[section][key] = value;
		touch();
	}

	function cloneResetValue(value) {
		if (value === undefined) return undefined;
		try {
			return JSON.parse(JSON.stringify(value));
		} catch {
			return value;
		}
	}

	function resetThemeKey(key, field) {
		if (!editor.site?.theme) return;
		const theme = editor.site.theme;
		const baseline = editor.themeBaseline;
		if (baseline && Object.prototype.hasOwnProperty.call(baseline, key)) {
			theme[key] = cloneResetValue(baseline[key]);
		} else if (key.endsWith('_mobile')) {
			delete theme[key];
		} else if (field?.default !== undefined) {
			theme[key] = cloneResetValue(field.default);
		} else {
			delete theme[key];
		}
		touch();
	}

	function resetSectionKey(section, key, field) {
		if (!editor.site?.theme) return;
		const theme = editor.site.theme;
		if (!theme[section] || typeof theme[section] !== 'object') theme[section] = {};
		const baseline = editor.themeBaseline;
		const baselineSection =
			baseline && typeof baseline[section] === 'object' && baseline[section] !== null
				? baseline[section]
				: null;
		if (baselineSection && Object.prototype.hasOwnProperty.call(baselineSection, key)) {
			theme[section][key] = cloneResetValue(baselineSection[key]);
		} else {
			delete theme[section][key];
		}
		if (Object.keys(theme[section]).length === 0) delete theme[section];
		touch();
	}

	function resetGroupKey(group, key, fallback) {
		if (!editor.site?.[group]) return;
		const baseline = editor.siteBaseline?.[group];
		if (baseline && Object.prototype.hasOwnProperty.call(baseline, key)) {
			editor.site[group][key] = cloneResetValue(baseline[key]);
		} else if (fallback !== undefined) {
			editor.site[group][key] = cloneResetValue(fallback);
		} else {
			delete editor.site[group][key];
		}
		touch();
	}

	function resetElementStateKey(key) {
		if (!editor.site?.theme) return;
		const state = ensureElementState();
		const base = editor.themeBaseline?.element_states?.[elementType]?.[stateName];
		if (base && Object.prototype.hasOwnProperty.call(base, key)) {
			state[key] = cloneResetValue(base[key]);
		} else if (key === 'scale' || key === 'opacity') {
			state[key] = 1;
		} else if (key === 'color' || key === 'background') {
			state[key] = '';
		} else if (key === 'dynamic') {
			state[key] = dynamics[0]?.id || 'fluid';
		} else {
			state[key] = 0;
		}
		touch();
	}

	function resetDynamicKey(dyn, key, fallback) {
		const base = Array.isArray(editor.themeBaseline?.motion_dynamics)
			? editor.themeBaseline.motion_dynamics.find((item) => item.id === dyn.id)
			: null;
		if (base && Object.prototype.hasOwnProperty.call(base, key)) {
			dyn[key] = cloneResetValue(base[key]);
		} else if (fallback !== undefined) {
			dyn[key] = cloneResetValue(fallback);
		} else {
			delete dyn[key];
		}
		touch();
	}

	function resetPaletteColor(index, key, fallback) {
		const colors = editor.site?.theme?.theme_colors;
		if (!Array.isArray(colors)) return;
		const item = colors[index];
		if (!item) return;
		const base = Array.isArray(editor.themeBaseline?.theme_colors)
			? editor.themeBaseline.theme_colors.find(
					(entry) => String(entry.id).toLowerCase() === String(item.id).toLowerCase()
				)
			: null;
		if (base && Object.prototype.hasOwnProperty.call(base, key)) {
			item[key] = cloneResetValue(base[key]);
		} else if (fallback !== undefined) {
			item[key] = cloneResetValue(fallback);
		}
		touch();
	}

	function ensureElementState() {
		const theme = editor.site.theme;
		if (!theme.element_states || typeof theme.element_states !== 'object') {
			theme.element_states = {};
		}
		if (!theme.element_states[elementType]) {
			theme.element_states[elementType] = {
				normal: { animation_enabled: true, dynamic: 'fluid', color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 },
				hover: { color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 }
			};
		}
		if (!theme.element_states[elementType][stateName]) {
			theme.element_states[elementType][stateName] =
				stateName === 'normal'
					? { animation_enabled: true, dynamic: dynamics[0]?.id || 'fluid', color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 }
					: { color: '', background: '', translate_x: 0, translate_y: 0, scale: 1, rotate: 0, opacity: 1, letter_spacing: 0 };
		}
		return theme.element_states[elementType][stateName];
	}

	function setElementState(key, value) {
		if (!editor.site) return;
		const state = ensureElementState();
		state[key] = value;
		touch();
	}

	function setPageSeo(key, value) {
		if (!editor.site || !editor.page?.doc) return;
		if (!editor.page.doc.seo || typeof editor.page.doc.seo !== 'object') editor.page.doc.seo = {};
		editor.page.doc.seo[key] = value;
		touch();
	}

	function updatePaletteColor(index, key, value) {
		const colors = editor.site?.theme?.theme_colors;
		if (!Array.isArray(colors) || !colors[index]) return;
		colors[index][key] = value;
		touch();
	}

	function resolveFallback(field) {
		const t = editor.site?.theme || {};
		const code = field.fallback;
		if (code === 'text') return resolveColorValue(t, t.text_color, '#000000') || '#000000';
		if (code === 'link') {
			return resolveColorValue(t, t.link_color || t.text_color, '#000000') || '#000000';
		}
		if (code === 'button') return resolveColorValue(t, t.button_bg, '#32373c') || '#32373c';
		return resolveColorValue(t, code, code) || '#000000';
	}

	function resolveStateFallback(field, type, mode) {
		const t = editor.site?.theme || {};
		if (field.key === 'background') return '#ffffff';
		const sources = {
			menu: mode === 'hover' ? [t.menu_hover_color, t.menu_color, t.link_color, t.text_color] : [t.menu_color, t.link_color, t.text_color],
			heading: [t.heading_color, t.text_color],
			paragraph: [t.paragraph_color, t.text_color],
			link: mode === 'hover' ? [t.link_hover_color, t.link_color, t.text_color] : [t.link_color, t.text_color],
			button: mode === 'hover' ? [t.button_hover_color, t.button_color] : [t.button_color, t.text_color]
		};
		const list = sources[type] || [t.text_color];
		for (const item of list) {
			const resolved = resolveColorValue(t, item, '');
			if (resolved) return resolved;
		}
		return '#000000';
	}

	function addNavItem() {
		editor.site.navigation.push({ label: 'Nouvelle page', href: '/nouvelle-page' });
		touch();
	}

	function removeNavItem(index) {
		editor.site.navigation.splice(index, 1);
		touch();
	}

	function moveNavItem(index, direction) {
		const target = index + direction;
		if (target < 0 || target >= editor.site.navigation.length) return;
		const [item] = editor.site.navigation.splice(index, 1);
		editor.site.navigation.splice(target, 0, item);
		touch();
	}

	function onTitleInput(value) {
		newPage.title = value;
		if (!slugTouched) newPage.slug = slugify(value);
	}

	const SECTION_GROUPS = {
		page_animation: {
			enabled: 'Séquence',
			dynamic: 'Dynamique',
			header_duration: 'Durée du header',
			header_stagger: 'Durée du header',
			content_duration: 'Contenu',
			content_stagger: 'Contenu',
			exit_enabled: 'Sortie de page',
			exit_duration: 'Sortie de page',
			exit_stagger: 'Sortie de page',
			background_delay: 'Objets de fond',
			background_stagger: 'Objets de fond'
		},
		intro_animation: {
			enabled: 'Général',
			background_color: 'Général',
			logo_size: 'Logo & apparition',
			start_delay: 'Logo & apparition',
			appear_duration: 'Logo & apparition',
			appear_stagger: 'Logo & apparition',
			appear_start_scale: 'Logo & apparition',
			appear_start_y: 'Logo & apparition',
			appear_ease: 'Logo & apparition',
			color_duration: 'Logo & apparition',
			settle_duration: 'Logo & apparition',
			colors_per_letter: 'Logo & apparition',
			dynamic: 'Logo & apparition',
			harmony: 'Couleurs & mouvements',
			base_color: 'Couleurs & mouvements',
			rotation_amplitude: 'Couleurs & mouvements',
			vertical_amplitude: 'Couleurs & mouvements',
			desktop_hold_delay: 'Sortie (cartoon)',
			desktop_pop_scale: 'Sortie (cartoon)',
			desktop_pop_duration: 'Sortie (cartoon)',
			desktop_pop_stagger: 'Sortie (cartoon)',
			desktop_pop_ease: 'Sortie (cartoon)',
			desktop_shrink_delay: 'Sortie (cartoon)',
			desktop_shrink_duration: 'Sortie (cartoon)',
			desktop_shrink_stagger: 'Sortie (cartoon)',
			desktop_shrink_ease: 'Sortie (cartoon)',
			desktop_overlay_fade: 'Sortie (cartoon)',
			mobile_flight_delay: 'Envol mobile (accueil uniquement)',
			mobile_flight_duration: 'Envol mobile (accueil uniquement)',
			mobile_flight_stagger: 'Envol mobile (accueil uniquement)',
			mobile_flight_ease: 'Envol mobile (accueil uniquement)',
			mobile_overlay_fade: 'Envol mobile (accueil uniquement)',
			mobile_flight_header_delay: 'Envol mobile (accueil uniquement)'
		},
		mosaic_logo_animation: {
			background_color: 'Général',
			logo_size: 'Général',
			cut_type: 'Découpe & morceaux',
			piece_count: 'Découpe & morceaux',
			voronoi_jitter: 'Découpe & morceaux',
			piece_gap: 'Découpe & morceaux',
			seed: 'Découpe & morceaux',
			color_mode: 'Couleurs des morceaux',
			base_color: 'Couleurs des morceaux',
			harmony: 'Couleurs des morceaux',
			color_count: 'Couleurs des morceaux',
			custom_color_1: 'Couleurs des morceaux',
			custom_color_2: 'Couleurs des morceaux',
			custom_color_3: 'Couleurs des morceaux',
			custom_color_4: 'Couleurs des morceaux',
			animation_type: 'Animation',
			start_delay: 'Animation',
			heartbeat_beats: 'Battement de cœur',
			explode_duration: 'Battement de cœur',
			explode_ease: 'Battement de cœur',
			heartbeat_hold: 'Battement de cœur',
			heartbeat_return_duration: 'Battement de cœur',
			heartbeat_return_ease: 'Battement de cœur',
			scatter_distance: 'Dispersion (éclaté / feu d’artifice)',
			scatter_rotation: 'Dispersion (éclaté / feu d’artifice)',
			scatter_scale: 'Dispersion (éclaté / feu d’artifice)',
			assemble_duration: 'Assemblage (éclaté)',
			assemble_stagger: 'Assemblage (éclaté)',
			assemble_ease: 'Assemblage (éclaté)',
			assemble_order: 'Assemblage (éclaté)',
			start_opacity: 'Assemblage (éclaté)',
			hover_enabled: 'Survol des morceaux',
			hover_radius: 'Survol des morceaux',
			hover_distance: 'Survol des morceaux',
			hover_rotation: 'Survol des morceaux',
			hover_scale: 'Survol des morceaux',
			hover_duration: 'Survol des morceaux'
		},
		title_animation: {
			load_enabled: 'Chargement & survol',
			hover_enabled: 'Chargement & survol',
			dynamic: 'Dynamique',
			colors_per_letter: 'Couleurs & harmonie',
			harmony: 'Couleurs & harmonie',
			base_color: 'Couleurs & harmonie',
			rotation_amplitude: 'Mouvement',
			vertical_amplitude: 'Mouvement'
		},
		logo_animation: {
			hover_enabled: 'Survol du logo',
			links_enabled: 'Liens du site',
			links_amplitude_divisor: 'Liens du site',
			mobile_continuous: 'Mobile',
			mobile_auto_enabled: 'Mobile',
			mobile_auto_mode: 'Mobile',
			mobile_auto_interval: 'Mobile',
			mobile_auto_interval_min: 'Mobile',
			mobile_auto_interval_max: 'Mobile',
			dynamic: 'Dynamique',
			colors_per_letter: 'Couleurs & harmonie',
			harmony: 'Couleurs & harmonie',
			base_color: 'Couleurs & harmonie',
			rotation_amplitude: 'Mouvement',
			vertical_amplitude: 'Mouvement',
			auto_enabled: 'Lancement automatique',
			auto_mode: 'Lancement automatique',
			auto_interval: 'Lancement automatique',
			auto_interval_min: 'Lancement automatique',
			auto_interval_max: 'Lancement automatique',
			active_color: 'Menu de la page active',
			active_x: 'Menu de la page active',
			active_y: 'Menu de la page active',
			active_rotation: 'Menu de la page active'
		},
		image_halo: {
			enabled: 'Activation',
			blend_mode: 'Fond & fusion',
			color: 'Teintes',
			metal_color: 'Teintes',
			spectrum: 'Teintes',
			filter: 'Filtre',
			filter_size: 'Filtre',
			tile_size: 'Tuiles & géométrie',
			gap: 'Tuiles & géométrie',
			roundness: 'Tuiles & géométrie',
			bevel: 'Tuiles & géométrie',
			rotation: 'Tuiles & géométrie',
			scatter: 'Tuiles & géométrie',
			tilt: 'Tuiles & géométrie',
			swirl: 'Lumière & mouvement',
			ripple: 'Lumière & mouvement',
			bands: 'Lumière & mouvement',
			softness: 'Lumière & mouvement',
			intensity: 'Lumière & mouvement',
			saturation: 'Lumière & mouvement',
			glitter: 'Lumière & mouvement',
			sheen: 'Lumière & mouvement',
			grain: 'Lumière & mouvement',
			speed: 'Lumière & mouvement',
			variation: 'Lumière & mouvement',
			fade: 'Rendu & interactions',
			opacity: 'Rendu & interactions',
			fade_duration: 'Rendu & interactions',
			dpr: 'Rendu & interactions',
			intro: 'Rendu & interactions',
			mouse_interaction: 'Rendu & interactions',
			mouse_strength: 'Rendu & interactions',
			mouse_radius: 'Rendu & interactions',
			flip_on_click: 'Rendu & interactions',
			light_mode: 'Rendu & interactions',
			paused: 'Rendu & interactions'
		}
	};

	function groupFields(fields, resolver) {
		const groups = [];
		for (const field of fields) {
			const label = resolver(field) || '';
			const last = groups[groups.length - 1];
			if (last && last.label === label) last.items.push(field);
			else groups.push({ label, items: [field] });
		}
		return groups;
	}

	const isSubmenuTab = $derived(tab === 'theme' || tab === 'animations');
	const activeSubSection = $derived(
		tab === 'theme' ? themeSection : tab === 'animations' ? animSection : ''
	);
	const submenuVisible = $derived(isSubmenuTab && !activeSubSection);
	const contentVisible = $derived(!isSubmenuTab || Boolean(activeSubSection));
	const submenuItems = $derived(
		tab === 'theme' ? themeSections : tab === 'animations' ? animSections : []
	);
	const paneBackLabel = $derived(isSubmenuTab && activeSubSection ? TAB_LABELS[tab] : 'Menu');
	const paneTitle = $derived.by(() => {
		if (isSubmenuTab && activeSubSection) {
			return (
				submenuItems.find(([id]) => id === activeSubSection)?.[1] || TAB_LABELS[tab] || ''
			);
		}
		return TAB_LABELS[tab] || '';
	});

	function selectTopTab(id) {
		tab = id;
		panelView = 'content';
		if (id === 'theme') themeSection = '';
		if (id === 'animations') animSection = '';
	}

	function selectSubSection(id) {
		if (tab === 'theme') themeSection = id;
		else if (tab === 'animations') animSection = id;
	}

	function paneBack() {
		if (isSubmenuTab && activeSubSection) {
			if (tab === 'theme') themeSection = '';
			else animSection = '';
			return;
		}
		panelView = 'menu';
	}

	async function scrollAiChatToBottom() {
		await tick();
		if (aiChatListEl) aiChatListEl.scrollTop = aiChatListEl.scrollHeight;
	}

	function clearAiChat() {
		if (aiChatLoading) return;
		// Vide l'affichage local : l'historique serveur est conservé en base
		// pour le contexte de l'assistant. La conversation n'est pas rechargée
		// à l'ouverture, donc l'affichage reste vide après reconnexion.
		aiChatMessages = [];
		aiChatError = '';
		aiChatInput = '';
	}

	function onAiChatKeydown(event) {
		if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
			event.preventDefault();
			void sendEditorAiMessage(event);
		}
	}

	async function sendEditorAiMessage(event) {
		if (event?.preventDefault) event.preventDefault();
		const message = aiChatInput.trim();
		if (!message || aiChatLoading) return;
		const history = aiChatMessages.slice(-12).map((item) => ({
			role: item.role,
			content: item.content
		}));
		aiChatError = '';
		aiChatMessages = [...aiChatMessages, { role: 'user', content: message }];
		aiChatInput = '';
		aiChatLoading = true;
		await scrollAiChatToBottom();
		try {
			const flushed = await flushLive();
			if (!flushed) {
				throw new Error('La dernière modification n’a pas pu être enregistrée avant l’envoi.');
			}
			const res = await fetch('/api/edit/ai', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ message, history, slug: editor.slug })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'L’assistant IA n’a pas pu répondre.');
			let reply = String(result?.message || '').trim() || 'C’est fait.';
			const warnings = Array.isArray(result?.warnings) ? result.warnings : [];
			if (warnings.length) {
				reply += `\n\n${warnings.map((warning) => `⚠ ${warning}`).join('\n')}`;
			}
			aiChatMessages = [...aiChatMessages, { role: 'assistant', content: reply }];
			if (
				result?.changedPages?.length ||
				result?.changedSiteKeys?.length ||
				result?.changedAdminKeys?.length
			) {
				const reloaded = await reloadEditing();
				if (!reloaded) await invalidateAll();
			}
		} catch (error) {
			aiChatError = error?.message || 'L’assistant IA n’a pas pu répondre.';
		} finally {
			aiChatLoading = false;
			await scrollAiChatToBottom();
		}
	}
</script>

{#snippet renderFieldControl(field, currentValue, onSet, nested)}
	{@const mobileId = nested ? `${nested.section}:${field.key}` : field.key}
	{@const supportsMobile = fieldSupportsMobile(field)}
	{@const mobileActive = supportsMobile && Boolean(mobileEditing[mobileId])}
	{@const mobileKey = mobileKeyFor(field.key)}
	{@const activeValue = mobileActive
		? nested
			? nested.object?.[mobileKey]
			: editor.site?.theme?.[mobileKey]
		: currentValue}
	{@const activeSet = mobileActive
		? nested
			? (value) => setThemeSection(nested.section, mobileKey, value)
			: (value) => setTheme(mobileKey, value)
		: onSet}
	{@const mobileProps = supportsMobile
		? { mobileToggle: true, mobileActive, onmobile: () => toggleMobileField(mobileId) }
		: {}}
	{@const resetKey = mobileActive ? mobileKey : field.key}
	{@const onreset = nested
		? () => resetSectionKey(nested.section, resetKey, field)
		: () => resetThemeKey(resetKey, field)}
	{#if field.kind === 'number'}
		<ParamSlider
			label={field.label}
			value={Number(activeValue ?? field.default ?? 0)}
			min={field.min}
			max={field.max}
			step={field.step}
			unit={field.unit || ''}
			oninput={activeSet}
			{onreset}
			{...mobileProps}
		/>
	{:else if field.kind === 'box'}
		<BoxSlider
			label={field.label}
			value={activeValue ?? field.default ?? [0, 0, 0, 0]}
			min={field.min}
			max={field.max}
			step={field.step}
			unit={field.unit || 'px'}
			oninput={activeSet}
			{onreset}
			{...mobileProps}
		/>
	{:else if field.kind === 'choice'}
		{#if field.options?.length === 2}
			<SwitchField
				label={field.label}
				value={currentValue ?? field.default ?? field.options[0][0]}
				options={field.options}
				oninput={onSet}
				{onreset}
			/>
		{:else}
			<ChoiceSlider
				label={field.label}
				value={currentValue ?? field.default ?? field.options?.[0]?.[0] ?? ''}
				options={field.options || []}
				oninput={onSet}
				{onreset}
			/>
		{/if}
	{:else if field.kind === 'color'}
		<ColorField
			label={field.label}
			value={activeValue ?? field.default ?? ''}
			allowAuto={Boolean(field.allowAuto)}
			fallback={resolveFallback(field)}
			palette={palette}
			oninput={activeSet}
			{onreset}
			{...mobileProps}
		/>
	{:else if field.kind === 'font'}
		<FontField role={field.key} label={field.label} {onreset} />
	{:else if field.kind === 'dynamic'}
		<ChoiceSlider
			label={field.label}
			value={currentValue ?? field.default ?? dynamics[0]?.id ?? 'fluid'}
			options={dynamicOptions}
			compact
			oninput={onSet}
			{onreset}
		/>
	{:else if field.kind === 'select'}
		<label class="cem-param cem-select-param">
			<span class="cem-param-head">
				<span class="cem-param-label">{field.label}</span>
				<button
					type="button"
					class="cem-param-reset"
					title={`Réinitialiser ${field.label}`}
					aria-label={`Réinitialiser ${field.label}`}
					onclick={(event) => {
						event.preventDefault();
						onreset();
					}}
				>
					<Icon name="rotate" size={14} stroke={1.8} />
				</button>
			</span>
			<select
				class="cem-input cem-select"
				value={currentValue ?? field.default ?? field.options?.[0]?.[0] ?? ''}
				onchange={(event) => onSet(event.currentTarget.value)}
			>
				{#each field.options || [] as [value, label] (value)}
					<option {value}>{label}</option>
				{/each}
			</select>
		</label>
	{/if}
{/snippet}

{#snippet renderFields(fields)}
	{@const visible = fields.filter((f) => !f.showIf || f.showIf(editor.site.theme || {}))}
	{#each groupFields(visible, (field) => FIELD_GROUPS[field.key] || '') as group, groupIndex (group.label + '-' + groupIndex)}
		<div class="cem-setting-group">
			{#if group.label}<h4 class="cem-group-title">{group.label}</h4>{/if}
			{#each group.items as field (field.key)}
				{@render renderFieldControl(
					field,
					editor.site.theme?.[field.key],
					(value) => setTheme(field.key, value),
					null
				)}
			{/each}
		</div>
	{/each}
{/snippet}

{#snippet renderSectionFields(section, object, fields)}
	{@const visible = fields.filter((f) => !f.showIf || f.showIf(object || {}))}
	{#each groupFields(visible, (field) => SECTION_GROUPS[section]?.[field.key] || '') as group, groupIndex (group.label + '-' + groupIndex)}
		<div class="cem-setting-group">
			{#if group.label}<h4 class="cem-group-title">{group.label}</h4>{/if}
			{#each group.items as field (field.key)}
				{@render renderFieldControl(
					field,
					object?.[field.key],
					(value) => setThemeSection(section, field.key, value),
					{ section, object }
				)}
			{/each}
		</div>
	{/each}
{/snippet}

{#snippet renderEmailTemplateField(field)}
	{#if field.kind === 'textarea'}
		<label class="cem-form-field cem-form-field-wide">
			<span class="cem-form-label">{field.label}</span>
			<textarea
				class="cem-input cem-textarea"
				rows={field.rows || 3}
				placeholder={field.placeholder || ''}
				value={emailTemplateValue(field.key)}
				oninput={(event) => setEmailTemplateField(field.key, event.currentTarget.value)}
			></textarea>
		</label>
	{:else if field.kind === 'select'}
		<ChoiceSlider
			label={field.label}
			value={emailTemplateValue(field.key)}
			options={field.options || []}
			oninput={(value) => setEmailTemplateField(field.key, value)}
		/>
	{:else}
		<label class="cem-form-field cem-form-field-wide">
			<span class="cem-form-label">{field.label}</span>
			<input
				class="cem-input"
				type="text"
				placeholder={field.placeholder || ''}
				value={emailTemplateValue(field.key)}
				oninput={(event) => setEmailTemplateField(field.key, event.currentTarget.value)}
			/>
		</label>
	{/if}
{/snippet}


{#if editor.site}
	<div
		class="cem-settings-root"
		class:is-open={editor.settingsOpen}
		class:is-dragging={dragX !== null}
		data-mosa-chrome
	>
		<aside
			class="cem-settings-sheet"
			bind:this={sheetEl}
			style={dragX !== null ? `transform:translateX(${dragX}px)` : ''}
			aria-label="Paramètres du site"
			use:containScroll
		>
			<button
				type="button"
				class="cem-settings-handle"
				style="border-radius: 8px 0 0 8px !important;"
				aria-expanded={editor.settingsOpen}
				aria-label="Paramètres du site — glisser pour ouvrir ou fermer"
				onpointerdown={startDrag}
				onclick={(event) => {
					if (dragged) {
						event.preventDefault();
						event.stopPropagation();
					}
				}}
			>
				<span class="cem-handle-chevron" aria-hidden="true">{editor.settingsOpen ? '›' : '‹'}</span>
				<span class="cem-handle-label">Paramètres du site</span>
				<span class="cem-handle-dots" aria-hidden="true">
					<span></span><span></span><span></span><span></span><span></span><span></span>
				</span>
			</button>

			<header class="cem-settings-header">
				<div>
					<p class="cem-settings-eyebrow">Édition du site</p>
					<h2 class="cem-settings-title">Réglages</h2>
				</div>
				<button
					type="button"
					class="cem-settings-close"
					aria-label="Fermer les réglages"
					onclick={() => (editor.settingsOpen = false)}
				>
					<Icon name="x" size={17} />
				</button>
			</header>

			<div class="cem-settings-stage" class:is-content={panelView === 'content'}>
				<nav class="cem-settings-menu" aria-label="Sections des réglages" inert={panelView === 'content'}>
					{#each Object.entries(TAB_LABELS) as [id, label], index (id)}
						<button
							type="button"
							class="cem-settings-tab"
							class:active={tab === id}
							onclick={() => selectTopTab(id)}
						>
							<span class="cem-menu-item-index">{String(index + 1).padStart(2, '0')}</span>
							<span class="cem-menu-item-label">{label}</span>
							<span class="cem-menu-item-arrow" aria-hidden="true">→</span>
						</button>
					{/each}
				</nav>

				<section
					class="cem-settings-pane"
					aria-hidden={panelView !== 'content'}
					inert={panelView !== 'content'}
				>
					<div class="cem-settings-pane-head">
						<button
							type="button"
							class="cem-pane-back"
							onclick={paneBack}
							aria-label={`Retour : ${paneBackLabel}`}
						>
							<span aria-hidden="true">←</span>
							<span>{paneBackLabel}</span>
						</button>
						<span class="cem-pane-title">{paneTitle}</span>
					</div>

					<div class="cem-settings-pane-body">
						<div
							class="cem-settings-submenu-layer"
							class:is-hidden={!submenuVisible}
							inert={!submenuVisible}
						>
							<div class="cem-settings-content">
								<nav class="cem-settings-submenu" aria-label={paneTitle}>
									{#each submenuItems as [id, label], index (id)}
										<button
											type="button"
											class="cem-settings-tab cem-settings-subtab"
											class:active={activeSubSection === id}
											onclick={() => selectSubSection(id)}
										>
											<span class="cem-menu-item-index">{String(index + 1).padStart(2, '0')}</span>
											<span class="cem-menu-item-label">{label}</span>
											<span class="cem-menu-item-arrow" aria-hidden="true">→</span>
										</button>
									{/each}
								</nav>
							</div>
						</div>

						<div
							class="cem-settings-content-layer"
							class:is-active={contentVisible}
							inert={!contentVisible}
						>
							<div class="cem-settings-content">
				{#if tab === 'themes'}
					<div class="cem-theme-save">
						<p class="cem-settings-note">
							Enregistrez tous les réglages actuels (largeurs, couleurs, typographies, boutons, objets,
							Rolly…) comme thème réutilisable.
						</p>
						<div class="cem-theme-save-row">
							<input
								class="cem-input"
								type="text"
								placeholder="Nom du thème (ex. Automne 2026)"
								bind:value={themeName}
								onkeydown={(event) => {
									if (event.key === 'Enter') saveCurrentTheme();
								}}
							/>
							<button
								type="button"
								class="cem-btn cem-btn-dark"
								disabled={savingTheme || !themeName.trim()}
								onclick={saveCurrentTheme}
							>
								{savingTheme ? 'Enregistrement…' : 'Enregistrer le thème actuel'}
							</button>
						</div>
					</div>

					<div class="cem-theme-list">
						<div class="cem-theme-row">
							<div class="cem-theme-info">
								<p class="cem-theme-name">Thème par défaut</p>
								<p class="cem-theme-meta">Réglages d’origine du site</p>
							</div>
							<div class="cem-theme-actions">
								<button
									type="button"
									class="cem-btn"
									onclick={() => applySavedTheme(DEFAULT_SETTINGS.theme, 'Thème par défaut')}
								>
									Appliquer
								</button>
							</div>
						</div>

						{#if themesLoading}
							<p class="cem-settings-note">Chargement des thèmes…</p>
						{:else if themes.length === 0}
							<p class="cem-settings-note">Aucun thème enregistré pour le moment.</p>
						{:else}
							{#each themes as item (item.id)}
								<div class="cem-theme-row">
									<div class="cem-theme-swatches" aria-hidden="true">
										<span
											style={`background:${resolveColorValue(item.value || {}, item.value?.background_color, '#ffffff')}`}
										></span>
										<span
											style={`background:${resolveColorValue(item.value || {}, item.value?.text_color, '#000000')}`}
										></span>
										<span
											style={`background:${resolveColorValue(item.value || {}, item.value?.button_bg, '#32373c')}`}
										></span>
										<span
											style={`background:${resolveColorValue(item.value || {}, item.value?.button_hover_bg, '#ffa500')}`}
										></span>
									</div>
									<div class="cem-theme-info">
										<p class="cem-theme-name">{item.name}</p>
										<p class="cem-theme-meta">
											{item.updated ? new Date(item.updated.replace(' ', 'T')).toLocaleDateString('fr-FR') : ''}
										</p>
									</div>
									<div class="cem-theme-actions">
										<button
											type="button"
											class="cem-btn cem-btn-dark"
											onclick={() => applySavedTheme(item.value, item.name)}
										>
											Appliquer
										</button>
										<button
											type="button"
											class="cem-btn cem-btn-danger"
											onclick={() => deleteSavedTheme(item)}
										>
											Supprimer
										</button>
									</div>
								</div>
							{/each}
						{/if}
					</div>
				{:else if tab === 'identity'}
					<div class="cem-form-grid">
						{#each identityFields as [key, label]}
							<label class="cem-form-field {key.startsWith('footer_') ? 'cem-form-field-wide' : ''}">
								<span class="cem-form-label">{label}</span>
								<input
									class="cem-input"
									type="text"
									value={editor.site.identity?.[key] ?? ''}
									oninput={(event) => setField('identity', key, event.currentTarget.value)}
								/>
							</label>
						{/each}
					</div>
				{:else if tab === 'navigation'}
					<div class="cem-section-stack">
						<p class="cem-settings-note">
							Ajoutez un lien interne (ex. <code>/nouvelle-page</code>) puis créez la page correspondante.
							Vous pouvez griser un lien pour l’afficher désactivé dans le menu (non cliquable) :
							sa route devient alors inaccessible aux visiteurs (404), sauf pour les administrateurs
							connectés.
						</p>
						{#each editor.site.navigation || [] as item, index}
							{@const slug = hrefToSlug(item.href)}
							{@const exists = slug && pageExists(slug)}
							<div class="cem-nav-item">
								<div class="cem-nav-row">
									<input
										class="cem-input"
										type="text"
										placeholder="Libellé"
										value={item.label}
										oninput={(event) => {
											item.label = event.currentTarget.value;
											touch();
										}}
									/>
									<input
										class="cem-input"
										type="text"
										placeholder="/contact"
										value={item.href}
										oninput={(event) => {
											item.href = event.currentTarget.value;
											touch();
										}}
									/>
									<div class="cem-row-actions">
										<button
											type="button"
											class="cem-btn cem-btn-icon"
											disabled={index === 0}
											aria-label="Monter"
											onclick={() => moveNavItem(index, -1)}>↑</button
										>
										<button
											type="button"
											class="cem-btn cem-btn-icon"
											disabled={index === editor.site.navigation.length - 1}
											aria-label="Descendre"
											onclick={() => moveNavItem(index, 1)}>↓</button
										>
										<button
											type="button"
											class="cem-btn cem-btn-danger cem-btn-icon"
											aria-label="Supprimer"
											onclick={() => removeNavItem(index)}>×</button
										>
									</div>
								</div>
								<label class="cem-check-row cem-nav-dim-row">
									<input
										type="checkbox"
										checked={Boolean(item.disabled)}
										onchange={(event) => {
											if (event.currentTarget.checked) {
												item.disabled = true;
											} else {
												delete item.disabled;
												delete item.hidden;
											}
											touch();
										}}
									/>
									<span>Griser ce lien dans le menu (désactivé)</span>
								</label>
								{#if item.disabled}
									<label class="cem-check-row cem-nav-dim-row">
										<input
											type="checkbox"
											checked={Boolean(item.hidden)}
											onchange={(event) => {
												if (event.currentTarget.checked) item.hidden = true;
												else delete item.hidden;
												touch();
											}}
										/>
										<span>Cacher ce lien du menu</span>
									</label>
								{/if}
								{#if slug}
									<div class="cem-nav-page-state">
										{#if exists}
											<span class="cem-badge cem-badge-ok">Page existante : /{slug}</span>
											<button type="button" class="cem-btn" onclick={() => openPage(slug)}>
												Ouvrir / éditer
											</button>
										{:else}
											<span class="cem-badge cem-badge-warn">Aucune page pour /{slug}</span>
											<button
												type="button"
												class="cem-btn cem-btn-primary"
												disabled={creating || Boolean(navCreating)}
												onclick={() => createFromNavItem(item)}
											>
												{navCreating === slug ? 'Création…' : 'Créer la page'}
											</button>
										{/if}
									</div>
								{/if}
							</div>
						{/each}
						<button type="button" class="cem-btn cem-btn-primary" onclick={addNavItem}>
							+ Ajouter un lien
						</button>
					</div>
				{:else if tab === 'pages'}
					<div class="cem-section-stack">
						<div class="cem-panel-section">
							<h3 class="cem-panel-title">Créer une nouvelle page</h3>
							<div class="cem-form-grid">
								<label class="cem-form-field">
									<span class="cem-form-label">Titre de la page *</span>
									<input
										class="cem-input"
										type="text"
										placeholder="Ex : Nos ateliers d’entreprise"
										value={newPage.title}
										oninput={(event) => onTitleInput(event.currentTarget.value)}
									/>
								</label>
								<label class="cem-form-field">
									<span class="cem-form-label">Adresse (slug)</span>
									<div class="cem-slug-row">
										<span class="cem-slug-prefix">/</span>
										<input
											class="cem-input"
											type="text"
											placeholder="nos-ateliers"
											value={newPage.slug}
											oninput={(event) => {
												slugTouched = true;
												newPage.slug = event.currentTarget.value;
											}}
										/>
									</div>
								</label>
							</div>
							<label class="cem-check-row">
								<input type="checkbox" bind:checked={newPage.addToMenu} />
								<span>Ajouter automatiquement un lien dans le menu</span>
							</label>
							<button
								type="button"
								class="cem-btn cem-btn-primary"
								disabled={creating || !newPage.title.trim()}
								onclick={() => createPageAndOpen({ ...newPage, addToMenu: newPage.addToMenu })}
							>
								{creating ? 'Création…' : 'Créer la page et l’ouvrir'}
							</button>
						</div>

						<div class="cem-panel-section">
							<h3 class="cem-panel-title">Pages du site</h3>
							{#if pagesLoading}
								<p class="cem-settings-note">Chargement…</p>
							{:else}
								<div class="cem-page-list">
									{#each pages as page (page.id || page.slug)}
										<div class="cem-page-row">
											<div>
												<p class="cem-theme-name">{page.title}</p>
												<p class="cem-theme-meta">/{page.slug}</p>
											</div>
											<button
												type="button"
												class="cem-btn cem-btn-dark"
												onclick={() => openPage(page.slug)}
											>
												Ouvrir / éditer
											</button>
										</div>
									{/each}
								</div>
							{/if}
						</div>

						{#if editor.page?.doc}
							<div class="cem-panel-section">
								<h3 class="cem-panel-title">SEO de la page « {editor.page.doc.title} »</h3>
								<p class="cem-settings-note">
									Champs optionnels : s'ils sont vides, le titre, la description et l'image définis dans l'onglet
									SEO du site sont utilisés.
								</p>
								<label class="cem-form-field cem-form-field-wide">
									<span class="cem-form-label">Titre SEO de la page</span>
									<input
										class="cem-input"
										type="text"
										placeholder="Ex : Cours de mosaïque à Lille"
										value={editor.page.doc.seo?.title ?? ''}
										oninput={(event) => setPageSeo('title', event.currentTarget.value)}
									/>
								</label>
								<label class="cem-form-field cem-form-field-wide">
									<span class="cem-form-label">Description meta de la page</span>
									<textarea
										class="cem-input cem-textarea"
										rows="3"
										placeholder="Résumé affiché dans les résultats de recherche (160 caractères conseillés)"
										value={editor.page.doc.seo?.description ?? ''}
										oninput={(event) => setPageSeo('description', event.currentTarget.value)}
									></textarea>
								</label>
								<label class="cem-form-field cem-form-field-wide">
									<span class="cem-form-label">Image de partage de la page (URL ou /images/…)</span>
									<input
										class="cem-input"
										type="text"
										placeholder="/images/atelier-mosaique-1.jpg"
										value={editor.page.doc.seo?.og_image ?? ''}
										oninput={(event) => setPageSeo('og_image', event.currentTarget.value)}
									/>
								</label>
								<SwitchField
									label="Indexer cette page"
									value={(editor.page.doc.seo?.robots || 'index') === 'index'}
									options={[
										[true, 'Indexer'],
										[false, 'Ne pas indexer']
									]}
									oninput={(value) => setPageSeo('robots', value ? 'index' : 'noindex')}
								/>
							</div>
						{/if}
					</div>
				{:else if tab === 'theme'}
					{#if themeSection === 'layout'}
						{@render renderFields(layoutFields)}
					{:else if themeSection === 'menu'}
						{@render renderFields(menuFields)}
					{:else if themeSection === 'distribution'}
						<p class="cem-settings-note">
							Choisissez la disposition (liste verticale, liste horizontale ou grille) et la répartition
							des éléments pour l’en-tête, le menu, les listes à puces et les galeries d’images. Les
							valeurs « Automatique » conservent le comportement responsive d’origine.
						</p>
						{@render renderFields(distributionFields)}
					{:else if themeSection === 'colors'}
						<div class="cem-palette-editor">
							<div class="cem-palette-editor-head">
								<div>
									<h3 class="cem-panel-title">Palette du thème</h3>
									<p class="cem-settings-note">
										Toutes les couleurs du site peuvent pointer vers une couleur de cette palette
										(<code>palette:id</code>) ou utiliser une couleur personnalisée. Modifier une couleur
										de la palette met à jour tous les réglages qui l'utilisent.
									</p>
								</div>
								<button type="button" class="cem-btn cem-btn-primary cem-btn-small" onclick={addThemeColor}>
									+ Ajouter
								</button>
							</div>
							<div class="cem-palette-rows">
								{#each palette as item, index (item.id)}
									<div class="cem-palette-row">
										<div class="cem-palette-row-head">
											<span class="cem-palette-id">palette:{item.id}</span>
											<button
												type="button"
												class="cem-btn cem-btn-danger cem-btn-icon cem-btn-small"
												disabled={CORE_PALETTE_IDS.has(item.id)}
												title={CORE_PALETTE_IDS.has(item.id)
													? 'Couleur de base du thème (non supprimable)'
													: 'Supprimer cette couleur de la palette'}
												aria-label={`Supprimer la couleur ${item.name}`}
												onclick={() => removeThemeColor(index)}
											>
												×
											</button>
										</div>
										<div class="cem-palette-row-fields">
											<input
												class="cem-input cem-palette-name"
												type="text"
												value={item.name}
												aria-label={`Nom de la couleur ${item.id}`}
												oninput={(event) => updatePaletteColor(index, 'name', event.currentTarget.value)}
											/>
											<ColorField
												label={item.name}
												value={item.value}
												palette={[]}
												showSource={false}
												fallback="#000000"
												oninput={(value) => updatePaletteColor(index, 'value', value || '#000000')}
												onreset={() => resetPaletteColor(index, 'value', '#000000')}
											/>
										</div>
									</div>
								{/each}
							</div>
						</div>
						<h3 class="cem-panel-title cem-panel-title-spaced">Couleurs des éléments</h3>
						<p class="cem-settings-note">
							Choisissez « Couleur du thème » pour lier un réglage à la palette, ou « Personnalisée » pour
							une couleur HSLA indépendante. « Auto » restaure la couleur d'héritage.
						</p>
						{@render renderFields(colorFields)}
					{:else if themeSection === 'typo'}
						{@render renderFields(typoFields)}
						<div class="cem-setting-group">
							<h4 class="cem-group-title">Titres H1 à H6</h4>
							<ChoiceSlider
								label="Niveau de titre"
								value={headingTypoLevel}
								options={HEADING_LEVEL_OPTIONS}
								oninput={(value) => (headingTypoLevel = value)}
							/>
						</div>
						<div class="cem-setting-group">
							<h4 class="cem-group-title">Titre {headingTypoLevel.toUpperCase()}</h4>
							{#each headingTypoFieldsFor(headingTypoLevel) as field (field.key)}
								{@render renderFieldControl(
									field,
									editor.site.theme?.[field.key],
									(value) => setTheme(field.key, value),
									null
								)}
							{/each}
						</div>
						{@render renderFields(headingCommonTypoFields)}
						{@render renderFields(typoFooterFields)}
					{:else if themeSection === 'spacing'}
						{@render renderFields(spacingFields)}
						<div class="cem-setting-group">
							<h4 class="cem-group-title">Titres H1 à H6</h4>
							<ChoiceSlider
								label="Niveau de titre"
								value={headingSpacingLevel}
								options={HEADING_LEVEL_OPTIONS}
								oninput={(value) => (headingSpacingLevel = value)}
							/>
						</div>
						<div class="cem-setting-group">
							<h4 class="cem-group-title">Titre {headingSpacingLevel.toUpperCase()}</h4>
							{#each headingSpacingFieldsFor(headingSpacingLevel) as field (field.key)}
								{@render renderFieldControl(
									field,
									editor.site.theme?.[field.key],
									(value) => setTheme(field.key, value),
									null
								)}
							{/each}
						</div>
						{@render renderFields(faqSpacingFields)}
						{@render renderFields(headingCommonSpacingFields)}
					{:else if themeSection === 'buttons'}
						<div class="cem-setting-group">
						<SwitchField
							label="État survol du bouton"
							value={buttonState === 'hover'}
							options={[
								[true, 'Survol'],
								[false, 'Normal']
							]}
							oninput={(value) => (buttonState = value ? 'hover' : 'normal')}
						/>
						{#if buttonState === 'normal'}
							{@render renderFields(buttonNormalFields)}
						{:else}
							{@render renderFields(buttonHoverFields)}
						{/if}
						</div>
						{@render renderFields(buttonTransitionFields)}
					{:else if themeSection === 'form'}
						<p class="cem-settings-note">
							Apparence du formulaire de contact et du formulaire de réservation : conteneur, champs,
							espacements, bordures, couleurs (textes saisis, labels, placeholders et textes d’aide),
							typographie (tailles, graisses, interlignes, interlettrages des textes saisis, placeholders
							et labels), affichage des labels et focus (couleur unique ou aléatoire selon l’harmonie à
							chaque focus). Par défaut, les textes saisis et les placeholders ont la taille et la graisse
							des paragraphes. Le bouton <strong>Mobile</strong> règle une valeur propre au mobile ; sans
							surcharge, la valeur bureau est utilisée.
						</p>
						{@render renderFields(formFields)}
					{:else if themeSection === 'shop'}
						<p class="cem-settings-note">
							Apparence de la boutique, de la fiche produit, du panier et du menu
							<strong>Mon panier</strong> (icône + nombre d'articles). Les produits et le panier
							sont présentés sans vue carte, avec des séparateurs par bordure dans le panier.
							Le bouton <strong>Mobile</strong> permet de régler une valeur propre au mobile.
						</p>
						{@render renderFields(shopFields)}
					{:else if themeSection === 'radius'}
						<p class="cem-settings-note">
							Arrondi des boutons : 0 = coins carrés. Arrondi des images : 0 = arrondi automatique
							(10 à 20 px selon l’écran). Le bouton <strong>Mobile</strong> permet de régler une valeur
							propre au mobile (0 = valeur bureau).
						</p>
						{@render renderFields(radiusFields)}
					{:else if themeSection === 'images'}
						<p class="cem-settings-note">
							Hauteur des images du contenu, recadrées en <code>object-fit: cover</code> : réglage
							général (repli) et hauteur distincte pour les images seules (groupe 1 colonne), les
							duos / galeries sur 2 colonnes et les galeries sur 3 colonnes. 0 = hauteur automatique
							selon le format d’origine du bloc. Le bouton <strong>Mobile</strong> permet de régler
							une hauteur propre au mobile pour chaque paramètre.
						</p>
						{@render renderFields(imageFields)}
					{:else if themeSection === 'objects'}
						<p class="cem-settings-note">
							Les objets de fond sont visibles aussi sur mobile. Le bouton <strong>Mobile</strong> à côté
							d'un paramètre permet de régler sa valeur spécifique pour mobile (0 = valeur desktop) :
							position X/Y de chaque objet, opacité et échelle.
						</p>
						{@render renderFields(objectFields)}
					{:else if themeSection === 'rolly'}
						<p class="cem-settings-note">
							Le bouton <strong>Mobile</strong> à côté des tailles, espacements, marges et padding permet
							de régler leur valeur propre au mobile (0 ou 0 partout = valeur desktop / automatique). La
							largeur de la poignée de scroll sur mobile est réglable séparément (0 = poignée cachée).
						</p>
						{@render renderFields(rollyFields)}
					{:else if themeSection === 'edition'}
						<p class="cem-settings-note">
							Apparence des aides à l’édition en place. Les contours pointillés des textes et blocs
							modifiables peuvent être affichés uniquement au survol (par défaut), toujours ou jamais.
						</p>
						{@render renderFields(editionFields)}
					{/if}
				{:else if tab === 'animations'}
					{#if animSection === 'elements'}
						<div class="cem-setting-group">
							<h4 class="cem-group-title">Élément</h4>
							<ChoiceSlider
								label="Type d'élément"
								value={elementType}
								options={ANIM_ELEMENT_OPTIONS}
								oninput={(value) => (elementType = value)}
							/>
							<SwitchField
								label="État survol"
								value={stateName === 'hover'}
								options={[
									[true, 'Survol'],
									[false, 'Normal']
								]}
								oninput={(value) => (stateName = value ? 'hover' : 'normal')}
							/>
						</div>
						{#if stateName === 'normal'}
							<div class="cem-setting-group">
								<h4 class="cem-group-title">Transition</h4>
								<SwitchField
									label="Animation activée"
									value={currentElementState.animation_enabled !== false}
									options={[
										[true, 'Oui'],
										[false, 'Non']
									]}
									oninput={(value) => setElementState('animation_enabled', value)}
									onreset={() => resetElementStateKey('animation_enabled')}
								/>
								<ChoiceSlider
									label="Dynamique de l'élément"
									value={currentElementState.dynamic || dynamics[0]?.id || 'fluid'}
									options={dynamicOptions}
									compact
									oninput={(value) => setElementState('dynamic', value)}
									onreset={() => resetElementStateKey('dynamic')}
								/>
							</div>
						{/if}
						<div class="cem-setting-group">
							<h4 class="cem-group-title">
								{ANIM_STATE_OPTIONS.find(([id]) => id === stateName)?.[1]} —
								{ANIM_ELEMENT_OPTIONS.find(([id]) => id === elementType)?.[1]}
							</h4>
							{#each statePropertyFields as field (field.key)}
								{#if field.kind === 'color'}
									<ColorField
										label={field.label}
										value={currentElementState[field.key] ?? ''}
										allowAuto={true}
										fallback={resolveStateFallback(field, elementType, stateName)}
										palette={palette}
										oninput={(value) => setElementState(field.key, value)}
										onreset={() => resetElementStateKey(field.key)}
									/>
								{:else}
									<ParamSlider
										label={field.label}
										value={Number(
											currentElementState[field.key] ??
												(field.key === 'scale' || field.key === 'opacity' ? 1 : 0)
										)}
										min={field.min}
										max={field.max}
										step={field.step}
										unit={field.unit || ''}
										oninput={(value) => setElementState(field.key, value)}
										onreset={() => resetElementStateKey(field.key)}
									/>
								{/if}
							{/each}
						</div>
					{:else if animSection === 'dynamics'}
						<p class="cem-settings-note">
							Créez vos propres dynamiques d'animation : durée, délai, décalage entre éléments (stagger) et
							courbe. Les courbes « Stop motion » avancent par paliers pour un rendu saccadé image par image.
						</p>
						<div class="cem-dynamic-list">
							{#each dynamics as dyn, index (dyn.id)}
								{@const isOpen = openDynamicId === dyn.id}
								<div class="cem-dynamic-accordion" class:is-open={isOpen}>
									<div class="cem-dynamic-accordion-head">
										<button
											type="button"
											class="cem-dynamic-toggle"
											aria-expanded={isOpen}
											onclick={() => (openDynamicId = isOpen ? null : dyn.id)}
										>
											<span class="cem-dynamic-chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
											<span class="cem-dynamic-title">{dyn.name || dyn.id}</span>
										</button>
										<button
											type="button"
											class="cem-btn cem-btn-danger cem-btn-icon cem-btn-small"
											disabled={dynamics.length <= 1}
											title="Supprimer cette dynamique"
											aria-label={`Supprimer la dynamique ${dyn.name}`}
											onclick={(event) => {
												event.stopPropagation();
												if (openDynamicId === dyn.id) openDynamicId = null;
												removeDynamic(index);
											}}
										>
											×
										</button>
									</div>
									{#if isOpen}
										<div class="cem-dynamic-panel" transition:slide={{ duration: 220 }}>
											<label class="cem-dynamic-field">
												<span class="cem-param-label">Nom</span>
												<input
													class="cem-input cem-dynamic-name"
													type="text"
													value={dyn.name}
													aria-label={`Nom de la dynamique ${dyn.id}`}
													oninput={(event) => {
														dyn.name = event.currentTarget.value;
														touch();
													}}
												/>
											</label>
											<ParamSlider
												label="Durée"
												value={Number(dyn.duration) || 0}
												min={40}
												max={4000}
												step={10}
												unit="ms"
												oninput={(value) => {
													dyn.duration = value;
													touch();
												}}
												onreset={() => resetDynamicKey(dyn, 'duration', 650)}
											/>
											<ParamSlider
												label="Délai avant le lancement"
												value={Number(dyn.delay) || 0}
												min={0}
												max={3000}
												step={10}
												unit="ms"
												oninput={(value) => {
													dyn.delay = value;
													touch();
												}}
												onreset={() => resetDynamicKey(dyn, 'delay', 0)}
											/>
											<ParamSlider
												label="Stagger (décalage entre éléments)"
												value={Number(dyn.stagger) || 0}
												min={0}
												max={1500}
												step={5}
												unit="ms"
												oninput={(value) => {
													dyn.stagger = value;
													touch();
												}}
												onreset={() => resetDynamicKey(dyn, 'stagger', 110)}
											/>
											<ChoiceSlider
												label="Easing / courbe"
												value={dyn.easing || 'fluid'}
												options={ANIM_EASING_OPTIONS}
												compact
												oninput={(value) => {
													dyn.easing = value;
													touch();
												}}
												onreset={() => resetDynamicKey(dyn, 'easing', 'fluid')}
											/>
										</div>
									{/if}
								</div>
							{/each}
						</div>
						<div class="cem-dynamic-add">
							<input
								class="cem-input"
								type="text"
								placeholder="Nom de la nouvelle dynamique"
								bind:value={newDynamicName}
								onkeydown={(event) => {
									if (event.key === 'Enter') addDynamic();
								}}
							/>
							<button type="button" class="cem-btn cem-btn-primary" onclick={addDynamic}>
								+ Ajouter
							</button>
						</div>
					{:else if animSection === 'titles'}
						<p class="cem-settings-note">
							Animation des titres H1, identique au rendu du logo : chargement une fois par page et
							relance au survol (activables séparément), dynamique, nombre de couleurs par lettre, mode
							harmonique, couleur de base et les deux amplitudes (rotation et déplacement vertical). Sans
							réglage enregistré ici, ces valeurs reprennent celles de l’animation du logo.
						</p>
						{@render renderSectionFields('title_animation', titleAnim, titleAnimationFields)}
					{:else if animSection === 'page'}
						<p class="cem-settings-note">
							Séquence d'entrée complète : l'en-tête apparaît lentement élément par élément, puis le contenu
							de la page se dévoile dans l'ordre (durée et décalage réglables pour le contenu), puis les
							objets mosaïques du fond arrivent presque simultanément avec le contenu. À la navigation
							interne, le contenu de la page sort de haut en bas avant que la nouvelle page ne s'affiche
							(préchargée pendant la sortie), sans rejouer l'en-tête ni le fond. Désactivée automatiquement
							si « réduire les animations » est actif sur l'appareil.
						</p>
						<button type="button" class="cem-btn cem-btn-primary cem-preview-btn" onclick={previewPageEntry}>
							Rejouer l'aperçu de l'animation d'entrée
						</button>
						{@render renderSectionFields('page_animation', pageAnim, pageAnimationFields)}
					{:else if animSection === 'intro'}
						<p class="cem-settings-note">
							Animation d'introduction affichée à la première visite du site (toutes les pages) et à
							chaque arrivée directe sur l'accueil. Le cœur de l'animation reprend le rendu du logo :
							apparition lettre par lettre, cycle de couleurs harmoniques et <strong>les deux
							amplitudes</strong> (rotation et déplacement vertical aléatoires). Sur bureau et sur les
							pages de contenu mobile, les lettres effectuent ensuite la sortie cartoon (agrandissement,
							réduction et disparition). Sur mobile, uniquement sur la page d'accueil, chaque lettre
							s'envole vers sa position exacte dans le header (groupe « Envol mobile (accueil
							uniquement) »). Le bouton <strong>Mobile</strong> règle la valeur mobile d'un paramètre
							d'apparition (sans surcharge, la valeur bureau est utilisée).
						</p>
						<div class="cem-intro-live">
							<div class="cem-intro-live-actions">
								<button
									type="button"
									class="cem-btn cem-btn-primary"
									onclick={toggleIntroLivePreview}
								>
									{siteIntro.livePreview
										? "Arrêter l'aperçu en direct"
										: "Afficher l'intro en direct (boucle)"}
								</button>
								{#if siteIntro.livePreview}
									<button
										type="button"
										class="cem-btn cem-btn-dark"
										onclick={toggleIntroPreviewPlayback}
									>
										{siteIntro.previewPlaying ? 'Pause' : 'Lecture'}
									</button>
								{/if}
							</div>
							<SwitchField
								label="Lecture en boucle"
								value={siteIntro.previewLoop}
								options={[
									[true, 'Oui'],
									[false, 'Non']
								]}
								oninput={setIntroPreviewLoop}
							/>
							{#if siteIntro.livePreview}
								<ParamSlider
									label="Curseur de temps de l'intro"
									value={Math.round(siteIntro.previewTime)}
									min={0}
									max={Math.max(10, Math.round(siteIntro.previewDuration || 10))}
									step={10}
									unit="ms"
									oninput={seekIntroPreview}
								/>
								<p class="cem-param-help">
									Temps courant : {Math.round(siteIntro.previewTime)} ms /
									{Math.round(siteIntro.previewDuration)} ms. L'aperçu se met à jour en direct
									pendant la modification des réglages ci-dessous ; le curseur met en pause sur
									l'instant choisi.
								</p>
							{/if}
						</div>
						<button type="button" class="cem-btn cem-btn-primary cem-preview-btn" onclick={previewSiteIntro}>
							Rejouer l'intro (une fois)
						</button>
						{@render renderSectionFields('intro_animation', introAnim, introAnimationFields)}
					{:else if animSection === 'logo'}
						<p class="cem-settings-note">
							Au survol du logo, chaque lettre clignote avec plusieurs couleurs harmoniques et tourne
							aléatoirement autour de son centre de gravité avec un déplacement vertical aléatoire. La
							dynamique choisie s'applique à chaque lettre (stagger entre lettres, durée, easing, stop
							motion ou fluide). Le lancement automatique (jamais appliqué aux liens) peut être régulier ou
							irrégulier. Lorsque « Animer tous les liens comme le logo » est activé, tous les liens du
							site (menu, contenu, pied de page) reprennent ces réglages au survol avec des amplitudes
							divisées par le diviseur configuré (2 par défaut, soit la moitié du logo) ; lorsqu'il est
							désactivé, chaque lien prend au survol une couleur aléatoire issue de l'harmonie choisie
							ci-dessous. Les boutons (ex. « Réserver ») n'ont jamais d'animation de texte : leur fond
							prend uniquement une couleur aléatoire selon cette même harmonie, différente à chaque survol.
							Sur mobile, le logo (et le petit logo de la barre supérieure) peut être animé en continu
							grâce à l'option « Logo animé en continu sur mobile ». Si l'animation continue est désactivée,
							le mobile utilise son propre lancement automatique avec ses intervalles dédiés (régulier ou
							irrégulier), indépendants de ceux du desktop. Les réglages des titres H1 se trouvent dans le
							sous-onglet dédié « Titres » ; ceux du menu de la page active restent ci-dessous.
						</p>
						{@render renderSectionFields('logo_animation', logoAnim, logoAnimationFields)}
					{:else if animSection === 'mosaic'}
						<p class="cem-settings-note">
							Vue plein écran <strong>Mosaïque du logo</strong>, affichée uniquement lorsque vous
							l'activez ci-dessous (comme l'aperçu live de l'intro). Chaque lettre du logo est
							découpée indépendamment en morceaux de mosaïque (Voronoï, grille régulière, briques
							ou triangles) : un morceau ne traverse jamais deux lettres. Par défaut, un
							<strong>battement de cœur</strong> disperse tous les morceaux comme un feu
							d'artifice (élastique), marque un léger délai puis les rassemble (élastique) à
							l'ouverture ou avec <strong>Rejouer l'assemblage</strong> ; le mode
							<strong>Assemblage depuis l'éclaté</strong> reste disponible. Les réglages de découpe,
							de couleurs ou de taille mettent la mosaïque à jour en direct sans rejouer
							l'animation. Au survol de la souris, les morceaux proches se déplacent et se
							replacent automatiquement.
						</p>
						<div class="cem-intro-live">
							<div class="cem-intro-live-actions">
								<button
									type="button"
									class="cem-btn cem-btn-primary"
									onclick={toggleMosaicLogoView}
								>
									{mosaicLogoView.active
										? 'Arrêter la vue Mosaïque du logo'
										: 'Afficher la vue Mosaïque du logo'}
								</button>
								<button
									type="button"
									class="cem-btn cem-btn-dark"
									onclick={replayMosaicLogoView}
								>
									Rejouer l’assemblage
								</button>
							</div>
							<p class="cem-param-help">
								La vue s'affiche par-dessus la page et se ferme avec le bouton ci-dessus, la
								croix en haut à gauche ou Échap. Elle se ferme aussi automatiquement à la
								fermeture du panneau ou à la sortie de l'édition.
							</p>
						</div>
						{@render renderSectionFields(
							'mosaic_logo_animation',
							mosaicAnim,
							mosaicLogoFields
						)}
					{:else if animSection === 'halo'}
						<p class="cem-settings-note">
							Effet <strong>Halo Mosaic</strong> (svelte-bits HoloMosaic) : un canvas WebGL de tuiles
							holographiques apparaît au survol des images, avec le mode de fusion choisi. Tous les
							paramètres du shader sont réglables ci-dessous. En mode édition, l'effet est désactivé.
						</p>
						<div class="cem-setting-group">
							<h4 class="cem-group-title">Préréglage</h4>
							<label class="cem-param cem-select-param">
								<span class="cem-param-label">Préréglage de l'effet</span>
								<select
									class="cem-input cem-select"
									value={imageHalo.preset || 'chrome'}
									onchange={(event) => applyHaloPreset(event.currentTarget.value)}
								>
									{#each HALO_PRESET_OPTIONS as [value, label] (value)}
										<option {value}>{label}</option>
									{/each}
								</select>
							</label>
						</div>
						{@render renderSectionFields('image_halo', imageHalo, haloFields)}
					{/if}
				{:else if tab === 'seo'}
					<div class="cem-section-stack">
						<p class="cem-settings-note">
							Options de référencement : balises meta, Open Graph / Twitter, données structurées
							<code>JSON-LD</code> (établissement local), vérification Google / Bing, Google Tag Manager,
							<code>sitemap.xml</code> et <code>robots.txt</code> générés automatiquement.
						</p>
						{#each seoFields as field (field.key)}
							{#if field.kind === 'text'}
								<label class="cem-form-field cem-form-field-wide">
									<span class="cem-form-label">{field.label}</span>
									<input
										class="cem-input"
										type="text"
										value={siteSeo[field.key] ?? ''}
										oninput={(event) => setField('seo', field.key, event.currentTarget.value)}
									/>
								</label>
							{:else if field.kind === 'textarea'}
								<label class="cem-form-field cem-form-field-wide">
									<span class="cem-form-label">{field.label}</span>
									<textarea
										class="cem-input cem-textarea"
										rows="3"
										value={siteSeo[field.key] ?? ''}
										oninput={(event) => setField('seo', field.key, event.currentTarget.value)}
									></textarea>
								</label>
							{:else if field.kind === 'choice'}
								{#if field.options?.length === 2}
									<SwitchField
										label={field.label}
										value={siteSeo[field.key] ?? field.options[0][0]}
										options={field.options}
										oninput={(value) => setField('seo', field.key, value)}
									/>
								{:else}
									<ChoiceSlider
										label={field.label}
										value={siteSeo[field.key] ?? field.options?.[0]?.[0] ?? ''}
										options={field.options || []}
										oninput={(value) => setField('seo', field.key, value)}
									/>
								{/if}
							{:else if field.kind === 'color'}
								<ColorField
									label={field.label}
									value={siteSeo[field.key] ?? ''}
									allowAuto={true}
									fallback={resolveColorValue(currentTheme, currentTheme.background_color, '#ffffff') || '#ffffff'}
									palette={palette}
									oninput={(value) => setField('seo', field.key, value)}
								/>
							{/if}
						{/each}
						<p class="cem-settings-note">
							Adresse du sitemap : <code>{(siteSeo.canonical_base || '').replace(/\/+$/, '')}/sitemap.xml</code>
						</p>
					</div>
				{:else if tab === 'reservation'}
					<div class="cem-section-stack">
						<label class="cem-form-field cem-form-field-wide">
							<span class="cem-form-label">Texte d’introduction (page réservation)</span>
							<textarea
								class="cem-input cem-textarea"
								rows="4"
								value={editor.site.reservation?.intro ?? ''}
								oninput={(event) => setField('reservation', 'intro', event.currentTarget.value)}
							></textarea>
						</label>
						<label class="cem-form-field cem-form-field-wide">
							<span class="cem-form-label">Note (horaires / conditions)</span>
							<textarea
								class="cem-input cem-textarea"
								rows="3"
								value={editor.site.reservation?.note ?? ''}
								oninput={(event) => setField('reservation', 'note', event.currentTarget.value)}
							></textarea>
						</label>
						<ParamSlider
							label="Nombre maximum de participants par atelier"
							value={Number(editor.site.reservation?.max_participants ?? 5)}
							min={1}
							max={20}
							step={1}
							oninput={(value) => setField('reservation', 'max_participants', value)}
							onreset={() => resetGroupKey('reservation', 'max_participants', 5)}
						/>
					</div>
								{:else if tab === 'achievements'}
					<div class="cem-section-stack">
						<p class="cem-settings-note">
							Réglez le rendu de la grille <strong>Réalisations</strong> du site public. Les
							éléments (images, galeries, vidéos) s’ajoutent depuis
							<strong>Administration → Images</strong> avec le switch « Réalisations » ; leur
							ordre, leur titre et leur date se modifient directement sur la page en mode
							édition grâce aux flèches.
						</p>
						<label class="cem-form-field cem-form-field-wide">
							<span class="cem-form-label">Type de masonry</span>
							<select
								class="cem-input cem-select"
								value={achievementLayout.masonry}
								onchange={(event) => setAchievementLayout('masonry', event.currentTarget.value)}
							>
								{#each ACHIEVEMENT_MASONRY_OPTIONS as [value, label] (value)}
									<option {value}>{label}</option>
								{/each}
							</select>
						</label>
						<ParamSlider
							label="Nombre de colonnes"
							value={achievementLayout.columns}
							min={1}
							max={6}
							step={1}
							oninput={(value) => setAchievementLayout('columns', value)}
						/>
						<ParamSlider
							label="Espace entre les éléments"
							value={achievementLayout.gap}
							min={0}
							max={120}
							step={2}
							unit="px"
							oninput={(value) => setAchievementLayout('gap', value)}
						/>
						<ParamSlider
							label="Décalage entre les éléments (effet masonry)"
							value={achievementLayout.offset}
							min={0}
							max={240}
							step={2}
							unit="px"
							oninput={(value) => setAchievementLayout('offset', value)}
						/>
						<ParamSlider
							label="Arrondi des éléments"
							value={achievementLayout.radius}
							min={0}
							max={80}
							step={2}
							unit="px"
							oninput={(value) => setAchievementLayout('radius', value)}
						/>
						<label class="cem-form-field cem-form-field-wide">
							<span class="cem-form-label">Ratios des éléments</span>
							<select
								class="cem-input cem-select"
								value={achievementLayout.ratio_mode}
								onchange={(event) => setAchievementLayout('ratio_mode', event.currentTarget.value)}
							>
								<option value="uniform">Tous les éléments au même ratio</option>
								<option value="mixed">Plusieurs ratios cumulés / simultanés</option>
							</select>
						</label>
						{#if achievementLayout.ratio_mode === 'uniform'}
							<label class="cem-form-field cem-form-field-wide">
								<span class="cem-form-label">Ratio unique</span>
								<select
									class="cem-input cem-select"
									value={achievementLayout.ratio_single}
									onchange={(event) => setAchievementLayout('ratio_single', event.currentTarget.value)}
								>
									{#each ACHIEVEMENT_RATIO_OPTIONS as [value, label] (value)}
										<option {value}>{label}</option>
									{/each}
								</select>
							</label>
						{:else}
							<div class="cem-form-field cem-form-field-wide">
								<span class="cem-form-label">
									Ratios utilisés (cliquez pour activer / désactiver, au moins un)
								</span>
								<div class="cem-ach-ratio-options">
									{#each ACHIEVEMENT_RATIO_OPTIONS as [value, label] (value)}
										{@const active = achievementLayout.ratios.includes(value)}
										<button
											type="button"
											class="cem-ach-ratio-option {active ? 'is-active' : ''}"
											aria-pressed={active}
											onclick={() => toggleAchievementRatio(value)}
										>
											{label}
										</button>
									{/each}
								</div>
								<p class="cem-settings-note">
									Les éléments reçoivent ces ratios en alternance dans l’ordre de la grille.
								</p>
							</div>
						{/if}
						<label class="cem-form-field cem-form-field-wide">
							<span class="cem-form-label">Position des titres et dates</span>
							<select
								class="cem-input cem-select"
								value={achievementLayout.title_position}
								onchange={(event) =>
									setAchievementLayout('title_position', event.currentTarget.value)}
							>
								{#each ACHIEVEMENT_TITLE_POSITION_OPTIONS as [value, label] (value)}
									<option {value}>{label}</option>
								{/each}
							</select>
						</label>
						<label class="cem-form-field cem-form-field-wide">
							<span class="cem-form-label">Disposition du titre et de la date</span>
							<select
								class="cem-input cem-select"
								value={achievementLayout.date_layout}
								onchange={(event) => setAchievementLayout('date_layout', event.currentTarget.value)}
							>
								{#each ACHIEVEMENT_DATE_LAYOUT_OPTIONS as [value, label] (value)}
									<option {value}>{label}</option>
								{/each}
							</select>
						</label>
						<div class="cem-ach-toggle-grid">
							<label class="cem-ach-check">
								<input
									type="checkbox"
									checked={achievementLayout.show_title}
									onchange={(event) =>
										setAchievementLayout('show_title', event.currentTarget.checked)}
								/>
								<span>Afficher les titres</span>
							</label>
							<label class="cem-ach-check">
								<input
									type="checkbox"
									checked={achievementLayout.show_date}
									onchange={(event) =>
										setAchievementLayout('show_date', event.currentTarget.checked)}
								/>
								<span>Afficher les dates</span>
							</label>
							<label class="cem-ach-check">
								<input
									type="checkbox"
									checked={achievementLayout.show_overlay}
									onchange={(event) =>
										setAchievementLayout('show_overlay', event.currentTarget.checked)}
								/>
								<span>Texte en superposition sur l’image</span>
							</label>
						</div>
						<div class="cem-email-reset-row">
							<button
								type="button"
								class="cem-btn cem-btn-danger cem-btn-small"
								onclick={resetAchievementsLayout}
							>
								Réinitialiser le rendu des réalisations
							</button>
						</div>
					</div>
				{:else if tab === 'emails'}
					<div class="cem-section-stack cem-email-editor">
						<p class="cem-settings-note">
							Chaque e-mail est un modèle HTML + texte. Modifiez l’objet, les textes, les liens,
							les libellés du récapitulatif et l’apparence : l’aperçu se met à jour en direct dans
							la vue du site. Les éléments d’identité (logo, accroche, adresse, téléphone, e-mail)
							proviennent de l’onglet <strong>Identité</strong>.
						</p>
						<label class="cem-form-field cem-form-field-wide">
							<span class="cem-form-label">Modèle d’e-mail</span>
							<select class="cem-input cem-select" bind:value={emailTemplateId}>
								{#each EMAIL_TEMPLATE_OPTIONS as [id, label] (id)}
									<option value={id}>{label}</option>
								{/each}
							</select>
						</label>

						<div class="cem-setting-group">
							<h4 class="cem-group-title">Contenu de l’e-mail</h4>
							{#each emailTemplateContentFields as field (field.key)}
								{@render renderEmailTemplateField(field)}
							{/each}
						</div>

						<div class="cem-setting-group">
							<h4 class="cem-group-title">Boutons &amp; liens</h4>
							{#each emailTemplateLinkFields as field (field.key)}
								{@render renderEmailTemplateField(field)}
							{/each}
						</div>

						<div class="cem-email-reset-row">
							<button
								type="button"
								class="cem-btn cem-btn-danger cem-btn-small"
								onclick={resetEmailTemplate}
							>
								Réinitialiser ce modèle
							</button>
						</div>

						<div class="cem-dynamic-list">
							{#each EMAIL_SECTIONS as [id, label] (id)}
								{@const isOpen = emailOpenSection === id}
								<div class="cem-dynamic-accordion" class:is-open={isOpen}>
									<div class="cem-dynamic-accordion-head">
										<button
											type="button"
											class="cem-dynamic-toggle"
											aria-expanded={isOpen}
											onclick={() => toggleEmailSection(id)}
										>
											<span class="cem-dynamic-chevron" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
											<span class="cem-dynamic-title">{label}</span>
										</button>
									</div>
									{#if isOpen}
										<div class="cem-dynamic-panel" transition:slide={{ duration: 220 }}>
											{#if id === 'variables'}
												<p class="cem-settings-note">
													À insérer dans les champs texte, l’objet, les titres, les libellés ou les liens :
												</p>
												<dl class="cem-email-placeholders">
													{#each EMAIL_PLACEHOLDERS as [token, description] (token)}
														<div>
															<dt><code>{token}</code></dt>
															<dd>{description}</dd>
														</div>
													{/each}
												</dl>
											{:else if id === 'labels'}
												<div class="cem-form-grid">
													{#each EMAIL_LABEL_FIELDS as field (field.key)}
														<label class="cem-form-field">
															<span class="cem-form-label">{field.label}</span>
															<input
																class="cem-input"
																type="text"
																value={emailLabelValue(field.key)}
																oninput={(event) => setEmailLabel(field.key, event.currentTarget.value)}
															/>
														</label>
													{/each}
												</div>
											{:else if id === 'style'}
												{#each EMAIL_STYLE_COLOR_GROUPS as group (group.title)}
													<div class="cem-setting-group">
														<h4 class="cem-group-title">{group.title}</h4>
														{#each group.fields as field (field.key)}
															<ColorField
																label={field.label}
																value={emailColorValue(field.key)}
																allowAuto={false}
																fallback={DEFAULT_EMAIL_COLORS[field.key] || '#000000'}
																palette={palette}
																oninput={(value) => setEmailStyleColor(field.key, value)}
																onreset={() => resetEmailStyleColor(field.key)}
															/>
														{/each}
													</div>
												{/each}
												<div class="cem-setting-group">
													<h4 class="cem-group-title">Typographie &amp; dimensions</h4>
													{#each EMAIL_STYLE_TEXT_FIELDS as field (field.key)}
														<label class="cem-form-field cem-form-field-wide">
															<span class="cem-form-label">{field.label}</span>
															<input
																class="cem-input"
																type="text"
																placeholder={field.placeholder || ''}
																value={emailStyleValue(field.key)}
																oninput={(event) => setEmailStyle(field.key, event.currentTarget.value)}
															/>
														</label>
													{/each}
													{#each EMAIL_STYLE_NUMBER_FIELDS as field (field.key)}
														<ParamSlider
															label={field.label}
															value={emailStyleNumber(field.key, DEFAULT_EMAIL_SETTINGS.style[field.key])}
															min={field.min}
															max={field.max}
															step={field.step}
															unit={field.unit || ''}
															oninput={(value) => setEmailStyle(field.key, value)}
															onreset={() => resetEmailStyleKey(field.key)}
														/>
													{/each}
												</div>
												<div class="cem-setting-group">
													<h4 class="cem-group-title">En-tête</h4>
													<div class="cem-form-field cem-form-field-wide">
														<span class="cem-form-label">Logo image (GIF animé — vide = logo texte)</span>
														<div class="cem-email-logo-row">
															<input
																class="cem-input"
																type="text"
																placeholder="/pb/api/files/… ou https://…"
																value={emailStyleValue('logo_image')}
																oninput={(event) => setEmailStyle('logo_image', event.currentTarget.value)}
															/>
															<button
																type="button"
																class="cem-btn cem-btn-primary cem-btn-small"
																onclick={() =>
																	openMedia((item) => setEmailStyle('logo_image', mediaItemUrl(item)))}
															>
																Médiathèque
															</button>
														</div>
													</div>
													{#each EMAIL_STYLE_HEADER_NUMBER_FIELDS as field (field.key)}
														<ParamSlider
															label={field.label}
															value={emailStyleNumber(field.key, DEFAULT_EMAIL_SETTINGS.style[field.key])}
															min={field.min}
															max={field.max}
															step={field.step}
															unit={field.unit || ''}
															oninput={(value) => setEmailStyle(field.key, value)}
															onreset={() => resetEmailStyleKey(field.key)}
														/>
													{/each}
												</div>
												<div class="cem-setting-group">
													<h4 class="cem-group-title">Bordures</h4>
													{#each EMAIL_STYLE_BORDER_FIELDS as field (field.key)}
														<ParamSlider
															label={field.label}
															value={emailStyleNumber(field.key, DEFAULT_EMAIL_SETTINGS.style[field.key])}
															min={field.min}
															max={field.max}
															step={field.step}
															unit={field.unit || ''}
															oninput={(value) => setEmailStyle(field.key, value)}
															onreset={() => resetEmailStyleKey(field.key)}
														/>
													{/each}
												</div>
												<div class="cem-setting-group">
													<h4 class="cem-group-title">Arrondis</h4>
													{#each EMAIL_STYLE_RADIUS_FIELDS as field (field.key)}
														<ParamSlider
															label={field.label}
															value={emailStyleNumber(field.key, DEFAULT_EMAIL_SETTINGS.style[field.key])}
															min={field.min}
															max={field.max}
															step={field.step}
															unit={field.unit || ''}
															oninput={(value) => setEmailStyle(field.key, value)}
															onreset={() => resetEmailStyleKey(field.key)}
														/>
													{/each}
												</div>
												<div class="cem-email-reset-row">
													<button
														type="button"
														class="cem-btn cem-btn-danger cem-btn-small"
														onclick={resetEmailSettings}
													>
														Réinitialiser tous les e-mails
													</button>
												</div>
											{/if}
										</div>
									{/if}
								</div>
							{/each}
						</div>
					</div>
				{/if}
							</div>
						</div>
					</div>
				</section>
			</div>

			<footer class="cem-settings-footer">
				<p>Les modifications sont enregistrées et diffusées en direct.</p>
				<button type="button" class="cem-btn cem-btn-dark" onclick={() => (editor.settingsOpen = false)}>
					Fermer
				</button>
			</footer>

			{#if canUseAi}
			<section class="cem-ai-editor" aria-label="Assistant IA de l’éditeur">
				<header class="cem-ai-editor-head">
					<div>
						<p class="cem-ai-editor-eyebrow">Assistant IA</p>
						<h3 class="cem-ai-editor-title">Modifier le site par conversation</h3>
					</div>
					<div class="cem-ai-editor-head-actions">
						{#if aiChatMessages.length > 0}
							<button
								type="button"
								class="cem-ai-editor-toggle"
								disabled={aiChatLoading}
								title="Effacer la conversation affichée"
								onclick={clearAiChat}
							>
								Effacer
							</button>
						{/if}
						<button
							type="button"
							class="cem-ai-editor-toggle"
							aria-expanded={aiChatOpen}
							onclick={() => (aiChatOpen = !aiChatOpen)}
						>
							{aiChatOpen ? 'Réduire' : 'Ouvrir'}
						</button>
					</div>
				</header>
				{#if aiChatOpen}
					<div class="cem-ai-editor-messages" bind:this={aiChatListEl} aria-live="polite">
						{#each aiChatMessages as item, index (index)}
							<div class="cem-ai-editor-msg is-{item.role}">
								<span class="cem-ai-editor-msg-role">
									{item.role === 'user' ? 'Vous' : 'Assistant IA'}
								</span>
								<div class="cem-ai-editor-msg-body">{item.content}</div>
							</div>
						{/each}
						{#if aiChatLoading}
							<div class="cem-ai-editor-typing">L’assistant IA analyse votre demande…</div>
						{/if}
					</div>
					{#if aiChatError}
						<p class="cem-ai-editor-error" role="alert">{aiChatError}</p>
					{/if}
					<form class="cem-ai-editor-form" onsubmit={sendEditorAiMessage}>
						<textarea
							rows="5"
							placeholder="Ex. : Rends le titre plus court et ajoute une phrase sur les cours du samedi."
							aria-label="Votre demande à l’assistant IA"
							disabled={aiChatLoading}
							bind:value={aiChatInput}
							onkeydown={onAiChatKeydown}
						></textarea>
						<div class="cem-ai-editor-actions">
							<button
								type="submit"
								class="cem-btn cem-btn-dark cem-btn-small"
								disabled={aiChatLoading || !aiChatInput.trim()}
							>
								{aiChatLoading ? '…' : 'Envoyer'}
							</button>
						</div>
					</form>
				{/if}
			</section>
			{/if}
		</aside>
	</div>

	{#if emailSitePreviewVisible}
		<div
			class="cem-email-site-preview"
			data-mosa-chrome
			aria-label="Aperçu en direct de l’e-mail"
		>
			<div class="cem-email-site-preview-head">
				<span class="cem-email-site-preview-eyebrow">
					Aperçu en direct — {activeEmailTemplateLabel}
				</span>
				<span class="cem-email-site-preview-subject" title={emailPreview.subject}>
					{emailPreview.subject}
				</span>
			</div>
			<iframe
				class="cem-email-site-preview-frame"
				title="Aperçu de l’e-mail"
				sandbox=""
				srcdoc={emailPreview.html}
			></iframe>
		</div>
	{/if}
{/if}
