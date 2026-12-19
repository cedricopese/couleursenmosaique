<script>
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { live } from '$lib/live/live.svelte.js';

	let items = $state([]);
	let loading = $state(true);
	let uploading = $state(false);
	let uploadProgress = $state('');
	let search = $state('');
	let folderFilter = $state('all');
	let fileInput = $state(null);
	let dragOver = $state(false);
	let deletingId = $state('');
	let editing = $state(null);
	let saving = $state(false);

	const folders = $derived.by(() => {
		const set = new Set(items.map((item) => item.folder || 'uploads'));
		return Array.from(set).sort((a, b) => a.localeCompare(b));
	});

	const filtered = $derived.by(() => {
		const query = search.trim().toLowerCase();
		return items.filter((item) => {
			if (folderFilter !== 'all' && (item.folder || 'uploads') !== folderFilter) return false;
			if (!query) return true;
			return [item.name, item.alt, item.caption, item.folder, item.file]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query);
		});
	});

	const totalSize = $derived(items.reduce((sum, item) => sum + (Number(item.size) || 0), 0));

	let seenMediaVersion = live.mediaVersion;

	$effect(() => {
		if (!browser) return;
		if (live.mediaVersion !== seenMediaVersion) {
			seenMediaVersion = live.mediaVersion;
			void load();
		}
	});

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

	function absoluteUrl(item) {
		const url = mediaUrl(item);
		try {
			return new URL(url, location.origin).href;
		} catch {
			return url;
		}
	}

	function formatSize(bytes) {
		const value = Number(bytes) || 0;
		if (value <= 0) return '—';
		if (value < 1024) return `${value} o`;
		if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} Ko`;
		return `${(value / (1024 * 1024)).toFixed(2)} Mo`;
	}

	async function load() {
		loading = true;
		try {
			const res = await fetch('/api/admin/media');
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Chargement de la médiathèque impossible.');
			items = data.items || [];
		} catch (error) {
			notify.error(error.message);
		} finally {
			loading = false;
		}
	}

	async function uploadFiles(fileList) {
		const files = Array.from(fileList || []).filter((file) => file && file.type.startsWith('image/'));
		if (!files.length) {
			if (fileList?.length) notify.error('Seules les images sont acceptées.');
			return;
		}
		uploading = true;
		let uploaded = 0;
		try {
			for (let index = 0; index < files.length; index += 1) {
				const file = files[index];
				uploadProgress = `Envoi ${index + 1}/${files.length} — ${file.name}`;
				const form = new FormData();
				form.append('file', file, file.name);
				form.append('name', file.name);
				form.append('alt', file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '));
				form.append('folder', 'uploads');
				const res = await fetch('/api/admin/media', { method: 'POST', body: form });
				const data = await res.json().catch(() => null);
				if (!res.ok) throw new Error(data?.message || `Envoi de « ${file.name} » impossible.`);
				if (data?.record) {
					items = [data.record, ...items];
					uploaded += 1;
				}
			}
			if (uploaded) {
				notify.success(
					uploaded > 1 ? `${uploaded} images ajoutées à la médiathèque.` : 'Image ajoutée à la médiathèque.'
				);
			}
		} catch (error) {
			notify.error(error.message);
			await load();
		} finally {
			uploading = false;
			uploadProgress = '';
			if (fileInput) fileInput.value = '';
		}
	}

	function onFileChange(event) {
		uploadFiles(event.currentTarget.files);
	}

	function onDrop(event) {
		event.preventDefault();
		dragOver = false;
		uploadFiles(event.dataTransfer?.files);
	}

	function openEdit(item) {
		editing = {
			id: item.id,
			name: item.name || '',
			alt: item.alt || '',
			caption: item.caption || '',
			folder: item.folder || 'uploads'
		};
	}

	async function saveEdit(event) {
		event.preventDefault();
		if (!editing || saving) return;
		saving = true;
		try {
			const res = await fetch(`/api/admin/media/${editing.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					name: editing.name,
					alt: editing.alt,
					caption: editing.caption,
					folder: editing.folder
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Enregistrement impossible.');
			items = items.map((item) => (item.id === editing.id ? { ...item, ...(data.record || {}) } : item));
			editing = null;
			notify.success('Image mise à jour.');
		} catch (error) {
			notify.error(error.message);
		} finally {
			saving = false;
		}
	}

	async function removeItem(item) {
		const label = item.name || item.alt || item.file || 'cette image';
		if (!confirm(`Supprimer « ${label} » de la médiathèque ?\nLes pages qui l’utilisent afficheront une image manquante.`)) {
			return;
		}
		deletingId = item.id;
		try {
			const res = await fetch(`/api/admin/media/${item.id}`, { method: 'DELETE' });
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Suppression impossible.');
			items = items.filter((entry) => entry.id !== item.id);
			notify.success('Image supprimée.');
		} catch (error) {
			notify.error(error.message);
		} finally {
			deletingId = '';
		}
	}

	async function copyUrl(item) {
		try {
			await navigator.clipboard.writeText(absoluteUrl(item));
			notify.success('URL de l’image copiée.');
		} catch {
			notify.error('Copie impossible dans ce navigateur.');
		}
	}

	async function preview(item) {
		const src = absoluteUrl(item);
		try {
			const { default: Spotlight } = await import('spotlight.js/src/js/spotlight.js');
			Spotlight.show([{ src, title: item.alt || item.name || '' }], { theme: 'dark', title: true });
		} catch {
			window.open(src, '_blank', 'noopener');
		}
	}
</script>

<div>
	<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Images</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{items.length}</p>
			<p class="mt-1 text-xs text-black-500">dans la médiathèque</p>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Poids total</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{formatSize(totalSize)}</p>
			<p class="mt-1 text-xs text-black-500">fichiers téléversés</p>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Dossiers</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{folders.length}</p>
			<p class="mt-1 text-xs text-black-500">classement des images</p>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Résultats affichés</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{filtered.length}</p>
			<p class="mt-1 text-xs text-black-500">selon la recherche</p>
		</div>
	</div>

	<div class="mt-6 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4">
		<div class="flex flex-1 flex-wrap items-center gap-2">
			<div class="relative min-w-[200px] flex-1">
				<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
					<Icon name="search" size={15} />
				</span>
				<input
					type="search"
					placeholder="Rechercher (nom, alt, dossier…)"
					class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
					bind:value={search}
				/>
			</div>
			<select
				class="rounded-full border border-black/10 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
				bind:value={folderFilter}
			>
				<option value="all">Tous les dossiers</option>
				{#each folders as folder (folder)}
					<option value={folder}>{folder}</option>
				{/each}
			</select>
			<button
				type="button"
				class="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
				style="background-color:#2563eb;color:#fff"
				disabled={uploading}
				onclick={() => fileInput?.click()}
			>
				<Icon name="upload" size={14} /> {uploading ? 'Envoi en cours…' : 'Téléverser des images'}
			</button>
			<input
				bind:this={fileInput}
				type="file"
				accept="image/*"
				multiple
				class="hidden"
				onchange={onFileChange}
			/>
		</div>
		<div
			class="flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-4 text-center text-xs transition {dragOver
				? 'border-blue-500 bg-blue-50 text-blue-700'
				: 'border-black/15 bg-black-50/50 text-black-500'}"
			role="region"
			aria-label="Dépôt d’images"
			ondragover={(event) => {
				event.preventDefault();
				dragOver = true;
			}}
			ondragleave={() => (dragOver = false)}
			ondrop={onDrop}
		>
			{#if uploadProgress}
				<p class="font-medium text-blue-700">{uploadProgress}</p>
			{:else}
				<p>Glissez-déposez vos images ici ou utilisez le bouton « Téléverser des images ».</p>
				<p class="mt-1 text-[0.68rem] text-black-400">JPG, PNG, WebP, GIF, SVG — 20 Mo maximum par fichier.</p>
			{/if}
		</div>
	</div>

	{#if loading}
		<p class="mt-6 text-center text-xs text-black-500">Chargement de la médiathèque…</p>
	{:else if filtered.length === 0}
		<div class="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
			<p class="text-sm font-medium text-black-700">Aucune image à afficher.</p>
			<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
				{#if items.length === 0}
					Téléversez vos premières images pour les retrouver dans l’éditeur du site et les pages.
				{:else}
					Aucune image ne correspond à cette recherche ou à ce dossier.
				{/if}
			</p>
		</div>
	{:else}
		<div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
			{#each filtered as item (item.id)}
				{@const src = mediaUrl(item)}
				<article class="flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white">
					<button
						type="button"
						class="group relative block aspect-[4/3] w-full overflow-hidden bg-black-100"
						title="Agrandir l’image"
						onclick={() => preview(item)}
					>
						{#if src}
							<img
								src={src}
								alt={item.alt || item.name || ''}
								class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
								loading="lazy"
								decoding="async"
							/>
						{:else}
							<span class="flex h-full w-full items-center justify-center text-black-400">
								<Icon name="image" size={28} />
							</span>
						{/if}
						<span
							class="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[0.62rem] font-medium text-white opacity-0 transition group-hover:opacity-100"
						>
							Agrandir
						</span>
					</button>
					<div class="flex flex-1 flex-col gap-2 p-3">
						<div>
							<p class="truncate text-xs font-semibold text-black-900" title={item.name || item.file || ''}>
								{item.name || item.file || 'Image'}
							</p>
							<p class="mt-0.5 line-clamp-2 text-[0.7rem] leading-4 text-black-500">
								{item.alt || 'Aucun texte alternatif'}
							</p>
						</div>
						<div class="flex flex-wrap items-center gap-1.5 text-[0.62rem] text-black-500">
							<span class="rounded-full bg-black-100 px-2 py-0.5">{item.folder || 'uploads'}</span>
							<span class="rounded-full bg-black-100 px-2 py-0.5">{formatSize(item.size)}</span>
							{#if item.width && item.height}
								<span class="rounded-full bg-black-100 px-2 py-0.5">{item.width}×{item.height}</span>
							{/if}
						</div>
						<div class="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
							<button
								type="button"
								class="rounded-full bg-gray-100 px-2.5 py-1.5 text-[0.68rem] font-medium text-gray-800 hover:bg-gray-200"
								onclick={() => openEdit(item)}
							>
								Modifier
							</button>
							<button
								type="button"
								class="rounded-full bg-gray-100 px-2.5 py-1.5 text-[0.68rem] font-medium text-gray-800 hover:bg-gray-200"
								onclick={() => copyUrl(item)}
							>
								Copier l’URL
							</button>
							<button
								type="button"
								title="Agrandir"
								class="rounded-full bg-gray-100 p-1.5 text-gray-700 hover:bg-gray-200"
								onclick={() => preview(item)}
							>
								<Icon name="eye" size={13} />
							</button>
							<button
								type="button"
								title="Supprimer"
								class="ml-auto rounded-full bg-red-50 p-1.5 text-red-700 hover:bg-red-100 disabled:opacity-40"
								disabled={deletingId === item.id}
								onclick={() => removeItem(item)}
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
		<div class="my-auto w-full max-w-lg rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">Médiathèque</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						Modifier l’image
					</h2>
				</div>
				<button
					type="button"
					class="rounded-full p-2 text-black-500 hover:bg-black/5"
					onclick={() => (editing = null)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="grid gap-4 p-5" onsubmit={saveEdit}>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Nom du fichier</span>
					<input
						type="text"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={editing.name}
					/>
				</label>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Texte alternatif (alt)</span>
					<input
						type="text"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={editing.alt}
					/>
				</label>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Légende</span>
					<input
						type="text"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={editing.caption}
					/>
				</label>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Dossier</span>
					<input
						type="text"
						list="cem-media-folders"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={editing.folder}
					/>
					<datalist id="cem-media-folders">
						{#each folders as folder (folder)}
							<option value={folder}></option>
						{/each}
					</datalist>
				</label>
				<div class="mt-1 flex justify-end gap-2">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						onclick={() => (editing = null)}
					>
						Annuler
					</button>
					<button
						type="submit"
						disabled={saving}
						class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
					>
						{saving ? 'Enregistrement…' : 'Enregistrer'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
