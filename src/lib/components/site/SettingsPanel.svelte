<script>
	import { onMount, tick } from 'svelte';
	import { invalidateAll, goto } from '$app/navigation';
	import {
		editor,
		touch,
		saveDraft,
		stopEditing,
		startEditing,
		ensureThemeFonts
	} from '$lib/edit/editor.svelte.js';
	import { DEFAULT_SETTINGS } from '$lib/settings-defaults.js';
	import { toast } from '$lib/ui/toast.svelte.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import ParamSlider from './ParamSlider.svelte';
	import ChoiceSlider from './ChoiceSlider.svelte';
	import ColorField from './ColorField.svelte';
	import FontField from './FontField.svelte';

	let { site = null } = $props();

	let tab = $state('themes');
	let themeSection = $state('layout');
	let buttonState = $state('normal');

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

	// Drag / retractable popover
	let sheetEl = $state(null);
	let dragX = $state(null);
	let dragged = false;

	onMount(() => {
		loadPages();
		loadThemes();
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
		const width = sheetEl?.offsetWidth || 380;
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
		editor.site.theme = {
			...structuredClone(DEFAULT_SETTINGS.theme),
			...structuredClone(theme || {})
		};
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
		if (editor.dirty) {
			const ok = await saveDraft();
			if (!ok) return;
		}
		const publishedSite = site || structuredClone(editor.site);
		editor.settingsOpen = false;
		stopEditing();
		await invalidateAll();
		await goto(slug === 'atelier' ? '/' : `/${slug}`);
		await tick();
		await startEditing(slug, publishedSite);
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
		['footer_phone', 'Pied de page — téléphone']
	];

	const themeSections = [
		['layout', 'Largeurs'],
		['menu', 'En-tête & menu'],
		['colors', 'Couleurs'],
		['typo', 'Typographie'],
		['buttons', 'Boutons'],
		['objects', 'Objets'],
		['rolly', 'Rolly']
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
		{ key: 'site_padding_x', label: 'Marge intérieure horizontale', kind: 'number', min: 0, max: 400, step: 2, unit: 'px', help: '0 = automatique' },
		{ key: 'site_padding_x_mobile', label: 'Marge horizontale mobile', kind: 'number', min: 0, max: 300, step: 2, unit: 'px', help: '0 = automatique (22px)' },
		{ key: 'site_padding_top', label: 'Marge intérieure haute', kind: 'number', min: 0, max: 400, step: 2, unit: 'px', help: '0 = automatique' },
		{ key: 'site_padding_bottom', label: 'Marge intérieure basse', kind: 'number', min: 0, max: 400, step: 2, unit: 'px', help: '0 = automatique' },
		{ key: 'main_gap', label: 'Espace entre les blocs', kind: 'number', min: 0, max: 600, step: 5, unit: 'px', help: '0 = automatique (10vh)' },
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
		{ key: 'header_padding_x', label: 'Marge horizontale de l’en-tête', kind: 'number', min: 0, max: 400, step: 2, unit: 'px', help: '0 = automatique' },
		{ key: 'header_padding_y', label: 'Marge verticale de l’en-tête', kind: 'number', min: 0, max: 400, step: 2, unit: 'px', help: '0 = automatique' }
	];

	const menuFields = [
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
		{ key: 'menu_item_padding_x', label: 'Padding horizontal des liens', kind: 'number', min: 0, max: 100, step: 1, unit: 'px' },
		{ key: 'menu_item_padding_y', label: 'Padding vertical des liens', kind: 'number', min: 0, max: 100, step: 1, unit: 'px' },
		{ key: 'menu_item_radius', label: 'Arrondi des liens du menu', kind: 'number', min: 0, max: 100, step: 1, unit: 'px' }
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
		{ key: 'footer_bg', label: 'Fond du pied de page', kind: 'color', allowAuto: true, fallback: 'transparent' },
		{ key: 'footer_color', label: 'Texte du pied de page', kind: 'color', allowAuto: true, fallback: 'text' },
		{ key: 'form_bg', label: 'Fond des formulaires', kind: 'color', allowAuto: true, fallback: 'transparent' }
	];

	const typoFields = [
		{ key: 'font_display', label: 'Police des titres', kind: 'font', help: 'Google Fonts, Fontshare ou polices système — téléchargées et servies en local.' },
		{ key: 'font_body', label: 'Police du texte', kind: 'font' },
		{ key: 'font_accent', label: 'Police des menus & boutons', kind: 'font' },
		{ key: 'body_font_size', label: 'Taille du texte général', kind: 'number', min: 0, max: 60, step: 1, unit: 'px', help: '0 = automatique / responsive' },
		{ key: 'body_line_height', label: 'Interligne général', kind: 'number', min: 0, max: 3, step: 0.05, help: '0 = automatique (1.8)' },
		{ key: 'body_font_weight', label: 'Graisse du texte', kind: 'number', min: 100, max: 900, step: 10 },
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
		{ key: 'h1_font_size', label: 'Taille H1', kind: 'number', min: 0, max: 300, step: 1, unit: 'px', help: '0 = automatique' },
		{ key: 'h2_font_size', label: 'Taille H2', kind: 'number', min: 0, max: 200, step: 1, unit: 'px', help: '0 = automatique' },
		{ key: 'h3_font_size', label: 'Taille H3', kind: 'number', min: 0, max: 150, step: 1, unit: 'px', help: '0 = automatique' },
		{ key: 'paragraph_font_size', label: 'Taille des paragraphes', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', help: '0 = hérite du texte général' },
		{ key: 'paragraph_line_height', label: 'Interligne des paragraphes', kind: 'number', min: 0, max: 3, step: 0.05, help: '0 = hérite du texte général' },
		{ key: 'paragraph_weight', label: 'Graisse des paragraphes', kind: 'number', min: 100, max: 900, step: 10 },
		{ key: 'footer_font_size', label: 'Taille du pied de page', kind: 'number', min: 0, max: 60, step: 1, unit: 'px', help: '0 = automatique / responsive' }
	];

	const buttonNormalFields = [
		{ key: 'button_bg', label: 'Fond', kind: 'color', fallback: '#32373c' },
		{ key: 'button_color', label: 'Texte', kind: 'color', fallback: '#ffffff' },
		{ key: 'button_border_color', label: 'Bordure', kind: 'color', fallback: 'button' },
		{ key: 'button_border_width', label: 'Épaisseur de bordure', kind: 'number', min: 0, max: 12, step: 1, unit: 'px' },
		{ key: 'button_padding_x', label: 'Padding horizontal', kind: 'number', min: 0, max: 120, step: 1, unit: 'px', help: '0 = automatique (20px)' },
		{ key: 'button_padding_y', label: 'Padding vertical', kind: 'number', min: 0, max: 120, step: 1, unit: 'px', help: '0 = automatique (15px)' },
		{ key: 'button_font_size', label: 'Taille du texte', kind: 'number', min: 0, max: 80, step: 1, unit: 'px', help: '0 = automatique' }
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
		{ key: 'image_radius', label: 'Arrondi des images', kind: 'number', min: 0, max: 300, step: 1, unit: 'px', help: '0 = automatique' },
		{ key: 'input_bg', label: 'Fond des champs', kind: 'color', fallback: '#ffffff' },
		{ key: 'input_border_color', label: 'Bordure des champs', kind: 'color', fallback: '#eeeeee' },
		{ key: 'input_text_color', label: 'Texte des champs', kind: 'color', fallback: '#777777' }
	];

	const objectFields = [
		{ key: 'objects_opacity', label: 'Opacité des objets de fond', kind: 'number', min: 0, max: 1, step: 0.05 },
		{ key: 'objects_scale', label: 'Échelle des objets de fond', kind: 'number', min: 0.2, max: 2, step: 0.05 },
		{ key: 'parallax_speed_1', label: 'Objet 1 (rond) — vitesse parallaxe', kind: 'number', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_2', label: 'Objet 2 (croix) — vitesse parallaxe', kind: 'number', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_3', label: 'Objet 3 (lézard) — vitesse parallaxe', kind: 'number', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_4', label: 'Objet 4 (Vierge) — vitesse parallaxe', kind: 'number', min: 0, max: 0.8, step: 0.02 }
	];

	const rollyFields = [
		{ key: 'rolly_ease', label: 'Douceur du scroll (ease)', kind: 'number', min: 0.02, max: 0.4, step: 0.01 },
		{ key: 'rolly_mouse_multiplier', label: 'Sensibilité souris / molette', kind: 'number', min: 0.2, max: 3, step: 0.1 },
		{ key: 'rolly_touch_multiplier', label: 'Sensibilité tactile', kind: 'number', min: 0.5, max: 4, step: 0.1 },
		{ key: 'scrollbar_width', label: 'Largeur de la poignée de scroll', kind: 'number', min: 4, max: 40, step: 1, unit: 'px' },
		{ key: 'scrollbar_hover_width', label: 'Largeur au survol', kind: 'number', min: 4, max: 60, step: 1, unit: 'px' },
		{ key: 'scrollbar_color', label: 'Couleur de la poignée de scroll', kind: 'color', fallback: '#32373c' }
	];

	function setField(group, key, value) {
		if (!editor.site) return;
		editor.site[group][key] = value;
		touch();
	}

	function setTheme(key, value) {
		if (!editor.site) return;
		editor.site.theme[key] = value;
		touch();
	}

	function resolveFallback(field) {
		const t = editor.site?.theme || {};
		const code = field.fallback;
		if (code === 'text') return t.text_color || '#000000';
		if (code === 'link') return t.link_color || t.text_color || '#000000';
		if (code === 'button') return t.button_bg || '#32373c';
		return code || '#000000';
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
</script>

{#snippet renderFields(fields)}
	{#each fields.filter((f) => !f.showIf || f.showIf(editor.site.theme || {})) as field (field.key)}
		{#if field.kind === 'number'}
			<ParamSlider
				label={field.label}
				value={Number(editor.site.theme?.[field.key] ?? 0)}
				min={field.min}
				max={field.max}
				step={field.step}
				unit={field.unit || ''}
				help={field.help || ''}
				oninput={(value) => setTheme(field.key, value)}
			/>
		{:else if field.kind === 'choice'}
			<ChoiceSlider
				label={field.label}
				value={editor.site.theme?.[field.key] ?? field.options?.[0]?.[0] ?? ''}
				options={field.options || []}
				help={field.help || ''}
				oninput={(value) => setTheme(field.key, value)}
			/>
		{:else if field.kind === 'color'}
			<ColorField
				label={field.label}
				value={editor.site.theme?.[field.key] ?? ''}
				allowAuto={Boolean(field.allowAuto)}
				fallback={resolveFallback(field)}
				help={field.help || ''}
				oninput={(value) => setTheme(field.key, value)}
			/>
		{:else if field.kind === 'font'}
			<FontField role={field.key} label={field.label} help={field.help || ''} />
		{/if}
	{/each}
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
		>
			<button
				type="button"
				class="cem-settings-handle"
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

			<nav class="cem-settings-tabs">
				{#each [['themes', 'Thèmes'], ['identity', 'Identité'], ['navigation', 'Navigation'], ['pages', 'Pages'], ['theme', 'Thème & mise en page'], ['reservation', 'Réservation']] as [id, label]}
					<button
						type="button"
						class="cem-settings-tab"
						class:active={tab === id}
						onclick={() => (tab = id)}
					>
						{label}
					</button>
				{/each}
			</nav>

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
										<span style={`background:${item.value?.background_color || '#fff'}`}></span>
										<span style={`background:${item.value?.text_color || '#000'}`}></span>
										<span style={`background:${item.value?.button_bg || '#32373c'}`}></span>
										<span style={`background:${item.value?.button_hover_bg || 'orange'}`}></span>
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
					</div>
				{:else if tab === 'theme'}
					<div class="cem-settings-subtabs">
						{#each themeSections as [id, label]}
							<button
								type="button"
								class="cem-settings-subtab"
								class:active={themeSection === id}
								onclick={() => (themeSection = id)}
							>
								{label}
							</button>
						{/each}
					</div>

					{#if themeSection === 'layout'}
						{@render renderFields(layoutFields)}
					{:else if themeSection === 'menu'}
						{@render renderFields(menuFields)}
					{:else if themeSection === 'colors'}
						{@render renderFields(colorFields)}
					{:else if themeSection === 'typo'}
						{@render renderFields(typoFields)}
					{:else if themeSection === 'buttons'}
						<ChoiceSlider
							label="État du bouton"
							value={buttonState}
							options={[
								['normal', 'Normal'],
								['hover', 'Survol']
							]}
							oninput={(value) => (buttonState = value)}
						/>
						{#if buttonState === 'normal'}
							{@render renderFields(buttonNormalFields)}
							<ParamSlider
								label="Arrondi des boutons et champs"
								value={Number.parseFloat(editor.site.theme?.radius) || 0}
								min={0}
								max={80}
								step={1}
								unit="px"
								oninput={(value) => setTheme('radius', `${value}px`)}
							/>
						{:else}
							{@render renderFields(buttonHoverFields)}
						{/if}
						{@render renderFields(buttonTransitionFields)}
						{@render renderFields(formFields)}
					{:else if themeSection === 'objects'}
						{@render renderFields(objectFields)}
					{:else if themeSection === 'rolly'}
						{@render renderFields(rollyFields)}
					{/if}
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
						/>
					</div>
				{/if}
			</div>

			<footer class="cem-settings-footer">
				<p>Brouillon puis publication avec la page.</p>
				<button type="button" class="cem-btn cem-btn-dark" onclick={() => (editor.settingsOpen = false)}>
					Fermer
				</button>
			</footer>
		</aside>
	</div>
{/if}
