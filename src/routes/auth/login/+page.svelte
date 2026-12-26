<script>
	import { goto } from '$app/navigation';
	import { withBase } from '$lib/base.js';
	import { page } from '$app/state';

	let email = $state('');
	let password = $state('');
	let code = $state('');
	let challenge = $state('');
	let step = $state('credentials');
	let error = $state('');
	let loading = $state(false);

	async function submit(event) {
		event.preventDefault();
		error = '';
		loading = true;
		try {
			const res = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					email,
					password,
					next: page.url.searchParams.get('next') || '/admin'
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Connexion impossible.');
			if (data?.mfaRequired && data.challenge) {
				challenge = data.challenge;
				step = 'mfa';
				code = '';
				password = '';
				return;
			}
			await goto(withBase(data?.next || '/admin'));
		} catch (err) {
			error = err.message || 'Connexion impossible.';
		} finally {
			loading = false;
		}
	}

	async function submitMfa(event) {
		event.preventDefault();
		error = '';
		if (!code.trim()) {
			error = 'Saisissez le code de vérification.';
			return;
		}
		loading = true;
		try {
			const res = await fetch('/api/auth/mfa', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ challenge, code: code.trim() })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Vérification impossible.');
			await goto(withBase(data?.next || '/admin'));
		} catch (err) {
			error = err.message || 'Vérification impossible.';
		} finally {
			loading = false;
		}
	}

	function restartLogin() {
		step = 'credentials';
		challenge = '';
		code = '';
		error = '';
	}
</script>

<svelte:head>
	<title>Connexion — Administration Couleurs En Mosaïque</title>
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
				Administration
			</h1>

			{#if step === 'credentials'}
				<p class="mt-2 text-sm leading-6 text-black-600">
					Connectez-vous pour gérer les rendez-vous de cours et éditer le site.
				</p>

				<form class="mt-6 space-y-4" onsubmit={submit}>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Adresse e-mail</span>
						<input
							type="email"
							required
							autocomplete="username"
							class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-black-900 outline-none focus:border-blue-500"
							placeholder="admin@couleursenmosaique.local"
							bind:value={email}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Mot de passe</span>
						<input
							type="password"
							required
							autocomplete="current-password"
							class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm text-black-900 outline-none focus:border-blue-500"
							placeholder="Mot de passe"
							bind:value={password}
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
					<p class="pt-1 text-center text-xs leading-5 text-black-500">
						Membre de l’équipe sans mot de passe ?
						<a href={withBase('/espace-client/connexion?next=/admin')} class="underline">
							Recevoir un lien de connexion
						</a>
					</p>
				</form>
			{:else}
				<p class="mt-2 text-sm leading-6 text-black-600">
					Double authentification : saisissez le code à 6 chiffres affiché par votre application
					d’authentification, ou un code de secours.
				</p>

				<form class="mt-6 space-y-4" onsubmit={submitMfa}>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Code de vérification</span>
						<input
							type="text"
							required
							autocomplete="one-time-code"
							inputmode="text"
							autocapitalize="characters"
							spellcheck="false"
							class="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-center text-base tracking-[0.25em] text-black-900 outline-none focus:border-blue-500"
							placeholder="123456"
							bind:value={code}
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
						{loading ? 'Vérification…' : 'Vérifier et se connecter'}
					</button>
					<button
						type="button"
						class="w-full rounded-xl border border-black/10 bg-white px-4 py-2.5 text-xs font-medium text-black-600 transition hover:bg-black-50"
						onclick={restartLogin}
					>
						Revenir à la saisie du mot de passe
					</button>
				</form>
			{/if}
		</div>
	</div>
</div>
