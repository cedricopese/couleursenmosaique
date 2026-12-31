<script>
	import { page as pageState } from '$app/state';
	import { editor, openMedia, touch } from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import EditableText from './EditableText.svelte';
	import ParagraphText from './ParagraphText.svelte';
	import EditableImage from './EditableImage.svelte';
	import ContactForm from './ContactForm.svelte';
	import ReservationForm from './ReservationForm.svelte';
	import FaqAccordion from './FaqAccordion.svelte';
	import GallerySlideshow from './GallerySlideshow.svelte';
	import AchievementsGrid from './AchievementsGrid.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { DEFAULT_FAQ_CTA, DEFAULT_FAQ_OUTRO } from '$lib/faq-defaults.js';
	import { getGalleryById, normalizeGalleries } from '$lib/galleries.js';

	let { doc } = $props();

	const currentTheme = $derived(
		(editor.active && editor.site?.theme) || live.site?.theme || pageState.data?.site?.theme || {}
	);
	const currentSite = $derived(
		editor.active && editor.site ? editor.site : live.site || pageState.data?.site || {}
	);
	const galleries = $derived(normalizeGalleries(currentSite.galleries || []));

	// Nombre de colonnes visibles d'une galerie (1 à 3) pour appliquer la hauteur
	// d'image correspondante ; au-delà de 3 colonnes, la hauteur générale s'applique.
	function galleryColumnGroup(block) {
		const theme = currentTheme || {};
		const layout =
			theme.gallery_layout === 'grid'
				? 'grid'
				: theme.gallery_layout === 'list'
					? 'list'
					: 'row';
		const count = Array.isArray(block.images) ? block.images.length : 0;
		const columns =
			layout === 'list' ? 1 : layout === 'grid' ? Number(theme.gallery_columns) || 2 : count;
		return columns >= 1 && columns <= 3 ? columns : 0;
	}

	function ctaIconData(cta) {
		const label = String(cta?.label || '').toLowerCase();
		const href = String(cta?.href || '').toLowerCase();
		if (href.includes('reservation') || label.includes('réserv')) return 'calendar-check';
		if (href.includes('contact') || label.includes('contact') || label.includes('écrire')) {
			return 'mail';
		}
		if (/^https?:\/\//i.test(href)) return 'arrow-up-right';
		return 'arrow-right';
	}

	function mediaUrlFromItem(item) {
		if (!item) return '';
		if (item.url) return item.url;
		if (item.file) return `/pb/api/files/${item.collectionId}/${item.id}/${item.file}`;
		return '';
	}

	function addParagraph(block) {
		if (!block.paragraphs) block.paragraphs = [];
		block.paragraphs.push('');
		touch();
	}

	function removeParagraph(block, index) {
		block.paragraphs.splice(index, 1);
		touch();
	}

	function addImage(block) {
		openMedia((item) => {
			const url = mediaUrlFromItem(item);
			if (!url) return;
			if (!block.images) block.images = [];
			block.images.push({ src: url, alt: item.alt || '' });
			touch();
		});
	}

	function removeImage(block, index) {
		block.images.splice(index, 1);
		if (block.image_layout === 'duo' && block.images.length < 2) block.image_layout = '';
		touch();
	}

	function addFaqItem(block) {
		if (!block.items) block.items = [];
		block.items.push({ question: 'Nouvelle question?', answer: 'Votre réponse.' });
		touch();
	}

	function removeFaqItem(block, index) {
		block.items.splice(index, 1);
		touch();
	}

	function faqOutro(block) {
		return block.outro ?? DEFAULT_FAQ_OUTRO;
	}

	function faqCta(block) {
		return block.cta === undefined ? DEFAULT_FAQ_CTA : block.cta;
	}

	function ensureFaqCta(block) {
		if (!block.cta || typeof block.cta !== 'object') block.cta = { ...DEFAULT_FAQ_CTA };
		return block.cta;
	}

	function addListItem(block) {
		if (!block.items) block.items = [];
		block.items.push('');
		touch();
	}

	function isHorairesBlock(block) {
		return String(block?.className || '')
			.split(/\s+/)
			.includes('horaires-tarifs');
	}

	function removeListItem(block, index) {
		block.items.splice(index, 1);
		touch();
	}

	function addSubsection(block) {
		if (!block.subsections) block.subsections = [];
		block.subsections.push({ heading: 'Nouveau titre', paragraphs: ['Votre texte…'] });
		touch();
	}

	function removeSubsection(block, index) {
		block.subsections.splice(index, 1);
		touch();
	}

	function moveBlock(index, direction) {
		const target = index + direction;
		if (target < 0 || target >= doc.blocks.length) return;
		const [item] = doc.blocks.splice(index, 1);
		doc.blocks.splice(target, 0, item);
		touch();
	}

	function removeBlock(index) {
		if (!confirm('Supprimer ce bloc ?')) return;
		doc.blocks.splice(index, 1);
		touch();
	}

	function addBlock(type) {
		const id = `${type}-${Date.now()}`;
		const blocks = {
			section: () => ({
				id,
				type: 'section',
				heading: 'Nouveau titre',
				paragraphs: ['Votre texte…'],
				images: []
			}),
			faq: () => ({
				id,
				type: 'faq',
				heading: 'Questions Fréquentes',
				items: [{ question: 'Nouvelle question?', answer: 'Votre réponse.' }],
				outro: DEFAULT_FAQ_OUTRO,
				cta: { ...DEFAULT_FAQ_CTA }
			}),
			list: () => ({
				id,
				type: 'list',
				heading: 'Nouveau titre',
				items: ['Nouvel élément'],
				cta: null
			}),
			gallery: () => ({
				id,
				type: 'gallery',
				heading: 'Galerie',
				images: []
			}),
			slideshow: () => ({
				id,
				type: 'slideshow',
				heading: 'Galerie',
				gallery_id: galleries[0]?.id || ''
			}),
			profile: () => ({
				id,
				type: 'profile',
				heading: 'Nouveau titre',
				paragraphs: ['Votre texte…'],
				images: [],
				subsections: []
			}),
			achievements: () => ({
				id,
				type: 'achievements',
				heading: 'Au fil des cours et des stages',
				text: 'Des premières mosaïques aux pièces plus ambitieuses, découvrez les créations imaginées et réalisées à l’atelier pendant les cours et les stages. Objets décoratifs, tableaux ou compositions plus personnelles : chaque œuvre reflète une envie de couleurs et un savoir-faire qui se construit pièce après pièce.'
			})
		};
		doc.blocks.push(blocks[type]());
		touch();
	}
</script>

{#each doc.blocks as block, index (block.id || index)}
	{#if block.type === 'section'}
		<div class="wp-block-group">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				<EditableText
					as="h2"
					class="wp-block-heading has-large-font-size"
					bind:value={block.heading}
					placeholder="Titre"
				/>
				{#each block.paragraphs || [] as paragraph, pIndex (pIndex)}
					<div class="cem-paragraph-row">
						<ParagraphText
							as="p"
							class="wp-block-paragraph"
							bind:value={block.paragraphs[pIndex]}
							placeholder="Paragraphe"
						/>
						{#if editor.active}
							<button
								type="button"
								class="cem-mini-btn danger"
								title="Supprimer le paragraphe"
								onclick={() => removeParagraph(block, pIndex)}>×</button
							>
						{/if}
					</div>
				{/each}

				{#if block.image_layout === 'duo'}
					<div class="wp-block-group images-x2 is-style-default is-nowrap is-layout-flex wp-block-group-is-layout-flex">
						{#each block.images || [] as image, iIndex (iIndex)}
							<figure class="wp-block-image size-large">
								<EditableImage
									bind:image={block.images[iIndex]}
									style="aspect-ratio:1;object-fit:cover"
									loading="eager"
								/>
								{#if editor.active}
									<button
										type="button"
										class="cem-mini-btn danger"
										style="margin-top:6px"
										onclick={() => removeImage(block, iIndex)}>Supprimer l’image</button
									>
								{/if}
							</figure>
						{/each}
					</div>
				{:else}
					{#each block.images || [] as image, iIndex (iIndex)}
						<figure class="wp-block-image size-full">
							<EditableImage
								bind:image={block.images[iIndex]}
								style="aspect-ratio:16/9;object-fit:cover"
								loading="eager"
							/>
							{#if editor.active}
								<button
									type="button"
									class="cem-mini-btn danger"
									style="margin-top:6px"
									onclick={() => removeImage(block, iIndex)}>Supprimer l’image</button
								>
							{/if}
						</figure>
					{/each}
				{/if}

				{#if editor.active}
					<div class="cem-edit-controls">
						<button type="button" onclick={() => addParagraph(block)}>+ Paragraphe</button>
						<button type="button" onclick={() => addImage(block)}>+ Image</button>
						{#if (block.images || []).length === 2 && block.image_layout !== 'duo'}
							<button
								type="button"
								onclick={() => {
									block.image_layout = 'duo';
									touch();
								}}>Afficher les 2 images côte à côte</button
							>
						{/if}
					</div>
				{/if}
			</div>
		</div>
	{:else if block.type === 'faq'}
		<div class="wp-block-group">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				<EditableText
					as="h2"
					class="wp-block-heading has-large-font-size"
					bind:value={block.heading}
					placeholder="Titre"
				/>
				{#if editor.active && !editor.settingsOpen}
					{#each block.items || [] as item, itemIndex (itemIndex)}
						<div class="cem-paragraph-row cem-faq-row">
							<p class="has-medium-font-size wp-block-paragraph">
								<strong>
									<EditableText
										as="span"
										bind:value={block.items[itemIndex].question}
										placeholder="Question"
									/>
								</strong><br />
								<EditableText
									as="span"
									bind:value={block.items[itemIndex].answer}
									placeholder="Réponse"
									multiline
								/>
							</p>
							{#if editor.active}
								<button
									type="button"
									class="cem-mini-btn danger"
									title="Supprimer la question"
									onclick={() => removeFaqItem(block, itemIndex)}>×</button
								>
							{/if}
						</div>
					{/each}
				{:else}
					<FaqAccordion items={block.items || []} blockId={`faq-${block.id || index}`} />
				{/if}
				{#if editor.active && !editor.settingsOpen}
					<EditableText
						as="p"
						class="wp-block-paragraph cem-faq-outro"
						value={faqOutro(block)}
						oninput={(value) => (block.outro = value)}
						placeholder="Texte après les questions"
						multiline
					/>
				{:else if faqOutro(block)}
					<p class="wp-block-paragraph cem-faq-outro">{faqOutro(block)}</p>
				{/if}
				{#if editor.active}
					<div class="cem-edit-controls">
						<button type="button" onclick={() => addFaqItem(block)}>+ Question</button>
						{#if !faqCta(block)}
							<button
								type="button"
								onclick={() => {
									block.cta = { ...DEFAULT_FAQ_CTA };
									touch();
								}}>+ Bouton</button
							>
						{:else}
							<label class="cem-inline-label">
								Lien du bouton
								<input
									class="cem-inline-input"
									value={faqCta(block).href}
									oninput={(event) => {
										ensureFaqCta(block).href = event.currentTarget.value;
										touch();
									}}
								/>
							</label>
							<button
								type="button"
								class="danger"
								onclick={() => {
									block.cta = null;
									touch();
								}}>Supprimer le bouton</button
							>
						{/if}
					</div>
				{/if}
				{#if faqCta(block)}
					<div class="wp-block-buttons is-layout-flex wp-block-buttons-is-layout-flex cem-faq-cta">
						<div class="wp-block-button has-custom-font-size has-small-font-size">
							<a
								class="wp-block-button__link wp-element-button cem-btn-with-icon"
								href={editor.active ? '#' : faqCta(block).href}
								onclick={(event) => {
									if (editor.active) event.preventDefault();
								}}
							>
								<Icon name={ctaIconData(faqCta(block))} size={18} stroke={1.7} />
								{#if editor.active && !editor.settingsOpen}
									<EditableText
										as="span"
										value={faqCta(block).label}
										oninput={(value) => {
											ensureFaqCta(block).label = value;
										}}
										placeholder="Libellé"
									/>
								{:else}
									<span>{faqCta(block).label}</span>
								{/if}
							</a>
						</div>
					</div>
				{/if}
			</div>
		</div>
	{:else if block.type === 'list'}
		<div class="wp-block-group {block.className || ''}">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				<EditableText
					as="h2"
					class="wp-block-heading has-large-font-size"
					bind:value={block.heading}
					placeholder="Titre"
				/>
				{#if isHorairesBlock(block)}
					{#each block.items || [] as item, itemIndex (itemIndex)}
						<div class="cem-paragraph-row">
							<ParagraphText
								as="p"
								class="wp-block-paragraph"
								bind:value={block.items[itemIndex]}
								placeholder="Élément"
							/>
							{#if editor.active}
								<button
									type="button"
									class="cem-mini-btn danger"
									title="Supprimer l’élément"
									onclick={() => removeListItem(block, itemIndex)}>×</button
								>
							{/if}
						</div>
					{/each}
				{:else}
					<ul class="wp-block-list">
						{#each block.items || [] as item, itemIndex (itemIndex)}
							<li>
								<span class="cem-list-line">
									<EditableText
										as="span"
										bind:value={block.items[itemIndex]}
										placeholder="Élément"
										multiline
									/>
									{#if editor.active}
										<button
											type="button"
											class="cem-mini-btn danger"
											title="Supprimer l’élément"
											onclick={() => removeListItem(block, itemIndex)}>×</button
										>
									{/if}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
				{#if editor.active}
					<div class="cem-edit-controls">
						<button type="button" onclick={() => addListItem(block)}>+ Élément</button>
						{#if !block.cta}
							<button
								type="button"
								onclick={() => {
									block.cta = { label: 'Réserver', href: '/reservation' };
									touch();
								}}>+ Bouton</button
							>
						{:else}
							<button
								type="button"
								class="danger"
								onclick={() => {
									block.cta = null;
									touch();
								}}>Supprimer le bouton</button
							>
						{/if}
					</div>
				{/if}
				{#if block.cta}
					{#if editor.active}
						<div class="cem-edit-controls">
							<label class="cem-inline-label">
								Lien du bouton
								<input
									class="cem-inline-input"
									value={block.cta.href}
									oninput={(event) => {
										block.cta.href = event.currentTarget.value;
										touch();
									}}
								/>
							</label>
						</div>
					{/if}
					<div class="wp-block-buttons is-layout-flex wp-block-buttons-is-layout-flex">
						<div class="wp-block-button has-custom-font-size has-small-font-size">
							<a
								class="wp-block-button__link wp-element-button cem-btn-with-icon"
								href={editor.active ? '#' : block.cta.href}
								onclick={(event) => {
									if (editor.active) event.preventDefault();
								}}
							>
								<Icon name={ctaIconData(block.cta)} size={18} stroke={1.7} />
								<EditableText as="span" bind:value={block.cta.label} placeholder="Libellé" />
							</a>
						</div>
					</div>
				{/if}
			</div>
		</div>
	{:else if block.type === 'gallery'}
		<div class="wp-block-group">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				<EditableText
					as="h2"
					class="wp-block-heading has-large-font-size"
					bind:value={block.heading}
					placeholder="Titre"
				/>
				<figure
					class="wp-block-gallery has-nested-images columns-default is-cropped wp-block-gallery-is-layout-flex"
					data-cem-image-group={galleryColumnGroup(block)}
				>
					{#each block.images || [] as image, iIndex (iIndex)}
						<figure class="wp-block-image size-large">
							<EditableImage
								bind:image={block.images[iIndex]}
								style="aspect-ratio:3/4;object-fit:cover"
								loading="eager"
							/>
							{#if editor.active}
								<button
									type="button"
									class="cem-mini-btn danger"
									style="margin-top:6px"
									onclick={() => removeImage(block, iIndex)}>Supprimer</button
								>
							{/if}
						</figure>
					{/each}
				</figure>
				{#if editor.active}
					<div class="cem-edit-controls">
						<button type="button" onclick={() => addImage(block)}>+ Image</button>
						{#if !block.cta}
							<button
								type="button"
								onclick={() => {
									block.cta = { label: "Voir d'autres réalisations", href: '/realisations' };
									touch();
								}}>+ Bouton</button
							>
						{:else}
							<button
								type="button"
								class="danger"
								onclick={() => {
									block.cta = null;
									touch();
								}}>Supprimer le bouton</button
							>
						{/if}
					</div>
				{/if}
				{#if block.cta}
					{#if editor.active}
						<div class="cem-edit-controls">
							<label class="cem-inline-label">
								Lien du bouton
								<input
									class="cem-inline-input"
									value={block.cta.href}
									oninput={(event) => {
										block.cta.href = event.currentTarget.value;
										touch();
									}}
								/>
							</label>
						</div>
					{/if}
					<div class="wp-block-buttons is-layout-flex wp-block-buttons-is-layout-flex">
						<div class="wp-block-button has-custom-font-size has-small-font-size">
							<a
								class="wp-block-button__link wp-element-button cem-btn-with-icon"
								href={editor.active ? '#' : block.cta.href}
								onclick={(event) => {
									if (editor.active) event.preventDefault();
								}}
							>
								<Icon name={ctaIconData(block.cta)} size={18} stroke={1.7} />
								<EditableText as="span" bind:value={block.cta.label} placeholder="Libellé" />
							</a>
						</div>
					</div>
				{/if}
			</div>
		</div>
	{:else if block.type === 'slideshow'}
		{@const gallery = getGalleryById(galleries, block.gallery_id)}
		<div class="wp-block-group cem-slideshow-block">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				{#if block.heading || editor.active}
					<EditableText
						as="h2"
						class="wp-block-heading has-large-font-size"
						bind:value={block.heading}
						placeholder="Titre du diaporama"
					/>
				{/if}
				<GallerySlideshow {gallery} editable={editor.active} />
				{#if gallery?.description}
					<p class="wp-block-paragraph cem-slideshow-description">{gallery.description}</p>
				{/if}
				{#if editor.active}
					<div class="cem-edit-controls cem-slideshow-controls">
						<label>
							Galerie
							<select
								value={block.gallery_id}
								onchange={(event) => {
									block.gallery_id = event.currentTarget.value;
									touch();
								}}
							>
								<option value="">— Choisir une galerie —</option>
								{#each galleries as item (item.id)}
									<option value={item.id}>{item.title} ({item.images.length})</option>
								{/each}
							</select>
						</label>
					</div>
				{/if}
			</div>
		</div>
	{:else if block.type === 'profile'}
		<div class="wp-block-group">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				<EditableText
					as="h2"
					class="wp-block-heading has-large-font-size"
					bind:value={block.heading}
					placeholder="Titre"
				/>
				{#each block.paragraphs || [] as paragraph, pIndex (pIndex)}
					<div class="cem-paragraph-row">
						<ParagraphText
							as="p"
							class="wp-block-paragraph"
							bind:value={block.paragraphs[pIndex]}
							placeholder="Paragraphe"
						/>
						{#if editor.active}
							<button
								type="button"
								class="cem-mini-btn danger"
								onclick={() => removeParagraph(block, pIndex)}>×</button
							>
						{/if}
					</div>
				{/each}
				{#each block.images || [] as image, iIndex (iIndex)}
					<figure class="wp-block-image size-full">
						<EditableImage
							bind:image={block.images[iIndex]}
							style="aspect-ratio:16/9;object-fit:cover"
							loading="eager"
						/>
						{#if editor.active}
							<button
								type="button"
								class="cem-mini-btn danger"
								style="margin-top:6px"
								onclick={() => removeImage(block, iIndex)}>Supprimer l’image</button
							>
						{/if}
					</figure>
				{/each}
				{#each block.subsections || [] as subsection, sIndex (sIndex)}
					<div class="cem-subsection">
						<EditableText
							as="h3"
							class="wp-block-heading has-medium-font-size"
							bind:value={block.subsections[sIndex].heading}
							placeholder="Sous-titre"
						/>
						{#each subsection.paragraphs || [] as paragraph, pIndex (pIndex)}
							<div class="cem-paragraph-row">
								<ParagraphText
									as="p"
									class="wp-block-paragraph"
									bind:value={block.subsections[sIndex].paragraphs[pIndex]}
									placeholder="Paragraphe"
								/>
								{#if editor.active}
									<button
										type="button"
										class="cem-mini-btn danger"
										onclick={() => {
											block.subsections[sIndex].paragraphs.splice(pIndex, 1);
											touch();
										}}>×</button
									>
								{/if}
							</div>
						{/each}
						{#if editor.active}
							<div class="cem-edit-controls">
								<button
									type="button"
									onclick={() => {
										block.subsections[sIndex].paragraphs.push('');
										touch();
									}}>+ Paragraphe</button
								>
								<button type="button" class="danger" onclick={() => removeSubsection(block, sIndex)}
									>Supprimer la sous-section</button
								>
							</div>
						{/if}
					</div>
				{/each}
				{#if editor.active}
					<div class="cem-edit-controls">
						<button type="button" onclick={() => addParagraph(block)}>+ Paragraphe</button>
						<button type="button" onclick={() => addImage(block)}>+ Image</button>
						<button type="button" onclick={() => addSubsection(block)}>+ Sous-section</button>
					</div>
				{/if}
			</div>
		</div>
	{:else if block.type === 'contact'}
		<div class="wp-block-group">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				<EditableText
					as="p"
					class="wp-block-paragraph"
					bind:value={block.text}
					placeholder="Texte d’introduction"
					multiline
				/>
				<div class="wp-block-contact-form-7-contact-form-selector">
					<div class="wpcf7 no-js" lang="fr-FR" dir="ltr">
						<ContactForm showBooking={block.show_booking !== false} />
					</div>
				</div>
			</div>
		</div>
	{:else if block.type === 'reservation'}
		<div class="wp-block-group">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				<EditableText
					as="h2"
					class="wp-block-heading has-large-font-size"
					bind:value={block.heading}
					placeholder="Titre"
				/>
				<EditableText
					as="p"
					class="wp-block-paragraph"
					bind:value={block.text}
					placeholder="Texte d'introduction"
					multiline
				/>
				<EditableText
					as="p"
					class="wp-block-paragraph form-help"
					bind:value={block.note}
					placeholder="Note"
					multiline
				/>
				<div class="wp-block-contact-form-7-contact-form-selector">
					<div class="wpcf7 no-js" lang="fr-FR" dir="ltr">
						<ReservationForm />
					</div>
				</div>
			</div>
		</div>
	{:else if block.type === 'achievements'}
		<div class="wp-block-group cem-achievements-page cem-shop-page">
			<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
				<AchievementsGrid {block} />
			</div>
		</div>
	{/if}

	{#if editor.active}
		<div class="cem-block-tools" style="margin-bottom:12px">
			<button type="button" onclick={() => moveBlock(index, -1)} disabled={index === 0}>↑ Monter</button>
			<button type="button" onclick={() => moveBlock(index, 1)} disabled={index === doc.blocks.length - 1}
				>↓ Descendre</button
			>
			<button type="button" class="danger" onclick={() => removeBlock(index)}>Supprimer le bloc</button>
		</div>
	{/if}
{/each}

{#if editor.active}
	<div class="cem-edit-controls" style="justify-content:center;margin:12px 0 30px">
		<button type="button" onclick={() => addBlock('section')}>+ Bloc texte & image</button>
		<button type="button" onclick={() => addBlock('profile')}>+ Bloc profil</button>
		<button type="button" onclick={() => addBlock('faq')}>+ Bloc FAQ</button>
		<button type="button" onclick={() => addBlock('list')}>+ Bloc liste</button>
		<button type="button" onclick={() => addBlock('gallery')}>+ Bloc galerie</button>
		<button type="button" onclick={() => addBlock('slideshow')}>+ Bloc diaporama</button>
		<button type="button" onclick={() => addBlock('achievements')}>+ Bloc réalisations</button>
	</div>
{/if}
