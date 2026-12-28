<script>
	import { browser } from '$app/environment';
	import { editor, chooseMedia, closeMedia, uploadMedia, loadMedia } from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import { mediaUrl } from '$lib/utils.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { toast } from '$lib/ui/toast.svelte.js';

	let uploading = $state(false);
	let alt = $state('');
	let fileInput;
	let seenMediaVersion = live.mediaVersion;
	const pickableMedia = $derived(
		(editor.media || []).filter((item) => !String(item.mime || '').startsWith('video/'))
	);

	// Médiathèque synchronisée en direct entre les onglets et l'administration.
	$effect(() => {
		if (!browser) return;
		if (live.mediaVersion !== seenMediaVersion) {
			seenMediaVersion = live.mediaVersion;
			if (editor.mediaOpen) void loadMedia();
		}
	});

	async function onFile(event) {
		const file = event.currentTarget.files?.[0];
		if (!file) return;
		uploading = true;
		try {
			const record = await uploadMedia(file, alt || file.name.replace(/\.[^.]+$/, ''));
			alt = '';
			if (fileInput) fileInput.value = '';
			toast('Image ajoutée à la médiathèque.', 'success');
		} catch (error) {
			toast(error.message, 'error');
		} finally {
			uploading = false;
		}
	}
</script>

<div class="fixed inset-0 z-[10001] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" data-mosa-chrome>
	<div class="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
		<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
			<div>
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black-500">Édition du site</p>
				<h2 class="!m-0 text-lg font-semibold text-black-900">Médiathèque</h2>
			</div>
			<button type="button" class="cem-modal-close rounded-full p-2" aria-label="Fermer" onclick={closeMedia}>
				<Icon name="x" size={18} />
			</button>
		</header>

		<div class="border-b border-black/10 bg-black-50 px-5 py-3">
			<div class="flex flex-wrap items-center gap-3">
				<label class="btn cursor-pointer rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700">
					{uploading ? 'Téléversement…' : 'Téléverser une image'}
					<input
						bind:this={fileInput}
						type="file"
						accept="image/*"
						class="hidden"
						onchange={onFile}
						disabled={uploading}
					/>
				</label>
				<input
					type="text"
					placeholder="Texte alternatif de l’image (optionnel)"
					class="!w-auto min-w-[220px] flex-1 rounded-lg border border-black/10 px-3 py-2 text-xs"
					bind:value={alt}
				/>
				<span class="text-xs text-black-500">{pickableMedia.length} image(s)</span>
			</div>
		</div>

		<div class="overflow-y-auto p-5">
			{#if editor.mediaLoading}
				<div class="flex h-40 items-center justify-center text-sm text-black-500">Chargement de la médiathèque…</div>
			{:else if pickableMedia.length === 0}
				<div class="flex h-40 items-center justify-center text-sm text-black-500">Aucune image pour le moment.</div>
			{:else}
				<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
					{#each pickableMedia as item (item.id)}
						<button
							type="button"
							class="group overflow-hidden rounded-xl border border-black/10 bg-white text-left transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-lg"
							onclick={() => chooseMedia(item)}
						>
							<div class="aspect-[4/3] overflow-hidden bg-black-100">
								<img
									src={mediaUrl(item)}
									alt={item.alt || item.name || ''}
									class="h-full w-full object-cover transition group-hover:scale-[1.03]"
									loading="lazy"
								/>
							</div>
							<div class="p-2">
								<p class="truncate text-[0.7rem] font-medium text-black-800">{item.name || item.alt || 'Image'}</p>
								<p class="truncate text-[0.62rem] text-black-500">{item.folder || 'uploads'}</p>
							</div>
						</button>
					{/each}
				</div>
			{/if}
		</div>
	</div>
</div>
