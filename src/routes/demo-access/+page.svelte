<script>
	import { page } from '$app/state';

	let email = $state('');
	let password = $state('');
	let error = $state('');
	let loading = $state(false);

	const next = $derived.by(() => {
		const value = page.url.searchParams.get('next') || '/';
		return value.startsWith('/') && !value.startsWith('//') ? value : '/';
	});

	async function submit(event) {
		event.preventDefault();
		error = '';
		loading = true;
		try {
			const res = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, password, next })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Identifiants incorrects.');
			if (data?.mfaRequired) {
				throw new Error('La double authentification est requise : connectez-vous depuis /auth/login.');
			}
			const target =
				typeof data?.next === 'string' && data.next.startsWith('/') && !data.next.startsWith('//')
					? data.next
					: '/';
			window.location.assign(target);
		} catch (err) {
			error = err?.message || 'Connexion impossible.';
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>Accès privé — Démonstration</title>
	<meta name="robots" content="noindex,nofollow,noarchive" />
	<meta name="googlebot" content="noindex,nofollow,noarchive" />
</svelte:head>

<main class="cem-gate">
	<section class="cem-gate-card" aria-labelledby="cem-gate-title">
		<p class="cem-gate-kicker">Démonstration privée</p>
		<h1 id="cem-gate-title">Accès privé</h1>
		<p class="cem-gate-lead">
			Cet espace est une démonstration privée. Identifiez-vous pour accéder au site.
		</p>

		<form class="cem-gate-form" onsubmit={submit}>
			<label>
				<span>Adresse e-mail</span>
				<input
					type="email"
					name="email"
					required
					autocomplete="username"
					placeholder="Votre adresse e-mail"
					bind:value={email}
				/>
			</label>

			<label>
				<span>Mot de passe</span>
				<input
					type="password"
					name="password"
					required
					autocomplete="current-password"
					placeholder="Votre mot de passe"
					bind:value={password}
				/>
			</label>

			{#if error}
				<p class="cem-gate-error" role="alert">{error}</p>
			{/if}

			<button type="submit" disabled={loading}>
				{loading ? 'Connexion…' : 'Entrer sur le site'}
			</button>
		</form>
	</section>
</main>

<style>
	.cem-gate {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px;
		background: #f7f1ea;
		color: #17120e;
		font-family:
			ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
	}

	.cem-gate-card {
		width: 100%;
		max-width: 400px;
		background: #fff;
		border: 1px solid rgba(23, 18, 14, 0.12);
		border-radius: 24px;
		padding: 32px;
		box-shadow: 0 30px 80px -40px rgba(0, 0, 0, 0.35);
	}

	.cem-gate-kicker {
		margin: 0;
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		color: #8a7464;
	}

	.cem-gate h1 {
		margin: 8px 0 0;
		font-size: 1.7rem;
		line-height: 1.15;
	}

	.cem-gate-lead {
		margin: 10px 0 24px;
		font-size: 0.92rem;
		line-height: 1.55;
		color: #5f544c;
	}

	.cem-gate-form {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.cem-gate-form label {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.78rem;
		font-weight: 600;
		color: #3e352f;
	}

	.cem-gate-form input {
		width: 100%;
		box-sizing: border-box;
		padding: 11px 14px;
		border: 1px solid rgba(23, 18, 14, 0.16);
		border-radius: 12px;
		background: #fff;
		font: inherit;
		font-weight: 400;
		color: #17120e;
		outline: none;
	}

	.cem-gate-form input:focus {
		border-color: #d97706;
		box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.14);
	}

	.cem-gate-error {
		margin: 0;
		padding: 10px 12px;
		border: 1px solid #fecaca;
		border-radius: 12px;
		background: #fef2f2;
		font-size: 0.82rem;
		color: #b91c1c;
	}

	.cem-gate-form button {
		margin-top: 4px;
		padding: 12px 16px;
		border: 0;
		border-radius: 12px;
		background: #17120e;
		color: #fff;
		font: inherit;
		font-size: 0.88rem;
		font-weight: 600;
		cursor: pointer;
	}

	.cem-gate-form button:hover:not(:disabled) {
		background: #d97706;
	}

	.cem-gate-form button:disabled {
		opacity: 0.6;
		cursor: wait;
	}
</style>
