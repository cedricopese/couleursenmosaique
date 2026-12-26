<script>
	import { onMount } from 'svelte';
	import { page as pageState } from '$app/state';
	import { live } from '$lib/live/live.svelte.js';
	import { cart, cartTotalCents, loadCart, removeFromCart, setCartCheckoutReference, setCartQuantity } from '$lib/shop/cart.svelte.js';
	import { formatPrice } from '$lib/utils.js';
	import AnimatedH1 from '$lib/components/site/AnimatedH1.svelte';
	import PageEntryAnimation from '$lib/components/site/PageEntryAnimation.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import HoloImage from '$lib/components/site/HoloImage.svelte';

	const theme = $derived(live.site?.theme || pageState.data?.site?.theme || {});
	const siteName = $derived(
		pageState.data?.site?.seo?.site_name ||
			pageState.data?.site?.identity?.logo_line1 ||
			'Couleurs En Mosaïque'
	);
	const items = $derived(cart.items || []);
	const totalCents = $derived(cartTotalCents(cart.items));
	const totalQuantity = $derived(
		items.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0)
	);
	const canceled = $derived(pageState.url?.searchParams?.get('canceled') === '1');

	let paying = $state(false);
	let payError = $state('');

	onMount(loadCart);

	function changeQty(item, delta) {
		setCartQuantity(item.id, Number(item.quantity || 1) + delta);
	}

	async function checkout() {
		if (paying || !items.length) return;
		payError = '';
		paying = true;
		try {
			const res = await fetch('/api/shop/checkout', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					items: items.map((item) => ({ product_id: item.id, quantity: Number(item.quantity) || 1 }))
				})
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Impossible de préparer la commande.');
			const target = payload?.url || payload?.paymentUrl || '';
			if (!target) throw new Error('Lien de paiement indisponible.');
			setCartCheckoutReference(payload?.reference || '');
			window.location.assign(target);
		} catch (error) {
			payError = error.message || 'Impossible de démarrer le paiement.';
			paying = false;
		}
	}
</script>

<svelte:head>
	<title>Mon panier — Boutique — {siteName}</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<PageEntryAnimation />

<section class="wp-block-group cem-shop-page cem-cart-page">
	<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
		<div class="cem-shop-page-heading">
			<AnimatedH1 value="Mon panier" {theme} />
			{#if canceled}
				<p class="wp-block-paragraph cem-shop-notice">
					Le paiement a été annulé. Votre panier est conservé, vous pouvez réessayer quand vous le
					souhaitez.
				</p>
			{/if}
		</div>

		{#if items.length === 0}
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
		{:else}
			<div class="cem-shop-cart-layout">
				<div class="cem-cart-lines">
					{#each items as item (item.id)}
						<article class="cem-cart-line">
							{#if item.image_url}
								<a href={`/boutique/${encodeURIComponent(item.slug)}`} class="cem-cart-line-image">
									<HoloImage src={item.image_url} alt={item.title} loading="lazy" />
								</a>
							{:else}
								<div class="cem-cart-line-image cem-shop-image-placeholder">
									<Icon name="image" size={22} />
								</div>
							{/if}
							<div class="cem-cart-line-info">
								<h2 class="wp-block-heading cem-shop-title cem-cart-title">
									{#if item.slug}
										<a href={`/boutique/${encodeURIComponent(item.slug)}`}>{item.title}</a>
									{:else}
										{item.title}
									{/if}
								</h2>
								<p class="cem-shop-price cem-cart-price">{formatPrice(item.price_cents, item.currency)}</p>
							</div>
							<div class="cem-cart-line-actions">
								<p class="cem-cart-line-total">{formatPrice(item.price_cents * item.quantity, item.currency)}</p>
							<div class="cem-cart-qty">
								<button
									type="button"
									class="cem-cart-qty-btn"
									aria-label="Diminuer la quantité"
									onclick={() => changeQty(item, -1)}
								>
									−
								</button>
								<span>{item.quantity}</span>
								<button
									type="button"
									class="cem-cart-qty-btn"
									aria-label="Augmenter la quantité"
									onclick={() => changeQty(item, 1)}
								>
									+
								</button>
							</div>
								<button
									type="button"
									class="cem-cart-remove"
									title="Retirer du panier"
									onclick={() => removeFromCart(item.id)}
								>
									<Icon name="trash" size={18} />
									<span>Retirer</span>
								</button>
							</div>
						</article>
					{/each}
				</div>

				<aside class="cem-cart-summary">
					<div class="cem-cart-total-card">
						<div class="cem-cart-total-row">
							<div class="cem-cart-total-label">
								<h2 class="wp-block-heading">Total</h2>
							</div>
							<div class="cem-cart-total-price">
								<p class="cem-cart-total">{formatPrice(totalCents, 'eur')}</p>
								<p class="cem-cart-total-detail">
									{totalQuantity} article{totalQuantity > 1 ? 's' : ''}
								</p>
							</div>
						</div>
					</div>
					<p class="cem-cart-note">
						<Icon name="shield" size={18} stroke={1.8} />
						<span>Paiement sécurisé par Stripe. Vous serez redirigé vers la page de paiement pour finaliser votre commande.</span>
					</p>
					{#if payError}
						<p class="cem-shop-notice cem-shop-notice-error">{payError}</p>
					{/if}
					<div class="wp-block-buttons cem-cart-actions">
						<div class="wp-block-button">
							<button
								type="button"
								class="wp-block-button__link cem-btn-with-icon"
								disabled={paying}
								onclick={checkout}
							>
								<Icon name="wallet" size={18} stroke={1.7} />
								<span>{paying ? 'Redirection…' : 'Passer au paiement'}</span>
							</button>
						</div>
					</div>
				</aside>
			</div>
		{/if}
	</div>
</section>
