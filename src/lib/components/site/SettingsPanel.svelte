<script>
	import { onMount, tick } from 'svelte';
	import { invalidateAll, goto } from '$app/navigation';
	import {
		editor,
		touch,
		saveDraft,
		stopEditing,
		startEditing
	} from '$lib/edit/editor.svelte.js';
	import { toast } from '$lib/ui/toast.svelte.js';
	import Icon from '$lib/components/ui/Icon.svelte';

	let { site = null } = $props();

	let tab = $state('identity');
	let themeSection = $state('layout');
	let pages = $state([]);
	let pagesLoading = $state(false);
	let creating = $state(false);
	let slugTouched = $state(false);
	let newPage = $state({ title: '', slug: '', addToMenu: true });
	let navCreating = $state('');

	onMount(loadPages);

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
		['layout', 'Largeurs & espacements'],
		['menu', 'En-tête & menu'],
		['colors', 'Couleurs'],
		['typo', 'Typographie'],
		['buttons', 'Boutons & formulaires'],
		['objects', 'Objets & parallaxe'],
		['rolly', 'Scroll Rolly']
	];

	const layoutFields = [
		{
			key: 'site_width_mode',
			label: 'Mode de largeur du site',
			type: 'select',
			options: [
				['full', 'Pleine largeur (défaut)'],
				['fixed', 'Largeur fixe']
			]
		},
		{
			key: 'site_fixed_width',
			label: 'Largeur fixe du contenu (px)',
			type: 'number',
			min: 320,
			max: 2400,
			step: 10,
			help: 'Utilisée quand le mode « Largeur fixe » est sélectionné.',
			showIf: (t) => t.site_width_mode === 'fixed'
		},
		{ key: 'site_padding_x', label: 'Marge intérieure horizontale (px)', type: 'number', min: 0, max: 400, step: 1, help: '0 = automatique' },
		{ key: 'site_padding_x_mobile', label: 'Marge horizontale mobile ≤ 600px (px)', type: 'number', min: 0, max: 300, step: 1, help: '0 = automatique (22px)' },
		{ key: 'site_padding_top', label: 'Marge intérieure haute (px)', type: 'number', min: 0, max: 400, step: 1, help: '0 = automatique' },
		{ key: 'site_padding_bottom', label: 'Marge intérieure basse (px)', type: 'number', min: 0, max: 400, step: 1, help: '0 = automatique' },
		{ key: 'main_gap', label: 'Espace entre les blocs du contenu (px)', type: 'number', min: 0, max: 600, step: 5, help: '0 = automatique (10vh)' },
		{
			key: 'header_width_mode',
			label: 'Largeur de l’en-tête (colonne de gauche)',
			type: 'select',
			options: [
				['auto', 'Automatique (25 % de l’écran)'],
				['fixed', 'Largeur fixe']
			]
		},
		{
			key: 'header_fixed_width',
			label: 'Largeur fixe de l’en-tête (px)',
			type: 'number',
			min: 180,
			max: 900,
			step: 10,
			help: 'Utilisée quand la largeur de l’en-tête est fixe.',
			showIf: (t) => t.header_width_mode === 'fixed'
		},
		{ key: 'header_padding_x', label: 'Marge intérieure horizontale de l’en-tête (px)', type: 'number', min: 0, max: 400, step: 1, help: '0 = automatique' },
		{ key: 'header_padding_y', label: 'Marge intérieure verticale de l’en-tête (px)', type: 'number', min: 0, max: 400, step: 1, help: '0 = automatique' }
	];

	const menuFields = [
		{ key: 'logo_font_size', label: 'Taille du logo (px)', type: 'number', min: 0, max: 200, step: 1, help: '0 = automatique / responsive' },
		{ key: 'logo_weight', label: 'Graisse du logo (100–900)', type: 'number', min: 100, max: 900, step: 100 },
		{ key: 'menu_width', label: 'Largeur du menu (px)', type: 'number', min: 0, max: 700, step: 5, help: '0 = automatique' },
		{ key: 'menu_gap', label: 'Espace entre les liens du menu (px)', type: 'number', min: 0, max: 200, step: 1, help: '0 = automatique / responsive' },
		{ key: 'menu_font_size', label: 'Taille du texte du menu (px)', type: 'number', min: 0, max: 120, step: 1, help: '0 = automatique / responsive' },
		{ key: 'menu_font_weight', label: 'Graisse du menu (100–900)', type: 'number', min: 100, max: 900, step: 100 },
		{ key: 'menu_letter_spacing', label: 'Interlettrage du menu (px)', type: 'number', min: -10, max: 30, step: 0.5 },
		{
			key: 'menu_align',
			label: 'Alignement du menu (desktop)',
			type: 'select',
			options: [
				['left', 'Gauche'],
				['center', 'Centré'],
				['right', 'Droite']
			]
		},
		{
			key: 'menu_align_mobile',
			label: 'Alignement du menu (mobile)',
			type: 'select',
			options: [
				['left', 'Gauche'],
				['center', 'Centré'],
				['right', 'Droite']
			]
		},
		{ key: 'menu_item_padding_x', label: 'Padding horizontal des liens (px)', type: 'number', min: 0, max: 100, step: 1 },
		{ key: 'menu_item_padding_y', label: 'Padding vertical des liens (px)', type: 'number', min: 0, max: 100, step: 1 },
		{ key: 'menu_item_radius', label: 'Arrondi des liens du menu (px)', type: 'number', min: 0, max: 100, step: 1 }
	];

	const colorFields = [
		{ key: 'text_color', label: 'Texte principal' },
		{ key: 'background_color', label: 'Fond de page' },
		{ key: 'heading_color', label: 'Titres (vide = texte principal)', allowAuto: true },
		{ key: 'paragraph_color', label: 'Paragraphes (vide = texte principal)', allowAuto: true },
		{ key: 'link_color', label: 'Liens (vide = texte principal)', allowAuto: true },
		{ key: 'link_hover_color', label: 'Liens au survol', allowAuto: true },
		{ key: 'link_underline', label: 'Soulignement des liens' },
		{ key: 'header_bg', label: 'Fond de l’en-tête (vide = transparent)', allowAuto: true },
		{ key: 'header_text_color', label: 'Texte de l’en-tête', allowAuto: true },
		{ key: 'logo_hover_color', label: 'Logo au survol' },
		{ key: 'menu_color', label: 'Liens du menu (vide = liens)', allowAuto: true },
		{ key: 'menu_hover_color', label: 'Liens du menu au survol', allowAuto: true },
		{ key: 'menu_hover_bg', label: 'Fond des liens au survol', allowAuto: true },
		{ key: 'menu_item_bg', label: 'Fond des liens du menu', allowAuto: true },
		{ key: 'footer_bg', label: 'Fond du pied de page', allowAuto: true },
		{ key: 'footer_color', label: 'Texte du pied de page', allowAuto: true },
		{ key: 'form_bg', label: 'Fond des formulaires', allowAuto: true },
		{ key: 'scrollbar_color', label: 'Couleur de la barre de défilement' }
	];

	const typoFields = [
		{ key: 'body_font_size', label: 'Taille du texte général (px)', type: 'number', min: 0, max: 60, step: 1, help: '0 = automatique / responsive' },
		{ key: 'body_line_height', label: 'Interligne général', type: 'number', min: 0, max: 3, step: 0.05, help: '0 = automatique (1.8)' },
		{ key: 'body_font_weight', label: 'Graisse du texte (100–900)', type: 'number', min: 100, max: 900, step: 100 },
		{ key: 'heading_weight', label: 'Graisse des titres (0 = auto, 100–900)', type: 'number', min: 0, max: 900, step: 100 },
		{ key: 'heading_letter_spacing', label: 'Interlettrage des titres (px)', type: 'number', min: -20, max: 40, step: 0.5, help: '0 = automatique' },
		{
			key: 'heading_transform',
			label: 'Casse des titres',
			type: 'select',
			options: [
				['none', 'Normale'],
				['uppercase', 'MAJUSCULES'],
				['lowercase', 'minuscules'],
				['capitalize', 'Première Lettre']
			]
		},
		{ key: 'h1_font_size', label: 'Taille H1 (px)', type: 'number', min: 0, max: 300, step: 1, help: '0 = automatique' },
		{ key: 'h2_font_size', label: 'Taille H2 (px)', type: 'number', min: 0, max: 200, step: 1, help: '0 = automatique' },
		{ key: 'h3_font_size', label: 'Taille H3 (px)', type: 'number', min: 0, max: 150, step: 1, help: '0 = automatique' },
		{ key: 'paragraph_font_size', label: 'Taille des paragraphes (px)', type: 'number', min: 0, max: 80, step: 1, help: '0 = hérite du texte général' },
		{ key: 'paragraph_line_height', label: 'Interligne des paragraphes', type: 'number', min: 0, max: 3, step: 0.05, help: '0 = hérite du texte général' },
		{ key: 'paragraph_weight', label: 'Graisse des paragraphes (100–900)', type: 'number', min: 100, max: 900, step: 100 },
		{ key: 'footer_font_size', label: 'Taille du pied de page (px)', type: 'number', min: 0, max: 60, step: 1, help: '0 = automatique / responsive' }
	];

	const buttonFields = [
		{ key: 'button_bg', label: 'Fond des boutons', type: 'color' },
		{ key: 'button_color', label: 'Texte des boutons', type: 'color' },
		{ key: 'button_hover_bg', label: 'Fond des boutons au survol', type: 'color' },
		{ key: 'button_hover_color', label: 'Texte des boutons au survol', type: 'color' },
		{ key: 'button_font_size', label: 'Taille du texte des boutons (px)', type: 'number', min: 0, max: 80, step: 1, help: '0 = automatique' },
		{ key: 'button_padding_x', label: 'Padding horizontal des boutons (px)', type: 'number', min: 0, max: 120, step: 1, help: '0 = automatique (20px)' },
		{ key: 'button_padding_y', label: 'Padding vertical des boutons (px)', type: 'number', min: 0, max: 120, step: 1, help: '0 = automatique (15px)' },
		{ key: 'radius', label: 'Arrondi général (boutons, champs)', type: 'text', placeholder: '12px' },
		{ key: 'image_radius', label: 'Arrondi des images (px)', type: 'number', min: 0, max: 300, step: 1, help: '0 = automatique' },
		{ key: 'input_bg', label: 'Fond des champs de formulaire', type: 'color' },
		{ key: 'input_border_color', label: 'Bordure des champs', type: 'color' },
		{ key: 'input_text_color', label: 'Texte des champs', type: 'color' }
	];

	const objectFields = [
		{ key: 'objects_opacity', label: 'Opacité des objets de fond', type: 'range', min: 0, max: 1, step: 0.05 },
		{ key: 'objects_scale', label: 'Échelle des objets de fond', type: 'range', min: 0.2, max: 2, step: 0.05 },
		{ key: 'parallax_speed_1', label: 'Objet 1 (rond) — vitesse parallaxe', type: 'range', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_2', label: 'Objet 2 (croix) — vitesse parallaxe', type: 'range', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_3', label: 'Objet 3 (lézard) — vitesse parallaxe', type: 'range', min: 0, max: 0.8, step: 0.02 },
		{ key: 'parallax_speed_4', label: 'Objet 4 (Vierge) — vitesse parallaxe', type: 'range', min: 0, max: 0.8, step: 0.02 }
	];

	const rollyFields = [
		{ key: 'rolly_ease', label: 'Douceur du scroll (ease)', type: 'range', min: 0.02, max: 0.4, step: 0.01 },
		{ key: 'rolly_mouse_multiplier', label: 'Sensibilité souris / molette', type: 'range', min: 0.2, max: 3, step: 0.1 },
		{ key: 'rolly_touch_multiplier', label: 'Sensibilité tactile', type: 'range', min: 0.5, max: 4, step: 0.1 },
		{ key: 'scrollbar_width', label: 'Largeur de la barre de défilement (px)', type: 'range', min: 4, max: 30, step: 1 }
	];

	function setField(group, key, value) {
		if (!editor.site) return;
		editor.site[group][key] = value;
		touch();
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

	async function refreshPages() {
		await loadPages();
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

	function fieldDisplay(field) {
		const value = editor.site?.theme?.[field.key];
		if (field.type === 'number' || field.type === 'range') {
			return value === undefined || value === null ? 0 : Number(value);
		}
		return value ?? '';
	}

	function swatchStyle(value) {
		const v = String(value ?? '').trim();
		return `background:${v || 'transparent'};${v ? '' : 'background-image:linear-gradient(45deg,#eee 25%,transparent 25%,transparent 75%,#eee 75%),linear-gradient(45deg,#eee 25%,transparent 25%,transparent 75%,#eee 75%);background-size:8px 8px;background-position:0 0,4px 4px;'}`;
	}
</script>

{#if editor.site}
	<div class="fixed inset-0 z-[10001] flex justify-end bg-black/50 backdrop-blur-sm" data-mosa-chrome>
		<aside class="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black-500">Édition du site</p>
					<h2 class="!m-0 text-lg font-semibold text-black-900">Réglages</h2>
				</div>
				<button
					type="button"
					class="rounded-full p-2 text-black-600 hover:bg-black/5"
					onclick={() => (editor.settingsOpen = false)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>

			<nav class="flex flex-wrap gap-2 border-b border-black/10 px-5 py-3">
				{#each [['identity', 'Identité'], ['navigation', 'Navigation'], ['pages', 'Pages'], ['theme', 'Thème & mise en page'], ['reservation', 'Réservation']] as [id, label]}
					<button
						type="button"
						class="rounded-full px-3 py-1.5 text-xs font-medium transition {tab === id
							? 'bg-gray-900 text-white'
							: 'bg-gray-100 text-gray-700 hover:bg-gray-200'}"
						onclick={() => (tab = id)}
					>
						{label}
					</button>
				{/each}
			</nav>

			<div class="flex-1 overflow-y-auto p-5">
				{#if tab === 'identity'}
					<div class="grid gap-4 sm:grid-cols-2">
						{#each identityFields as [key, label]}
							<label class="block {key.startsWith('footer_') ? 'sm:col-span-2' : ''}">
								<span class="mb-1 block text-xs font-medium text-black-700">{label}</span>
								<input
									type="text"
									class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm text-black-900 focus:border-blue-500 focus:outline-none"
									value={editor.site.identity?.[key] ?? ''}
									oninput={(event) => setField('identity', key, event.currentTarget.value)}
								/>
							</label>
						{/each}
					</div>
				{:else if tab === 'navigation'}
					<div class="space-y-3">
						<p class="text-xs leading-5 text-black-500">
							Ajoutez un lien interne (ex. <code>/nouvelle-page</code>) puis cliquez sur « Créer la page » pour
							créer la page correspondante avec son titre. Vous pouvez aussi créer une page depuis l’onglet
							« Pages ».
						</p>
						{#each editor.site.navigation || [] as item, index}
							{@const slug = hrefToSlug(item.href)}
							{@const exists = slug && pageExists(slug)}
							<div class="rounded-xl border border-black/10 p-3">
								<div class="flex flex-wrap items-center gap-2">
									<input
										type="text"
										class="min-w-[130px] flex-1 rounded-lg border border-black/10 px-3 py-2 text-sm"
										placeholder="Libellé"
										value={item.label}
										oninput={(event) => {
											item.label = event.currentTarget.value;
											touch();
										}}
									/>
									<input
										type="text"
										class="min-w-[150px] flex-1 rounded-lg border border-black/10 px-3 py-2 text-sm"
										placeholder="/contact"
										value={item.href}
										oninput={(event) => {
											item.href = event.currentTarget.value;
											touch();
										}}
									/>
									<button
										type="button"
										class="rounded-full bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200 disabled:opacity-40"
										disabled={index === 0}
										onclick={() => moveNavItem(index, -1)}>↑</button
									>
									<button
										type="button"
										class="rounded-full bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200 disabled:opacity-40"
										disabled={index === editor.site.navigation.length - 1}
										onclick={() => moveNavItem(index, 1)}>↓</button
									>
									<button
										type="button"
										class="rounded-full bg-red-50 px-2 py-1 text-xs text-red-700 hover:bg-red-100"
										onclick={() => removeNavItem(index)}>Supprimer</button
									>
								</div>
								{#if slug}
									<div class="mt-2 flex flex-wrap items-center gap-2 text-[0.7rem]">
										{#if exists}
											<span class="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
												Page existante : /{slug}
											</span>
											<button
												type="button"
												class="rounded-full bg-gray-900 px-2.5 py-1 text-white hover:bg-blue-600"
												onclick={() => openPage(slug)}
											>
												Ouvrir / éditer
											</button>
										{:else}
											<span class="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">
												Aucune page pour /{slug}
											</span>
											<button
												type="button"
												class="rounded-full bg-blue-600 px-2.5 py-1 text-white hover:bg-blue-700 disabled:opacity-50"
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
						<button
							type="button"
							class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
							onclick={addNavItem}
						>
							+ Ajouter un lien
						</button>
					</div>
				{:else if tab === 'pages'}
					<div class="space-y-5">
						<div class="rounded-xl border border-black/10 bg-black-50/60 p-4">
							<h3 class="!m-0 mb-3 text-sm font-semibold text-black-800">Créer une nouvelle page</h3>
							<div class="grid gap-3 sm:grid-cols-2">
								<label class="block">
									<span class="mb-1 block text-xs font-medium text-black-700">Titre de la page *</span>
									<input
										type="text"
										class="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"
										placeholder="Ex : Nos ateliers d’entreprise"
										value={newPage.title}
										oninput={(event) => onTitleInput(event.currentTarget.value)}
									/>
								</label>
								<label class="block">
									<span class="mb-1 block text-xs font-medium text-black-700">Adresse (slug)</span>
									<div class="flex items-center gap-1">
										<span class="text-xs text-black-500">/</span>
										<input
											type="text"
											class="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"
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
							<label class="mt-3 flex items-center gap-2 text-xs text-black-700">
								<input type="checkbox" bind:checked={newPage.addToMenu} />
								Ajouter automatiquement un lien dans le menu
							</label>
							<button
								type="button"
								class="mt-3 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
								disabled={creating || !newPage.title.trim()}
								onclick={() => createPageAndOpen({ ...newPage, addToMenu: newPage.addToMenu })}
							>
								{creating ? 'Création…' : 'Créer la page et l’ouvrir'}
							</button>
						</div>

						<div>
							<h3 class="!m-0 mb-2 text-sm font-semibold text-black-800">Pages du site</h3>
							{#if pagesLoading}
								<p class="text-xs text-black-500">Chargement…</p>
							{:else}
								<div class="space-y-2">
									{#each pages as page (page.id || page.slug)}
										<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 px-3 py-2.5">
											<div>
												<p class="text-sm font-medium text-black-900">{page.title}</p>
												<p class="text-[0.7rem] text-black-500">/{page.slug}</p>
											</div>
											<button
												type="button"
												class="rounded-full bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-600"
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
					<div class="space-y-5">
						<div class="flex flex-wrap gap-1.5">
							{#each themeSections as [id, label]}
								<button
									type="button"
									class="rounded-full px-2.5 py-1.5 text-[0.7rem] font-medium transition {themeSection === id
										? 'bg-blue-600 text-white'
										: 'bg-gray-100 text-gray-700 hover:bg-gray-200'}"
									onclick={() => (themeSection = id)}
								>
									{label}
								</button>
							{/each}
						</div>

						{#if themeSection === 'layout'}
							<div class="grid gap-4 sm:grid-cols-2">
								{#each layoutFields.filter((f) => !f.showIf || f.showIf(editor.site.theme || {})) as field}
									<label class="block">
										<span class="mb-1 block text-xs font-medium text-black-700">{field.label}</span>
										{#if field.type === 'select'}
											<select
												class="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"
												value={editor.site.theme?.[field.key] ?? ''}
												onchange={(event) => setField('theme', field.key, event.currentTarget.value)}
											>
												{#each field.options as [value, label]}
													<option {value}>{label}</option>
												{/each}
											</select>
										{:else}
											<input
												type="number"
												class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
												min={field.min}
												max={field.max}
												step={field.step}
												value={fieldDisplay(field)}
												oninput={(event) =>
													setField('theme', field.key, Number(event.currentTarget.value) || 0)}
											/>
										{/if}
										{#if field.help}<span class="mt-1 block text-[0.65rem] text-black-500">{field.help}</span>{/if}
									</label>
								{/each}
							</div>
						{:else if themeSection === 'menu'}
							<div class="grid gap-4 sm:grid-cols-2">
								{#each menuFields as field}
									<label class="block">
										<span class="mb-1 block text-xs font-medium text-black-700">{field.label}</span>
										{#if field.type === 'select'}
											<select
												class="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"
												value={editor.site.theme?.[field.key] ?? ''}
												onchange={(event) => setField('theme', field.key, event.currentTarget.value)}
											>
												{#each field.options as [value, label]}
													<option {value}>{label}</option>
												{/each}
											</select>
										{:else}
											<input
												type="number"
												class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
												min={field.min}
												max={field.max}
												step={field.step}
												value={fieldDisplay(field)}
												oninput={(event) =>
													setField('theme', field.key, Number(event.currentTarget.value) || 0)}
											/>
										{/if}
										{#if field.help}<span class="mt-1 block text-[0.65rem] text-black-500">{field.help}</span>{/if}
									</label>
								{/each}
							</div>
						{:else if themeSection === 'colors'}
							<div class="grid gap-4 sm:grid-cols-2">
								{#each colorFields as field}
									<label class="block">
										<span class="mb-1 block text-xs font-medium text-black-700">{field.label}</span>
										<div class="flex items-center gap-2">
											<span
												class="h-8 w-8 shrink-0 rounded-lg border border-black/10"
												style={swatchStyle(editor.site.theme?.[field.key])}
											></span>
											<input
												type="text"
												class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
												placeholder={field.allowAuto ? 'Auto' : '#000000'}
												value={editor.site.theme?.[field.key] ?? ''}
												oninput={(event) => setField('theme', field.key, event.currentTarget.value)}
											/>
										</div>
									</label>
								{/each}
							</div>
						{:else if themeSection === 'typo'}
							<div class="grid gap-4 sm:grid-cols-2">
								{#each typoFields as field}
									<label class="block">
										<span class="mb-1 block text-xs font-medium text-black-700">{field.label}</span>
										{#if field.type === 'select'}
											<select
												class="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm"
												value={editor.site.theme?.[field.key] ?? 'none'}
												onchange={(event) => setField('theme', field.key, event.currentTarget.value)}
											>
												{#each field.options as [value, label]}
													<option {value}>{label}</option>
												{/each}
											</select>
										{:else}
											<input
												type="number"
												class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
												min={field.min}
												max={field.max}
												step={field.step}
												value={fieldDisplay(field)}
												oninput={(event) =>
													setField('theme', field.key, Number(event.currentTarget.value) || 0)}
											/>
										{/if}
										{#if field.help}<span class="mt-1 block text-[0.65rem] text-black-500">{field.help}</span>{/if}
									</label>
								{/each}
							</div>
						{:else if themeSection === 'buttons'}
							<div class="grid gap-4 sm:grid-cols-2">
								{#each buttonFields as field}
									<label class="block">
										<span class="mb-1 block text-xs font-medium text-black-700">{field.label}</span>
										{#if field.type === 'color'}
											<div class="flex items-center gap-2">
												<span
													class="h-8 w-8 shrink-0 rounded-lg border border-black/10"
													style={swatchStyle(editor.site.theme?.[field.key])}
												></span>
												<input
													type="text"
													class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
													value={editor.site.theme?.[field.key] ?? ''}
													oninput={(event) => setField('theme', field.key, event.currentTarget.value)}
												/>
											</div>
										{:else if field.type === 'text'}
											<input
												type="text"
												class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
												placeholder={field.placeholder || ''}
												value={editor.site.theme?.[field.key] ?? ''}
												oninput={(event) => setField('theme', field.key, event.currentTarget.value)}
											/>
										{:else}
											<input
												type="number"
												class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
												min={field.min}
												max={field.max}
												step={field.step}
												value={fieldDisplay(field)}
												oninput={(event) =>
													setField('theme', field.key, Number(event.currentTarget.value) || 0)}
											/>
										{/if}
										{#if field.help}<span class="mt-1 block text-[0.65rem] text-black-500">{field.help}</span>{/if}
									</label>
								{/each}
							</div>
						{:else if themeSection === 'objects'}
							<div class="grid gap-4 sm:grid-cols-2">
								{#each objectFields as field}
									<label class="block">
										<span class="mb-1 flex items-center justify-between text-xs font-medium text-black-700">
											{field.label}
											<span class="text-black-500">{Number(fieldDisplay(field)).toFixed(2)}</span>
										</span>
										<input
											type="range"
											min={field.min}
											max={field.max}
											step={field.step}
											class="w-full accent-blue-600"
											value={fieldDisplay(field)}
											oninput={(event) => setField('theme', field.key, Number(event.currentTarget.value))}
										/>
									</label>
								{/each}
							</div>
						{:else if themeSection === 'rolly'}
							<div class="grid gap-4 sm:grid-cols-2">
								{#each rollyFields as field}
									<label class="block">
										<span class="mb-1 flex items-center justify-between text-xs font-medium text-black-700">
											{field.label}
											<span class="text-black-500">{Number(fieldDisplay(field)).toFixed(2)}</span>
										</span>
										<input
											type="range"
											min={field.min}
											max={field.max}
											step={field.step}
											class="w-full accent-blue-600"
											value={fieldDisplay(field)}
											oninput={(event) => setField('theme', field.key, Number(event.currentTarget.value))}
										/>
									</label>
								{/each}
								<label class="block sm:col-span-2">
									<span class="mb-1 block text-xs font-medium text-black-700">Couleur de la barre de défilement</span>
									<div class="flex items-center gap-2">
										<span
											class="h-8 w-8 shrink-0 rounded-lg border border-black/10"
											style={swatchStyle(editor.site.theme?.scrollbar_color)}
										></span>
										<input
											type="text"
											class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
											value={editor.site.theme?.scrollbar_color ?? ''}
											oninput={(event) => setField('theme', 'scrollbar_color', event.currentTarget.value)}
										/>
									</div>
								</label>
							</div>
						{/if}
					</div>
				{:else if tab === 'reservation'}
					<div class="space-y-4">
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Texte d’introduction (page réservation)</span>
							<textarea
								rows="4"
								class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
								value={editor.site.reservation?.intro ?? ''}
								oninput={(event) => setField('reservation', 'intro', event.currentTarget.value)}
							></textarea>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Note (horaires / conditions)</span>
							<textarea
								rows="3"
								class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
								value={editor.site.reservation?.note ?? ''}
								oninput={(event) => setField('reservation', 'note', event.currentTarget.value)}
							></textarea>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Nombre maximum de participants par atelier</span>
							<input
								type="number"
								min="1"
								max="20"
								class="w-32 rounded-lg border border-black/10 px-3 py-2 text-sm"
								value={editor.site.reservation?.max_participants ?? 5}
								oninput={(event) =>
									setField('reservation', 'max_participants', Number(event.currentTarget.value) || 5)}
							/>
						</label>
					</div>
				{/if}
			</div>

			<footer class="flex items-center justify-between border-t border-black/10 px-5 py-3">
				<p class="text-xs text-black-500">Les réglages sont enregistrés dans le brouillon puis publiés avec la page.</p>
				<button
					type="button"
					class="rounded-full bg-gray-900 px-4 py-2 text-xs font-medium text-white hover:bg-gray-700"
					onclick={() => (editor.settingsOpen = false)}
				>
					Fermer
				</button>
			</footer>
		</aside>
	</div>
{/if}
