<script>
	import { onMount } from 'svelte';
	import { page as pageState } from '$app/state';
	import { live } from '$lib/live/live.svelte.js';
	import { clearCartForOrder } from '$lib/shop/cart.svelte.js';
	import { formatPrice } from '$lib/utils.js';
	import AnimatedH1 from '$lib/components/site/AnimatedH1.svelte';
	import PageEntryAnimation from '$lib/components/site/PageEntryAnimation.svelte';

	let { data } = $props();
	const theme = $derived(live.site?.theme || pageState.data?.site?.theme || {});
	const siteName = $derived(
		pageState.data?.site?.seo?.site_name ||
			pageState.data?.site?.identity?.logo_line1 ||
			'Couleurs En Mosaïque'
	);
	const order = $derived(data.order);

	onMount(() => {
		if (order?.status === 'paid') clearCartForOrder(order.reference || '');
	});
</script>

<svelte:head>
	<title>Merci pour votre commande — Boutique — {siteName}</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<PageEntryAnimation />

<section class="wp-block-group cem-shop-page">
	<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
		<div class="cem-shop-page-heading cem-shop-summary">
			<AnimatedH1 value="Merci pour votre commande" {theme} />
			{#if order?.status === 'paid'}
				<p class="wp-block-paragraph">
					Votre paiement a bien été reçu{order.email ? ` (${order.email})` : ''}.
					{#if order.reference}
						Votre commande <strong>{order.reference}</strong> est confirmée pour un montant de
						<strong>{formatPrice(order.amount_cents, order.currency || 'eur')}</strong>.
					{/if}
					Vous recevrez un e-mail de confirmation.
				</p>
			{:else}
				<p class="wp-block-paragraph">
					Votre commande est en cours de confirmation. Si votre paiement a été validé, la
					confirmation arrivera par e-mail dans quelques instants.
				</p>
			{/if}
		</div>
	</div>
</section>
