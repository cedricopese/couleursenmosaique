<script>
	import HoloImage from '$lib/components/site/HoloImage.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { formatPrice } from '$lib/utils.js';

	let { item = {}, readonly = false, onquantitychange = null, onremove = null } = $props();

	const quantity = $derived(Math.max(1, Number(item.quantity) || 1));
	const unitPriceCents = $derived(Math.max(0, Math.round(Number(item.price_cents) || 0)));
	const currency = $derived(item.currency || 'eur');
</script>

<article class="cem-cart-line">
	{#if item.image_url}
		{#if item.slug}
			<a href={`/boutique/${encodeURIComponent(item.slug)}`} class="cem-cart-line-image">
				<HoloImage src={item.image_url} alt={item.title} loading="lazy" />
			</a>
		{:else}
			<div class="cem-cart-line-image">
				<HoloImage src={item.image_url} alt={item.title} loading="lazy" />
			</div>
		{/if}
	{:else}
		<div class="cem-cart-line-image cem-shop-image-placeholder">
			<Icon name="image" size={22} />
		</div>
	{/if}

	<div class="cem-cart-line-info">
		<h2 class="wp-block-heading cem-shop-title cem-cart-title">
			{#if item.slug}
				<a href={`/boutique/${encodeURIComponent(item.slug)}`}>{item.title || 'Article'}</a>
			{:else}
				{item.title || 'Article'}
			{/if}
		</h2>
		<p class="cem-shop-price cem-cart-price">{formatPrice(unitPriceCents, currency)}</p>
	</div>

	<div class="cem-cart-line-actions">
		<p class="cem-cart-line-total">{formatPrice(unitPriceCents * quantity, currency)}</p>
		{#if readonly}
			<div class="cem-cart-qty cem-cart-qty-readonly">
				<span class="cem-cart-qty-btn cem-cart-qty-placeholder" aria-hidden="true"></span>
				<span>{quantity}</span>
				<span class="cem-cart-qty-btn cem-cart-qty-placeholder" aria-hidden="true"></span>
			</div>
			<span class="cem-cart-remove cem-cart-remove-placeholder" aria-hidden="true">
				<Icon name="trash" size={18} />
			</span>
		{:else}
			<div class="cem-cart-qty">
				<button
					type="button"
					class="cem-cart-qty-btn"
					aria-label="Diminuer la quantité"
					onclick={() => onquantitychange?.(item, -1)}
				>
					−
				</button>
				<span>{quantity}</span>
				<button
					type="button"
					class="cem-cart-qty-btn"
					aria-label="Augmenter la quantité"
					onclick={() => onquantitychange?.(item, 1)}
				>
					+
				</button>
			</div>
			<button
				type="button"
				class="cem-cart-remove"
				title="Retirer du panier"
				aria-label="Retirer du panier"
				onclick={() => onremove?.(item)}
			>
				<Icon name="trash" size={18} />
			</button>
		{/if}
	</div>
</article>
