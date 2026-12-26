<script>
	import { goto } from '$app/navigation';
	import { withBase } from '$lib/base.js';
	import { page } from '$app/state';

	let email = $state('');
	let reference = $state('');
	let error = $state('');
	let loading = $state(false);

	async function submit(event) {
		event.preventDefault();
		error = '';
		loading = true;
		try {
			const res = await fetch('/api/client/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, reference })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Connexion impossible.');
			const nextParam = page.url.searchParams.get('next') || '/espace-client';
			const next =
				nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/espace-client';
			await goto(withBase(next));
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
				Connectez-vous avec l’e-mail utilisé lors de votre réservation et la référence de votre
				rendez-vous confirmé (ex. <code>RDV-20261221-ABCD</code>).
			</p>
			{#if page.url.searchParams.get('compte') === 'supprime'}
				<p class="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
					Votre compte membre et vos données personnelles ont bien été supprimés.
				</p>
			{/if}

			<form class="mt-6 space-y-4" onsubmit={submit}>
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
		</div>
	</div>
</div>
