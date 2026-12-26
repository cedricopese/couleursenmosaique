<script>
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page as pageState } from '$app/state';
	import { live } from '$lib/live/live.svelte.js';
	import { cart, loadCart, setCartCheckoutReference } from '$lib/shop/cart.svelte.js';
	import { DELIVERY_PROFILE_FIELDS } from '$lib/member-profile.js';
	import { withBase } from '$lib/base.js';
	import AnimatedH1 from '$lib/components/site/AnimatedH1.svelte';
	import PageEntryAnimation from '$lib/components/site/PageEntryAnimation.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';

	let { data } = $props();
	const theme = $derived(live.site?.theme || pageState.data?.site?.theme || {});
	const items = $derived(cart.items || []);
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
				<p class="cem-commande-muted">Chargement de votre panier…</p>
			{:else if items.length === 0}
				<div class="cem-shop-empty">
					<p class="wp-block-paragraph">Votre panier est vide.</p>
					<div class="wp-block-buttons">
						<div class="wp-block-button">
							<a href="/boutique" class="wp-block-button__link cem-btn-with-icon">
								<Icon name="arrow-right" size={18} stroke={1.7} />
								<span>Découvrir la boutique</span>
							</a>
						</div>
					</div>
				</div>
			{:else if !loggedIn}
				<div class="cem-commande-content">
					<p class="wp-block-paragraph cem-commande-lead">
						Pour finaliser votre commande, retrouver votre historique d’achat et suivre votre
						livraison, connectez-vous ou créez votre espace membre en quelques secondes.
					</p>
					<div class="wpcf7 no-js" lang="fr-FR" dir="ltr">
						{#if magicSent}
							<div class="wpcf7-form init cem-commande-form">
								<p class="wpcf7-response-output wpcf7-display-sent" role="status">
									Un lien de connexion vient d’être envoyé à <strong>{magicEmail}</strong>. Ouvrez-le
									pour poursuivre votre commande. Pensez à vérifier vos spams.
								</p>
								<p class="cem-commande-inline-action">
									<button
										type="button"
										class="cem-commande-text-link"
										onclick={() => (magicSent = false)}
									>
										Renvoyer ou modifier l’adresse
									</button>
								</p>
							</div>
						{:else}
							<form
								class="wpcf7-form init cem-commande-form"
								method="post"
								novalidate
								onsubmit={sendMagicLink}
							>
								<div class="contact-form-group cem-commande-fields cem-commande-login-fields">
									<p class="cem-commande-field cem-commande-field-email cem-commande-field-full">
										<label>
											<span class="wpcf7-form-control-wrap" data-name="email">
												<input
													type="email"
													name="email"
													required
													autocomplete="email"
													placeholder="Adresse e-mail"
													bind:value={magicEmail}
												/>
											</span>
										</label>
									</p>
									<p class="cem-commande-submit-row">
										<button
											type="submit"
											class="wpcf7-form-control wpcf7-submit has-spinner cem-btn-with-icon"
											disabled={magicLoading}
										>
											<Icon name="mail" size={18} stroke={1.7} />
											<span>{magicLoading ? 'Envoi…' : 'Recevoir mon lien de connexion'}</span>
										</button>
									</p>
								</div>
								{#if magicError}
									<div class="wpcf7-response-output wpcf7-display-error" role="alert">
										{magicError}
									</div>
								{/if}
							</form>
						{/if}
					</div>
					<p class="cem-commande-help">
						Vous avez déjà un rendez-vous à l’atelier ?
						<a href={withBase('/espace-client/connexion?next=/commande')}>
							Se connecter avec ma référence de rendez-vous
						</a>
					</p>
				</div>
			{:else}
				<div class="cem-commande-content">
					<p class="wp-block-paragraph cem-commande-lead">
						Connecté en tant que <strong>{data.clientEmail}</strong>.
						{#if data.deliveryComplete}
							Confirmez ou modifiez vos informations de livraison ci-dessous avant de passer au
							paiement.
						{:else}
							Ces informations sont obligatoires pour préparer et livrer votre commande.
						{/if}
					</p>
					<div class="wpcf7 no-js" lang="fr-FR" dir="ltr">
						<form
							class="wpcf7-form init cem-commande-form"
							method="post"
							novalidate
							onsubmit={pay}
						>
							<div class="contact-form-group cem-commande-fields">
								{#each DELIVERY_PROFILE_FIELDS as field}
									<p class="cem-commande-field cem-commande-field-{field.key}">
										<label>
											<span class="wpcf7-form-control-wrap" data-name={field.key}>
												{#if field.multiline}
													<textarea
														rows="4"
														required={field.required}
														autocomplete={field.autocomplete || undefined}
														placeholder={`${field.label}${field.required ? ' *' : ''}`}
														bind:value={form[field.key]}
													></textarea>
												{:else}
													<input
														type={field.type || 'text'}
														required={field.required}
														autocomplete={field.autocomplete || undefined}
														placeholder={`${field.label}${field.required ? ' *' : ''}`}
														bind:value={form[field.key]}
													/>
												{/if}
											</span>
										</label>
									</p>
								{/each}
								<p class="cem-commande-submit-row">
									<button
										type="submit"
										class="wpcf7-form-control wpcf7-submit has-spinner cem-btn-with-icon"
										disabled={paying}
									>
										<Icon name="wallet" size={18} stroke={1.7} />
										<span>{paying ? 'Redirection vers Stripe…' : 'Confirmer et payer'}</span>
									</button>
								</p>
							</div>
							{#if payError}
								<div class="wpcf7-response-output wpcf7-display-error" role="alert">
									{payError}
								</div>
							{/if}
						</form>
					</div>
				</div>
			{/if}
		</div>
	</section>
{/key}
