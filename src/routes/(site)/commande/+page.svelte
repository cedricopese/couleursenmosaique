<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page as pageState } from '$app/state';
	import { live } from '$lib/live/live.svelte.js';
	import { cart, cartTotalCents, loadCart, setCartCheckoutReference } from '$lib/shop/cart.svelte.js';
	import { DELIVERY_PROFILE_FIELDS } from '$lib/member-profile.js';
	import { formatPrice } from '$lib/utils.js';
	import { withBase } from '$lib/base.js';
	import AnimatedH1 from '$lib/components/site/AnimatedH1.svelte';
	import PageEntryAnimation from '$lib/components/site/PageEntryAnimation.svelte';

	let { data } = $props();
	const theme = $derived(live.site?.theme || pageState.data?.site?.theme || {});
	const items = $derived(cart.items || []);
	const totalCents = $derived(cartTotalCents(cart.items));
	const totalQuantity = $derived(
		items.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0)
	);
	const loggedIn = $derived(Boolean(data.clientEmail));

	let cartReady = $state(false);
	let form = $state({
		first_name: data.member?.first_name || '',
		last_name: data.member?.last_name || '',
		phone: data.member?.phone || '',
		address_line1: data.member?.address_line1 || '',
		address_line2: data.member?.address_line2 || '',
		postal_code: data.member?.postal_code || '',
		city: data.member?.city || '',
		country: data.member?.country || 'France',
		delivery_notes: data.member?.delivery_notes || ''
	});
	let magicEmail = $state(data.clientEmail || '');
	let magicSent = $state(false);
	let magicLoading = $state(false);
	let magicError = $state('');
	let paying = $state(false);
	let payError = $state('');

	onMount(() => {
		loadCart();
		cartReady = true;
	});

	async function sendMagicLink(event) {
		event?.preventDefault?.();
		if (magicLoading) return;
		magicError = '';
		magicLoading = true;
		try {
			const res = await fetch('/api/client/magic', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email: magicEmail, next: '/commande' })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Envoi du lien impossible.');
			magicSent = true;
		} catch (error) {
			magicError = error?.message || 'Envoi du lien impossible.';
		} finally {
			magicLoading = false;
		}
	}

	async function pay(event) {
		event?.preventDefault?.();
		if (paying) return;
		payError = '';
		if (!items.length) {
			payError = 'Votre panier est vide.';
			return;
		}
		paying = true;
		try {
			const res = await fetch('/api/shop/checkout', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					items: items.map((item) => ({
						product_id: item.id,
						quantity: Number(item.quantity) || 1
					})),
					delivery: { ...form }
				})
			});
			const payload = await res.json().catch(() => null);
			if (res.status === 401) {
				await goto(withBase('/espace-client/connexion?next=/commande'));
				return;
			}
			if (!res.ok) throw new Error(payload?.message || 'Impossible de préparer la commande.');
			const target = payload?.url || '';
			if (!target) throw new Error('Lien de paiement indisponible.');
			setCartCheckoutReference(payload?.reference || '');
			window.location.assign(target);
		} catch (error) {
			payError = error?.message || 'Impossible de démarrer le paiement.';
			paying = false;
		}
	}
</script>

<svelte:head>
	<title>Finaliser ma commande — Boutique — Couleurs En Mosaïque</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

{#key pageState.url.pathname + pageState.url.search + data.clientEmail}
	<PageEntryAnimation />

	<section class="wp-block-group cem-shop-page cem-commande-page">
		<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
			<div class="cem-shop-page-heading">
				<AnimatedH1 value="Finaliser ma commande" {theme} />
			</div>

			{#if !cartReady}
				<p class="commande-muted">Chargement de votre panier…</p>
			{:else if items.length === 0}
				<div class="cem-shop-empty">
					<p class="wp-block-paragraph">Votre panier est vide.</p>
					<div class="wp-block-buttons">
						<div class="wp-block-button">
							<a href="/boutique" class="wp-block-button__link">Découvrir la boutique</a>
						</div>
					</div>
				</div>
			{:else if !loggedIn}
				<div class="commande-grid">
					<section class="commande-card">
						<p class="commande-eyebrow">Connexion requise</p>
						<h2 class="commande-title">Identifiez-vous pour continuer</h2>
						<p class="commande-text">
							Pour finaliser votre commande, retrouver votre historique d’achat et suivre votre
							livraison, connectez-vous ou créez votre espace membre en quelques secondes.
						</p>
						{#if magicSent}
							<div class="commande-success">
								Un lien de connexion vient d’être envoyé à <strong>{magicEmail}</strong>. Ouvrez-le
								pour poursuivre votre commande. Pensez à vérifier vos spams.
							</div>
							<button type="button" class="commande-btn is-secondary" onclick={() => (magicSent = false)}>
								Renvoyer ou modifier l’adresse
							</button>
						{:else}
							<form class="commande-form" onsubmit={sendMagicLink}>
								<label class="commande-field">
									<span>Adresse e-mail</span>
									<input
										type="email"
										required
										autocomplete="email"
										placeholder="vous@exemple.fr"
										bind:value={magicEmail}
									/>
								</label>
								{#if magicError}
									<p class="commande-error" role="alert">{magicError}</p>
								{/if}
								<button type="submit" class="commande-btn is-primary" disabled={magicLoading}>
									{magicLoading ? 'Envoi…' : 'Recevoir mon lien de connexion'}
								</button>
							</form>
							<p class="commande-help">
								Vous avez déjà un rendez-vous à l’atelier ?
								<a href={withBase('/espace-client/connexion?next=/commande')}>
									Se connecter avec ma référence de rendez-vous
								</a>
							</p>
						{/if}
					</section>

					<aside class="commande-card commande-summary">
						<p class="commande-eyebrow">Votre panier</p>
						<h2 class="commande-title">Récapitulatif</h2>
						<ul class="commande-items">
							{#each items as item (item.id)}
								<li>
									<span>{item.quantity} × {item.title}</span>
									<strong>{formatPrice(item.price_cents * item.quantity, item.currency || 'eur')}</strong>
								</li>
							{/each}
						</ul>
						<div class="commande-total">
							<span>Total ({totalQuantity} article{totalQuantity > 1 ? 's' : ''})</span>
							<strong>{formatPrice(totalCents, 'eur')}</strong>
						</div>
					</aside>
				</div>
			{:else}
				<div class="commande-grid">
					<section class="commande-card">
						<p class="commande-eyebrow">Livraison</p>
						<h2 class="commande-title">
							{data.deliveryComplete ? 'Vérifiez vos informations de livraison' : 'Complétez vos informations de livraison'}
						</h2>
						<p class="commande-text">
							Connecté en tant que <strong>{data.clientEmail}</strong>.
							{#if data.deliveryComplete}
								Confirmez ou modifiez vos informations ci-dessous avant de passer au paiement.
							{:else}
								Ces informations sont obligatoires pour préparer et livrer votre commande.
							{/if}
						</p>
						<form class="commande-form" onsubmit={pay}>
							<div class="commande-fields">
								{#each DELIVERY_PROFILE_FIELDS as field}
									<label class="commande-field" class:is-wide={field.multiline}>
										<span>{field.label}{field.required ? ' *' : ''}</span>
										{#if field.multiline}
											<textarea
												rows="3"
												autocomplete={field.autocomplete || undefined}
												bind:value={form[field.key]}
											></textarea>
										{:else}
											<input
												type={field.type || 'text'}
												required={field.required}
												autocomplete={field.autocomplete || undefined}
												bind:value={form[field.key]}
											/>
										{/if}
									</label>
								{/each}
							</div>
							{#if payError}
								<p class="commande-error" role="alert">{payError}</p>
							{/if}
							<div class="commande-actions">
								<button type="submit" class="commande-btn is-primary" disabled={paying}>
									{paying ? 'Redirection vers Stripe…' : 'Confirmer et payer'}
								</button>
								<a class="commande-link" href={withBase('/panier')}>Retour au panier</a>
							</div>
						</form>
					</section>

					<aside class="commande-card commande-summary">
						<p class="commande-eyebrow">Votre panier</p>
						<h2 class="commande-title">Récapitulatif</h2>
						<ul class="commande-items">
							{#each items as item (item.id)}
								<li>
									<span>{item.quantity} × {item.title}</span>
									<strong>{formatPrice(item.price_cents * item.quantity, item.currency || 'eur')}</strong>
								</li>
							{/each}
						</ul>
						<div class="commande-total">
							<span>Total ({totalQuantity} article{totalQuantity > 1 ? 's' : ''})</span>
							<strong>{formatPrice(totalCents, 'eur')}</strong>
						</div>
						<p class="commande-help">
							Le paiement est sécurisé par Stripe. Votre commande sera confirmée dès réception du
							paiement et vous pourrez suivre sa préparation dans votre espace membre.
						</p>
					</aside>
				</div>
			{/if}
		</div>
	</section>
{/key}

<style>
	.cem-commande-page {
		--commande-ink: var(--cem-text, #1b1a18);
	}
	.commande-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) minmax(260px, 0.65fr);
		gap: 24px;
		align-items: start;
		margin-top: 10px;
	}
	.commande-card {
		box-sizing: border-box;
		padding: 24px;
		border: 1px solid color-mix(in srgb, var(--cem-text, #000) 14%, transparent);
		border-radius: 18px;
		background: color-mix(in srgb, var(--cem-bg, #fff) 94%, var(--cem-text, #000) 6%);
	}
	.commande-eyebrow {
		margin: 0 0 6px;
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		opacity: 0.65;
	}
	.commande-title {
		margin: 0 0 10px !important;
		font-size: 1.25rem !important;
		line-height: 1.25 !important;
	}
	.commande-text,
	.commande-help,
	.commande-muted {
		margin: 0 0 14px;
		font-size: 0.88rem;
		line-height: 1.65;
		opacity: 0.85;
	}
	.commande-muted {
		opacity: 0.65;
	}
	.commande-help {
		margin: 14px 0 0;
		font-size: 0.8rem;
	}
	.commande-help a,
	.commande-link {
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.commande-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.commande-fields {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}
	.commande-field {
		display: flex;
		flex-direction: column;
		gap: 5px;
		min-width: 0;
	}
	.commande-field.is-wide {
		grid-column: 1 / -1;
	}
	.commande-field > span {
		font-size: 0.72rem;
		font-weight: 600;
		opacity: 0.8;
	}
	.commande-field input,
	.commande-field textarea {
		box-sizing: border-box;
		width: 100%;
		padding: 10px 12px;
		border: 1px solid color-mix(in srgb, var(--cem-text, #000) 20%, transparent);
		border-radius: 10px;
		background: var(--cem-input-bg, #fff);
		color: var(--cem-input-text-color, var(--cem-text, #000));
		font: inherit;
		font-size: 0.88rem;
	}
	.commande-field input:focus,
	.commande-field textarea:focus {
		outline: none;
		border-color: var(--cem-link-color, var(--cem-text, #000));
	}
	.commande-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px;
	}
	.commande-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 12px 20px;
		border: 0;
		border-radius: 999px;
		font: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		cursor: pointer;
	}
	.commande-btn.is-primary {
		background: var(--cem-button-bg, #111827);
		color: var(--cem-button-color, #fff);
	}
	.commande-btn.is-secondary {
		border: 1px solid color-mix(in srgb, var(--cem-text, #000) 20%, transparent);
		background: transparent;
		color: var(--cem-text, #000);
	}
	.commande-btn:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	.commande-error {
		margin: 0;
		padding: 10px 12px;
		border: 1px solid #fecaca;
		border-radius: 10px;
		background: #fef2f2;
		color: #991b1b;
		font-size: 0.82rem;
	}
	.commande-success {
		margin: 0 0 14px;
		padding: 12px 14px;
		border: 1px solid #bbf7d0;
		border-radius: 12px;
		background: #f0fdf4;
		color: #166534;
		font-size: 0.85rem;
		line-height: 1.55;
	}
	.commande-summary {
		position: sticky;
		top: 24px;
	}
	.commande-items {
		list-style: none;
		margin: 0 0 14px;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.commande-items li {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		font-size: 0.83rem;
		line-height: 1.45;
	}
	.commande-items li strong {
		white-space: nowrap;
	}
	.commande-total {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding-top: 12px;
		border-top: 1px solid color-mix(in srgb, var(--cem-text, #000) 14%, transparent);
		font-size: 0.95rem;
		font-weight: 600;
	}
	@media (max-width: 767px) {
		.commande-grid {
			grid-template-columns: 1fr;
		}
		.commande-summary {
			position: static;
		}
		.commande-fields {
			grid-template-columns: 1fr;
		}
		.commande-card {
			padding: 18px;
		}
	}
</style>
