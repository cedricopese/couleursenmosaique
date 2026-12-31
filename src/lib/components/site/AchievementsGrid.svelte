<script>
	import { onMount } from 'svelte';
	import { page as pageState } from '$app/state';
	import { editor, touch } from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import {
		achievementRatioForIndex,
		formatAchievementDate,
		normalizeAchievements,
		ratioToCss
	} from '$lib/achievements.js';
	import { getGalleryById, normalizeGalleries } from '$lib/galleries.js';
	import { openImageViewer } from '$lib/navigation/image-viewer.js';
	import EditableText from './EditableText.svelte';
	import GallerySlideshow from './GallerySlideshow.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';

	let { block = null } = $props();

	const site = $derived(
		editor.active && editor.site ? editor.site : live.site || pageState.data?.site || {}
	);
	const galleries = $derived(normalizeGalleries(site.galleries || []));
	const achievements = $derived(normalizeAchievements(site.achievements || {}));
	const layout = $derived(achievements.layout);
	const editing = $derived(Boolean(editor.active && !editor.settingsOpen));

	let isMobile = $state(false);

	onMount(() => {
		const mq = window.matchMedia('(max-width: 760px)');
		const update = () => {
			isMobile = mq.matches;
		};
		update();
		mq.addEventListener('change', update);
		return () => mq.removeEventListener('change', update);
	});

	const resolvedItems = $derived.by(() => {
		const out = [];
		for (let index = 0; index < achievements.items.length; index += 1) {
			const item = achievements.items[index];
			if (item.kind === 'gallery') {
				const gallery = getGalleryById(galleries, item.gallery_id);
				const images = (gallery?.images || []).filter((image) => image?.src);
				if (!images.length && !item.src) continue;
				out.push({
					...item,
					index,
					gallery,
					cover: images[0]?.src || item.src,
					imageCount: images.length,
					ratio: achievementRatioForIndex(layout, index, item)
				});
			} else {
				if (!item.src) continue;
				out.push({
					...item,
					index,
					gallery: null,
					cover: item.poster || item.src,
					imageCount: 0,
					ratio: achievementRatioForIndex(layout, index, item)
				});
			}
		}
		return out;
	});

	const effectiveColumns = $derived.by(() => {
		const requested = Math.max(1, Math.min(6, Math.round(Number(layout.columns) || 3)));
		const mobileCap = isMobile ? Math.min(2, requested) : requested;
		return Math.max(1, Math.min(requested, mobileCap, Math.max(1, resolvedItems.length)));
	});

	function ratioHeightFactor(ratio) {
		const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(ratio || '').trim());
		if (!match) return 0.75;
		const width = Number(match[1]) || 1;
		const height = Number(match[2]) || 1;
		return height / width;
	}

	const masonryColumns = $derived.by(() => {
		if (layout.masonry !== 'masonry' || !resolvedItems.length) return [];
		const count = effectiveColumns;
		const columns = Array.from({ length: count }, () => []);
		const heights = new Array(count).fill(0);
		const gapWeight = Math.max(0, Number(layout.gap) || 0) / 400;
		const captionWeight = layout.title_position === 'below' ? 0.16 : 0;
		for (const item of resolvedItems) {
			let best = 0;
			for (let columnIndex = 1; columnIndex < count; columnIndex += 1) {
				if (heights[columnIndex] < heights[best] - 0.0001) best = columnIndex;
			}
			columns[best].push(item);
			heights[best] += ratioHeightFactor(item.ratio) + captionWeight + gapWeight;
		}
		return columns;
	});

	let viewer = $state(null);

	function sourceItems() {
		if (!editor.active || !editor.site) return [];
		if (!editor.site.achievements || typeof editor.site.achievements !== 'object') {
			editor.site.achievements = normalizeAchievements(null);
		}
		if (!Array.isArray(editor.site.achievements.items)) {
			editor.site.achievements.items = [];
		}
		return editor.site.achievements.items;
	}

	function updateItem(itemId, patch) {
		const items = sourceItems();
		const target = items.find((entry) => entry && String(entry.id) === String(itemId));
		if (!target) return;
		Object.assign(target, patch);
		touch();
	}

	function moveItem(itemId, direction) {
		const items = sourceItems();
		const index = items.findIndex((entry) => entry && String(entry.id) === String(itemId));
		const target = index + direction;
		if (index < 0 || target < 0 || target >= items.length) return;
		const [item] = items.splice(index, 1);
		items.splice(target, 0, item);
		touch();
	}

	function openViewer(item) {
		if (editing) return;
		if (item.kind === 'image' || item.kind === 'gallery') {
			const slides = [];
			let startIndex = 0;
			for (const entry of resolvedItems) {
				if (entry.kind === 'image' && (entry.src || entry.cover)) {
					if (entry.id === item.id) startIndex = slides.length;
					slides.push({
						src: entry.src || entry.cover,
						title: entry.title || '',
						alt: entry.title || ''
					});
				} else if (entry.kind === 'gallery') {
					if (entry.id === item.id) startIndex = slides.length;
					const images = (entry.gallery?.images || []).filter((image) => image?.src);
					if (images.length) {
						for (const image of images) {
							const label =
								image.alt || image.caption || entry.title || entry.gallery?.title || '';
							slides.push({ src: image.src, title: label, alt: label });
						}
					} else if (entry.src || entry.cover) {
						slides.push({
							src: entry.src || entry.cover,
							title: entry.title || '',
							alt: entry.title || ''
						});
					}
				}
			}
			if (!slides.length) return;
			void openImageViewer(slides, startIndex);
			return;
		}
		viewer = {
			kind: item.kind,
			title: item.title || '',
			date: item.date || '',
			src: item.src || item.cover || '',
			poster: item.poster || ''
		};
	}

	function closeViewer() {
		viewer = null;
	}

	function itemStyle(item) {
		const columns = effectiveColumns;
		const offset = Math.max(0, Number(layout.offset) || 0);
		let marginTop = 0;
		if (layout.masonry === 'staggered') {
			marginTop = (item.index % columns) * offset;
		} else if (layout.masonry === 'masonry') {
			marginTop = item.index % 2 === 0 ? 0 : Math.round(offset / 2);
		}
		return `--cem-ach-ratio:${ratioToCss(item.ratio)};--cem-ach-offset-top:${marginTop}px;--cem-ach-radius:${layout.radius}px;`;
	}

	function captionClass(item) {
		return [
			'cem-ach-caption',
			layout.show_overlay && layout.title_position !== 'below' ? 'is-overlay' : 'is-below',
			`is-pos-${layout.title_position}`,
			`is-date-${layout.date_layout}`
		].join(' ');
	}
</script>

{#snippet achItem(item)}
	<article
		class="cem-ach-item is-{item.kind}"
		style={itemStyle(item)}
		data-ach-id={item.id}
	>
		<div class="cem-ach-media">
			{#if item.kind === 'gallery' && item.gallery && item.imageCount > 0}
				<div class="cem-ach-gallery-embed" aria-hidden="true">
					<GallerySlideshow gallery={item.gallery} variant="tile" />
				</div>
			{:else if item.kind === 'video'}
				<video
					class="cem-ach-visual"
					src={item.src}
					poster={item.poster || undefined}
					muted
					playsinline
					preload="metadata"
				></video>
			{:else if item.cover}
				<img
					class="cem-ach-visual"
					src={item.cover}
					alt={item.title || item.gallery?.title || 'Réalisation'}
					loading={item.index < 6 ? 'eager' : 'lazy'}
					decoding="async"
				/>
			{/if}

			{#if !editing}
				<button
					type="button"
					class="cem-ach-open"
					aria-label={`Ouvrir ${item.title || 'la réalisation'}`}
					onclick={() => openViewer(item)}
				></button>
			{/if}

			{#if editing}
				<div class="cem-ach-controls" data-mosa-chrome>
					<button
						type="button"
						class="cem-ach-arrow"
						title="Monter"
						aria-label="Monter"
						disabled={item.index === 0}
						onclick={() => moveItem(item.id, -1)}>↑</button
					>
					<button
						type="button"
						class="cem-ach-arrow"
						title="Descendre"
						aria-label="Descendre"
						disabled={item.index === resolvedItems.length - 1}
						onclick={() => moveItem(item.id, 1)}>↓</button
					>
				</div>
			{/if}

			{#if layout.show_overlay && layout.title_position !== 'below'}
				<div class={captionClass(item)}>
					{#if layout.show_title}
						{#if editing}
							<EditableText
								as="span"
								class="cem-ach-title"
								value={item.title}
								oninput={(value) => updateItem(item.id, { title: value })}
								placeholder="Titre"
							/>
						{:else}
							<span class="cem-ach-title">{item.title}</span>
						{/if}
					{/if}
					{#if layout.show_date}
						{#if editing}
							<input
								class="cem-ach-date-input"
								type="date"
								value={item.date || ''}
								aria-label="Date de la réalisation"
								oninput={(event) => updateItem(item.id, { date: event.currentTarget.value })}
							/>
						{:else if item.date}
							<span class="cem-ach-date">{formatAchievementDate(item.date)}</span>
						{/if}
					{/if}
				</div>
			{/if}
		</div>

		{#if !layout.show_overlay || layout.title_position === 'below'}
			<div class={captionClass(item)}>
				{#if layout.show_title}
					{#if editing}
						<EditableText
							as="span"
							class="cem-ach-title"
							value={item.title}
							oninput={(value) => updateItem(item.id, { title: value })}
							placeholder="Titre"
						/>
					{:else}
						<span class="cem-ach-title">{item.title}</span>
					{/if}
				{/if}
				{#if layout.show_date}
					{#if editing}
						<input
							class="cem-ach-date-input"
							type="date"
							value={item.date || ''}
							aria-label="Date de la réalisation"
							oninput={(event) => updateItem(item.id, { date: event.currentTarget.value })}
						/>
					{:else if item.date}
						<span class="cem-ach-date">{formatAchievementDate(item.date)}</span>
					{/if}
				{/if}
			</div>
		{/if}
	</article>
{/snippet}

<div
	class="cem-achievements-block"
	style={`--cem-ach-cols:${effectiveColumns};--cem-ach-gap:${Math.max(0, Number(layout.gap) || 0)}px;`}
>
	{#if block?.heading || editing}
		<EditableText
			as="h2"
			class="wp-block-heading has-large-font-size cem-ach-heading"
			bind:value={block.heading}
			placeholder="Titre de la page Réalisations"
		/>
	{/if}
	{#if block?.text || editing}
		<EditableText
			as="p"
			class="wp-block-paragraph cem-ach-intro"
			bind:value={block.text}
			placeholder="Texte d’introduction"
			multiline
		/>
	{/if}

	{#if resolvedItems.length === 0}
		<p class="cem-ach-empty">
			{#if editing}
				Ajoutez des images ou des galeries à la grille depuis Administration → Images, avec le
				switch « Réalisations ».
			{:else}
				Aucune réalisation à afficher pour le moment.
			{/if}
		</p>
	{:else if layout.masonry === 'masonry'}
		<div class="cem-ach-grid is-masonry">
			{#each masonryColumns as column, columnIndex (columnIndex)}
				<div class="cem-ach-masonry-col">
					{#each column as item (item.id)}
						{@render achItem(item)}
					{/each}
				</div>
			{/each}
		</div>
	{:else}
		<div class="cem-ach-grid is-{layout.masonry}">
			{#each resolvedItems as item (item.id)}
				{@render achItem(item)}
			{/each}
		</div>
	{/if}
</div>

{#if viewer}
	<div
		class="cem-ach-viewer"
		role="dialog"
		aria-modal="true"
		tabindex="-1"
		aria-label={viewer.title || 'Réalisation'}
		onclick={(event) => {
			if (event.target === event.currentTarget) closeViewer();
		}}
		onkeydown={(event) => {
			if (event.key === 'Escape') closeViewer();
		}}
	>
		<div class="cem-ach-viewer-panel">
			<header class="cem-ach-viewer-head">
				<div class="min-w-0">
					<p class="cem-ach-viewer-title">{viewer.title || 'Réalisation'}</p>
					{#if viewer.date}
						<p class="cem-ach-viewer-date">{formatAchievementDate(viewer.date)}</p>
					{/if}
				</div>
				<button
					type="button"
					class="cem-modal-close rounded-full p-2"
					aria-label="Fermer"
					onclick={closeViewer}
				>
					<Icon name="x" size={18} />
				</button>
			</header>
			<div class="cem-ach-viewer-body">
				{#if viewer.kind === 'video'}
					<video
						class="cem-ach-viewer-media"
						src={viewer.src}
						poster={viewer.poster || undefined}
						controls
						autoplay
						playsinline
					></video>
				{:else if viewer.src}
					<img class="cem-ach-viewer-media" src={viewer.src} alt={viewer.title || 'Réalisation'} />
				{/if}
			</div>
		</div>
	</div>
{/if}
