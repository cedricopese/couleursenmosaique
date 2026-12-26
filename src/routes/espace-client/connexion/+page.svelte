<script>
	import { goto } from '$app/navigation';
	import { withBase } from '$lib/base.js';
	import { page } from '$app/state';

	let mode = $state('magic');
	let email = $state('');
	let reference = $state('');
	let error = $state('');
	let notice = $state('');
	let loading = $state(false);
	let magicSent = $state(false);

	const invalidLink = $derived(page.url.searchParams.get('erreur') === 'lien-invalide');

	function safeNext() {
		const nextParam = page.url.searchParams.get('next') || '/espace-client';
		return nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/espace-client';
	}

	async function submitMagic(event) {
		event.preventDefault();
		error = '';
		notice = '';
		loading = true;
		try {
			const res = await fetch('/api/client/magic', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, next: safeNext() })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Envoi du lien impossible.');
			magicSent = true;
			notice = data?.message || 'Un lien de connexion vous a été envoyé par e-mail.';
		} catch (err) {
			error = err.message || 'Envoi du lien impossible.';
		} finally {
			loading = false;
		}
	}

	async function submitReference(event) {
		event.preventDefault();
		error = '';
		notice = '';
		loading = true;
		try {
			const res = await fetch('/api/client/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, reference })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Connexion impossible.');
			await goto(withBase(safeNext()));
		} catch (err) {
			error = err.message || 'Connexion impossible.';
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>Connexion — Espace membre — Couleurs En Mosaïque</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<div class="cem-admin-root flex min-h-screen items-center justify-center bg-paper px-4 py-10 font-[Poppins,sans-serif]">
	<div class="w-full max-w-md">
		<a href="/" class="mb-6 inline-flex items-center gap-2 text-sm text-black-600 no-underline hover:text-black-900">
			← Retour au site
		</a>
		<div class="rounded-3xl border border-black/10 bg-white p-7 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.35)]">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-black-500">Couleurs En Mosaïque</p>
			<h1 class="!m-0 mt-2 text-2xl font-semibold tracking-tight text-black-950" style="font-size:1.65rem;line-height:1.2">
				Espace membre
			</h1>
			<p class="mt-2 text-sm leading-6 text-black-600">
				Recevez un lien de connexion sécurisé par e-mail pour accéder à vos commandes, votre
				livraison et votre historique.
			</p>
			{#if page.url.searchParams.get('compte') === 'supprime'}
				<p class="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
					Votre compte membre et vos données personnelles ont bien été supprimés.
				</p>
			{/if}
			{#if invalidLink}
				<p class="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
					Ce lien de connexion est invalide ou a expiré. Demandez un nouveau lien ci-dessous.
				</p>
			{/if}

			<div class="mt-5 inline-flex rounded-full border border-black/10 bg-black-50 p-0.5 text-xs">
				<button
					type="button"
					class="rounded-full px-3 py-1.5 font-medium {mode === 'magic' ? 'bg-white text-black-950 shadow-sm' : 'text-black-600'}"
					onclick={() => {
						mode = 'magic';
						error = '';
						notice = '';
					}}
				>
					Lien magique
				</button>
				<button
					type="button"
					class="rounded-full px-3 py-1.5 font-medium {mode === 'reference' ? 'bg-white text-black-950 shadow-sm' : 'text-black-600'}"
					onclick={() => {
						mode = 'reference';
						error = '';
						notice = '';
						magicSent = false;
					}}
				>
					Référence de rendez-vous
				</button>
			</div>

			{#if mode === 'magic'}
				{#if magicSent}
					<p class="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
						{notice}
					</p>
					<button
						type="button"
						class="mt-4 w-full rounded-xl border border-black/10 bg-white px-4 py-2.5 text-xs font-medium text-black-600 transition hover:bg-black-50"
						onclick={() => (magicSent = false)}
					>
						Renvoyer ou modifier l’adresse
					</button>
				{:else}
					<form class="mt-6 space-y-4" onsubmit={submitMagic}>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Adresse e-mail</span>
							<input
								type="email"
								required
								autocomplete="email"
								class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-black-900 outline-none focus:border-blue-500"
								placeholder="vous@exemple.fr"
								bind:value={email}
							/>
						</label>
						{#if error}
							<p class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>
						{/if}
						<button
							type="submit"
							disabled={loading}
							class="w-full rounded-xl bg-gray-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-blue-600 disabled:opacity-60"
							style="background-color: #111827; color: #fff"
						>
							{loading ? 'Envoi…' : 'Recevoir mon lien de connexion'}
						</button>
					</form>
				{/if}
				<p class="mt-4 text-xs leading-5 text-black-500">
					Un compte sera créé automatiquement si vous n’en avez pas encore. Vous pourrez
					renseigner vos informations de livraison avant de payer.
				</p>
			{:else}
				<p class="mt-3 text-xs leading-5 text-black-600">
					Connectez-vous avec l’e-mail utilisé lors de votre réservation et la référence de votre
					rendez-vous confirmé (ex. <code>RDV-20261221-ABCD</code>).
				</p>
				<form class="mt-5 space-y-4" onsubmit={submitReference}>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Adresse e-mail</span>
						<input
							type="email"
							required
							autocomplete="username"
							class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-black-900 outline-none focus:border-blue-500"
							placeholder="vous@exemple.fr"
							bind:value={email}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Référence du rendez-vous</span>
						<input
							type="text"
							required
							autocomplete="off"
							class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm uppercase text-black-900 outline-none focus:border-blue-500"
							placeholder="RDV-20261221-ABCD"
							bind:value={reference}
						/>
					</label>
					{#if error}
						<p class="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>
					{/if}
					<button
						type="submit"
						disabled={loading}
						class="w-full rounded-xl bg-gray-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-blue-600 disabled:opacity-60"
						style="background-color: #111827; color: #fff"
					>
						{loading ? 'Connexion…' : 'Se connecter'}
					</button>
				</form>
			{/if}
		</div>
	</div>
</div>
