<script>
	import { onMount } from 'svelte';
	import Icon from '$lib/components/ui/AdminIcon.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';

	let media = $state([]);
	let galleries = $state([]);
	let loading = $state(true);
	let saving = $state(false);
	let mediaSearch = $state('');
	let editing = $state(null);

	const filteredMedia = $derived.by(() => {
		const query = mediaSearch.trim().toLowerCase();
		if (!query) return media;
		return media.filter((item) =>
			[item.name, item.alt, item.caption, item.folder, item.file]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	const selectedIds = $derived(
		new Set((editing?.images || []).map((image) => image.media_id).filter(Boolean))
	);

	onMount(load);

	function mediaUrl(item) {
		if (!item) return '';
		if (item.url) return item.url;
		if (item.file) {
			const collection = item.collectionId || item.collectionName || 'media';
			return `/pb/api/files/${collection}/${item.id}/${item.file}`;
		}
		return '';
	}

	async function load() {
		loading = true;
		try {
			const [mediaRes, galleryRes] = await Promise.all([
				fetch('/api/admin/media'),
				fetch('/api/admin/galleries')
			]);
			const mediaData = await mediaRes.json().catch(() => null);
			const galleryData = await galleryRes.json().catch(() => null);
			if (!mediaRes.ok) throw new Error(mediaData?.message || 'Médiathèque indisponible.');
			if (!galleryRes.ok) throw new Error(galleryData?.message || 'Galeries indisponibles.');
			media = mediaData?.items || [];
			galleries = galleryData?.galleries || [];
		} catch (error) {
			notify.error(error.message);
		} finally {
			loading = false;
		}
	}

	function openNew() {
		editing = {
			id: `galerie-${Date.now().toString(36)}`,
			title: '',
			description: '',
			autoplay: true,
			interval: 4,
			images: []
		};
		mediaSearch = '';
	}

	function openEdit(gallery) {
		editing = {
			id: gallery.id,
			title: gallery.title || '',
			description: gallery.description || '',
			autoplay: gallery.autoplay !== false,
			interval: Number(gallery.interval) || 4,
			images: (gallery.images || []).map((image) => ({ ...image }))
		};
		mediaSearch = '';
	}

	function closeEditor() {
		if (saving) return;
		editing = null;
	}

	function isSelected(item) {
		return selectedIds.has(item.id);
	}

	function toggleImage(item) {
		if (!editing) return;
		const existingIndex = editing.images.findIndex((image) => image.media_id === item.id);
		if (existingIndex >= 0) {
			editing.images.splice(existingIndex, 1);
			return;
		}
		const src = mediaUrl(item);
		if (!src) return;
		editing.images.push({
			media_id: item.id,
			src,
			alt: item.alt || item.name || '',
			caption: item.caption || ''
		});
	}

	function removeSelected(index) {
		if (!editing) return;
		editing.images.splice(index, 1);
	}

	function moveSelected(index, direction) {
		if (!editing) return;
		const target = index + direction;
		if (target < 0 || target >= editing.images.length) return;
		const [image] = editing.images.splice(index, 1);
		editing.images.splice(target, 0, image);
	}

	async function persist(nextGalleries) {
		const res = await fetch('/api/admin/galleries', {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ galleries: nextGalleries })
		});
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message || 'Enregistrement impossible.');
		galleries = data.galleries || [];
	}

	async function saveGallery(event) {
		event.preventDefault();
		if (!editing || saving) return;
		if (!editing.title.trim()) {
			notify.error('Le titre de la galerie est obligatoire.');
			return;
		}
		if (!editing.images.length) {
			notify.error('Sélectionnez au moins une image pour la galerie.');
			return;
		}
		saving = true;
		try {
			const payload = {
				id: editing.id,
				title: editing.title.trim(),
				description: editing.description.trim(),
				autoplay: Boolean(editing.autoplay),
				interval: Number(editing.interval) || 4,
				images: editing.images.map((image) => ({
					src: image.src,
					alt: image.alt || '',
					caption: image.caption || '',
					media_id: image.media_id || ''
				}))
			};
			const exists = galleries.some((gallery) => gallery.id === editing.id);
			const next = exists
				? galleries.map((gallery) => (gallery.id === editing.id ? payload : gallery))
				: [...galleries, payload];
			await persist(next);
			editing = null;
			notify.success(exists ? 'Galerie mise à jour.' : 'Galerie créée.');
		} catch (error) {
			notify.error(error.message);
		} finally {
			saving = false;
		}
	}

	async function removeGallery(gallery) {
		if (!confirm(`Supprimer la galerie « ${gallery.title} » ? Les diaporamas qui l’utilisent n’afficheront plus d’images.`)) {
			return;
		}
		try {
			await persist(galleries.filter((item) => item.id !== gallery.id));
			notify.success('Galerie supprimée.');
		} catch (error) {
			notify.error(error.message);
		}
	}
</script>

<div>
	<div class="grid gap-3 sm:grid-cols-3">
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Galeries</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{galleries.length}</p>
			<p class="mt-1 text-xs text-black-500">créées pour les diaporamas</p>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Images disponibles</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{media.length}</p>
			<p class="mt-1 text-xs text-black-500">dans la médiathèque</p>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Images en galeries</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
				{galleries.reduce((sum, gallery) => sum + (gallery.images?.length || 0), 0)}
			</p>
			<p class="mt-1 text-xs text-black-500">sélectionnées au total</p>
		</div>
	</div>

	<div class="mt-6 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
		<div>
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Diaporamas</p>
			<p class="mt-1 text-xs leading-5 text-black-600">
				Sélectionnez des images de la médiathèque pour créer une galerie, puis ajoutez un bloc
				« Diaporama » dans l’éditeur des pages.
			</p>
		</div>
		<button
			type="button"
			class="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700"
			style="background-color:#2563eb;color:#fff"
			onclick={openNew}
		>
			<Icon name="plus" size={14} /> Nouvelle galerie
		</button>
	</div>

	{#if loading}
		<p class="mt-6 text-center text-xs text-black-500">Chargement des galeries…</p>
	{:else if galleries.length === 0}
		<div class="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
			<p class="text-sm font-medium text-black-700">Aucune galerie pour le moment.</p>
			<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
				Créez une première galerie en sélectionnant des images de la médiathèque.
			</p>
		</div>
	{:else}
		<div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each galleries as gallery (gallery.id)}
				<article class="flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white">
					<div class="relative aspect-[16/10] bg-black-50">
						{#if gallery.images?.[0]?.src}
							<img
								src={gallery.images[0].src}
								alt={gallery.images[0].alt || gallery.title}
								class="h-full w-full object-cover"
								loading="lazy"
							/>
						{:else}
							<span class="flex h-full w-full items-center justify-center text-black-400">
								<Icon name="image" size={28} />
							</span>
						{/if}
						<span class="absolute right-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[0.62rem] font-medium text-white">
							{gallery.images?.length || 0} image{(gallery.images?.length || 0) > 1 ? 's' : ''}
						</span>
					</div>
					<div class="flex flex-1 flex-col gap-2 p-4">
						<div>
							<h3 class="!m-0 text-sm font-semibold text-black-950">{gallery.title}</h3>
							{#if gallery.description}
								<p class="mt-1 line-clamp-2 text-[0.7rem] leading-4 text-black-500">{gallery.description}</p>
							{/if}
							<p class="mt-2 text-[0.65rem] text-black-500">
								{gallery.autoplay !== false
									? `Diaporama automatique toutes les ${Number(gallery.interval) || 4} s`
									: 'Diaporama manuel'}
							</p>
						</div>
						<div class="mt-auto flex flex-wrap items-center gap-1.5 pt-2">
							<button
								type="button"
								class="rounded-full bg-gray-100 px-2.5 py-1.5 text-[0.68rem] font-medium text-gray-800 hover:bg-gray-200"
								onclick={() => openEdit(gallery)}
							>
								Modifier
							</button>
							<button
								type="button"
								class="ml-auto rounded-full bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
								title="Supprimer la galerie"
								aria-label="Supprimer la galerie"
								onclick={() => removeGallery(gallery)}
							>
								<Icon name="trash" size={13} />
							</button>
						</div>
					</div>
				</article>
			{/each}
		</div>
	{/if}
</div>

{#if editing}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-5xl rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">Galeries</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						{editing.title ? `Modifier « ${editing.title} »` : 'Nouvelle galerie'}
					</h2>
				</div>
				<button type="button" class="cem-modal-close rounded-full p-2" aria-label="Fermer" onclick={closeEditor}>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="max-h-[78vh] overflow-y-auto p-5" onsubmit={saveGallery}>
				<div class="grid gap-4 sm:grid-cols-2">
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Titre de la galerie *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Ex. Réalisations des élèves"
							bind:value={editing.title}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Description (optionnelle)</span>
						<input
							type="text"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Texte affiché sous le diaporama"
							bind:value={editing.description}
						/>
					</label>
					<label class="flex items-center gap-2 rounded-xl border border-black/10 bg-black-50/40 px-3 py-2.5 text-xs font-medium text-black-800">
						<input type="checkbox" class="h-4 w-4 accent-blue-600" bind:checked={editing.autoplay} />
						<span>Lecture automatique du diaporama</span>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Intervalle entre images (secondes)</span>
						<input
							type="number"
							min="1.5"
							max="20"
							step="0.5"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:opacity-50"
							disabled={!editing.autoplay}
							bind:value={editing.interval}
						/>
					</label>
				</div>

				<div class="mt-5">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<p class="text-xs font-semibold text-black-800">
							Images sélectionnées ({editing.images.length})
						</p>
						<p class="text-[0.68rem] text-black-500">L’ordre de sélection définit l’ordre du diaporama.</p>
					</div>
					{#if editing.images.length === 0}
						<p class="mt-2 rounded-xl border border-dashed border-black/15 px-3 py-4 text-center text-xs text-black-500">
							Cliquez sur des images dans la médiathèque ci-dessous pour composer la galerie.
						</p>
					{:else}
						<div class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
							{#each editing.images as image, index (image.media_id || image.src)}
								<div class="flex items-center gap-2 rounded-xl border border-black/10 bg-black-50/40 p-2">
									<img src={image.src} alt={image.alt} class="h-12 w-16 rounded-lg object-cover" />
									<div class="min-w-0 flex-1">
										<p class="truncate text-[0.7rem] font-medium text-black-800">{image.alt || image.caption || 'Image'}</p>
										<p class="text-[0.62rem] text-black-500">Position {index + 1}</p>
									</div>
									<div class="flex flex-col gap-1">
										<button
											type="button"
											class="rounded bg-white px-1.5 text-[0.65rem] text-black-600 hover:bg-gray-100 disabled:opacity-30"
											title="Monter"
											disabled={index === 0}
											onclick={() => moveSelected(index, -1)}
										>
											↑
										</button>
										<button
											type="button"
											class="rounded bg-white px-1.5 text-[0.65rem] text-black-600 hover:bg-gray-100 disabled:opacity-30"
											title="Descendre"
											disabled={index === editing.images.length - 1}
											onclick={() => moveSelected(index, 1)}
										>
											↓
										</button>
									</div>
									<button
										type="button"
										class="rounded-lg bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
										title="Retirer l’image"
										aria-label="Retirer l’image"
										onclick={() => removeSelected(index)}
									>
										<Icon name="x" size={13} />
									</button>
								</div>
							{/each}
						</div>
					{/if}
				</div>

				<div class="mt-5 border-t border-black/10 pt-4">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<p class="text-xs font-semibold text-black-800">Médiathèque</p>
						<div class="relative min-w-[220px] flex-1 sm:max-w-xs">
							<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
								<Icon name="search" size={14} />
							</span>
							<input
								type="search"
								placeholder="Rechercher une image…"
								class="w-full rounded-full border border-black/10 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-500"
								bind:value={mediaSearch}
							/>
						</div>
					</div>
					{#if filteredMedia.length === 0}
						<p class="mt-3 rounded-xl border border-dashed border-black/15 px-3 py-5 text-center text-xs text-black-500">
							Aucune image disponible. Téléversez des images dans l’onglet Images.
						</p>
					{:else}
						<div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
							{#each filteredMedia as item (item.id)}
								{@const src = mediaUrl(item)}
								<button
									type="button"
									class="group overflow-hidden rounded-xl border text-left transition {isSelected(item)
										? 'border-blue-500 ring-2 ring-blue-200'
										: 'border-black/10 hover:border-blue-300'}"
									onclick={() => toggleImage(item)}
								>
									<div class="relative aspect-[4/3] bg-black-100">
										{#if src}
											<img src={src} alt={item.alt || item.name || ''} class="h-full w-full object-cover" loading="lazy" />
										{/if}
										<span class="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border text-[0.65rem] font-bold {isSelected(item)
											? 'border-blue-600 bg-blue-600 text-white'
											: 'border-black/20 bg-white/90 text-transparent'}">
											✓
										</span>
									</div>
									<p class="truncate px-2 py-1.5 text-[0.65rem] font-medium text-black-700">
										{item.name || item.alt || 'Image'}
									</p>
								</button>
							{/each}
						</div>
					{/if}
				</div>

				<div class="mt-5 flex justify-end gap-2 border-t border-black/10 pt-4">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						onclick={closeEditor}
					>
						Annuler
					</button>
					<button
						type="submit"
						disabled={saving}
						class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
					>
						{saving ? 'Enregistrement…' : 'Enregistrer la galerie'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
