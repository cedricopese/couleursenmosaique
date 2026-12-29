<script>
	import { onMount } from 'svelte';
	import Icon from '$lib/components/ui/AdminIcon.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';

	let { message, onclose, onsent = null } = $props();

	let loading = $state(true);
	let sending = $state(false);
	let subject = $state('');
	let body = $state('');
	let mode = $state('');
	let model = $state('');
	let warning = $state('');
	let error = $state('');

	const modeLabel = $derived.by(() => {
		if (mode === 'openai') return `Brouillon généré par l’IA${model ? ` (${model})` : ''}`;
		if (mode === 'local_fallback') return 'Brouillon généré par les règles locales (repli)';
		if (mode === 'local') return 'Brouillon généré par les règles locales (sans clé API)';
		return '';
	});

	async function loadDraft() {
		loading = true;
		error = '';
		warning = '';
		try {
			const res = await fetch(`/api/admin/messages/${message.id}/ai`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'draft' })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Génération impossible.');
			subject = result?.subject || '';
			body = result?.body || '';
			mode = result?.mode || '';
			model = result?.model || '';
			warning = result?.warning || '';
		} catch (err) {
			error = err.message || 'Génération impossible.';
		} finally {
			loading = false;
		}
	}

	async function sendReply() {
		if (sending) return;
		error = '';
		if (!subject.trim() || !body.trim()) {
			error = 'L’objet et le message sont obligatoires.';
			return;
		}
		sending = true;
		try {
			const res = await fetch(`/api/admin/messages/${message.id}/ai`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'reply', subject, body })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Envoi impossible.');
			notify.success(`Réponse envoyée à ${message.email}.`);
			onsent?.(result?.record || null);
			onclose?.();
		} catch (err) {
			error = err.message || 'Envoi impossible.';
			notify.error(error);
		} finally {
			sending = false;
		}
	}

	async function copyBody() {
		try {
			await navigator.clipboard.writeText(body);
			notify.success('Brouillon copié.');
		} catch {
			notify.error('Copie impossible.');
		}
	}

	onMount(() => {
		void loadDraft();
	});
</script>

<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
	<div class="my-auto w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
		<header class="flex items-start justify-between gap-3 border-b border-black/10 px-5 py-4">
			<div>
				<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">
					Assistant IA · Réponse à un message
				</p>
				<h2 class="!m-0 mt-0.5 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
					Répondre à {message.firstname || ''} {message.name || ''}
				</h2>
				<p class="mt-1 text-xs text-black-500">
					{message.email}
					{#if message.subject}· {message.subject}{/if}
				</p>
			</div>
			<button type="button" class="cem-modal-close rounded-full p-2" aria-label="Fermer" onclick={() => onclose?.()}>
				<Icon name="x" size={18} />
			</button>
		</header>

		<div class="max-h-[78vh] overflow-y-auto p-5">
			<div class="rounded-xl border border-black/10 bg-black-50/60 p-3 text-xs leading-5 text-black-600">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-black-400">Message reçu</p>
				<p class="mt-1 whitespace-pre-line">{message.message || '—'}</p>
			</div>

			{#if loading}
				<div class="mt-5 flex items-center gap-2 rounded-xl border border-black/10 bg-white px-4 py-6 text-sm text-black-600">
					<Icon name="sparkles" size={16} />
					<span>L’IA prépare un brouillon de réponse…</span>
				</div>
			{:else}
				{#if modeLabel}
					<div class="mt-4 flex flex-wrap items-center gap-2 text-[0.7rem]">
						<span class="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-medium text-blue-800">
							<Icon name="sparkles" size={12} /> {modeLabel}
						</span>
						<span class="text-black-500">Vous pouvez modifier le texte avant l’envoi.</span>
					</div>
				{/if}
				{#if warning}
					<p class="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[0.7rem] leading-5 text-amber-900">
						L’IA n’a pas répondu ({warning}). Un brouillon de secours a été généré avec les règles locales.
					</p>
				{/if}
				<label class="mt-4 block">
					<span class="mb-1 block text-xs font-medium text-black-700">Objet</span>
					<input
						type="text"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={subject}
					/>
				</label>
				<label class="mt-3 block">
					<span class="mb-1 block text-xs font-medium text-black-700">Message</span>
					<textarea
						rows="14"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm leading-6 outline-none focus:border-blue-500"
						bind:value={body}
					></textarea>
				</label>
				{#if error}
					<p class="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-800">
						{error}
					</p>
				{/if}
				<div class="mt-5 flex flex-wrap items-center justify-between gap-2">
					<div class="flex flex-wrap items-center gap-2">
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3.5 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200 disabled:opacity-50"
							disabled={loading || sending}
							onclick={loadDraft}
						>
							<Icon name="rotate" size={14} /> Régénérer
						</button>
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3.5 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200 disabled:opacity-50"
							disabled={!body.trim()}
							onclick={copyBody}
						>
							<Icon name="file-text" size={14} /> Copier
						</button>
					</div>
					<div class="flex items-center gap-2">
						<button
							type="button"
							class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
							onclick={() => onclose?.()}
						>
							Annuler
						</button>
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
							style="background-color:#2563eb;color:#fff"
							disabled={sending || loading}
							onclick={sendReply}
						>
							<Icon name="send" size={14} />
							{sending ? 'Envoi…' : 'Envoyer la réponse'}
						</button>
					</div>
				</div>
			{/if}
		</div>
	</div>
</div>
