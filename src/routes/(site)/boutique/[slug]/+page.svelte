<script>
	import { onMount } from 'svelte';
	import { page as pageState } from '$app/state';
	import { live } from '$lib/live/live.svelte.js';
	import { addToCart } from '$lib/shop/cart.svelte.js';
	import { productImageUrls, productViewerSlides } from '$lib/shop/product-images.js';
	import { openImageViewer } from '$lib/navigation/image-viewer.js';
	import { formatPrice } from '$lib/utils.js';
	import AnimatedH1 from '$lib/components/site/AnimatedH1.svelte';
	import PageEntryAnimation from '$lib/components/site/PageEntryAnimation.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import HoloImage from '$lib/components/site/HoloImage.svelte';

	let { data } = $props();
	let quantity = $state(1);
	let added = $state(false);
	let addedTimer = null;
	let thumbTrack = $state(null);
	let thumbsCanScroll = $state(false);
	let thumbsAtStart = $state(true);
	let thumbsAtEnd = $state(true);

	const product = $derived(data.product);
	const theme = $derived(live.site?.theme || pageState.data?.site?.theme || {});
	const siteName = $derived(
		pageState.data?.site?.seo?.site_name ||
			pageState.data?.site?.identity?.logo_line1 ||
			'Couleurs En Mosaïque'
	);
	const gallery = $derived(productImageUrls(product));
	const mainImage = $derived(gallery[0] || '');
	const extraImages = $derived(gallery.slice(1));
	const viewerSlides = $derived(productViewerSlides(product, product.title));

	function openProductImage(index) {
		void openImageViewer(viewerSlides, index);
	}

	function updateThumbScroll() {
		if (!thumbTrack) {
			thumbsCanScroll = false;
			thumbsAtStart = true;
			thumbsAtEnd = true;
			return;
		}
		const max = thumbTrack.scrollWidth - thumbTrack.clientWidth;
		thumbsCanScroll = max > 4;
		thumbsAtStart = thumbTrack.scrollLeft <= 4;
		thumbsAtEnd = thumbTrack.scrollLeft >= max - 4;
	}

	function scrollThumbs(direction) {
		if (!thumbTrack) return;
		thumbTrack.scrollBy({
			left: direction * Math.max(140, thumbTrack.clientWidth * 0.65),
			behavior: 'smooth'
		});
	}

	onMount(() => {
		updateThumbScroll();
		if (!thumbTrack) return;
		const target = thumbTrack;
		target.addEventListener('scroll', updateThumbScroll, { passive: true });
		const observer = new ResizeObserver(updateThumbScroll);
		observer.observe(target);
		window.addEventListener('resize', updateThumbScroll);
		return () => {
			target.removeEventListener('scroll', updateThumbScroll);
			observer.disconnect();
			window.removeEventListener('resize', updateThumbScroll);
		};
	});

	function changeQuantity(delta) {
		quantity = Math.min(10, Math.max(1, (Number(quantity) || 1) + delta));
	}

	function addToCartClick() {
		addToCart(
			{
				id: product.id,
				slug: product.slug,
				title: product.title,
				price_cents: product.price_cents,
				currency: product.currency,
				image_url: product.image_url
			},
			Number(quantity) || 1
		);
		added = true;
		clearTimeout(addedTimer);
		addedTimer = setTimeout(() => (added = false), 1800);
	}
</script>

<svelte:head>
	<title>{product.title} — Boutique — {siteName}</title>
	<meta name="description" content={product.description || `Acheter ${product.title} sur la boutique ${siteName}.`} />
</svelte:head>

<PageEntryAnimation />

<section class="wp-block-group cem-shop-page">
	<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
		<div class="cem-shop-product-detail">
			<div class="cem-shop-product-media">
				{#if mainImage}
					<figure class="wp-block-image cem-shop-figure cem-product-main-figure">
						<button
							type="button"
							class="cem-product-main-zoom"
							aria-label={`Agrandir l’image ${product.title}`}
							onclick={() => openProductImage(0)}
						>
							<HoloImage src={mainImage} alt={product.title} loading="eager" decoding="async" />
						</button>
					</figure>
				{:else}
					<div class="cem-shop-image-placeholder">
						<Icon name="image" size={38} />
					</div>
				{/if}
				{#if extraImages.length}
					<div class="cem-product-thumbs" aria-label="Autres images du produit">
						{#if thumbsCanScroll}
							<button
								type="button"
								class="cem-product-thumbs-arrow"
								aria-label="Images précédentes"
								disabled={thumbsAtStart}
								onclick={() => scrollThumbs(-1)}
							>
								<Icon name="arrow-left" size={16} stroke={1.7} />
							</button>
						{/if}
						<div class="cem-product-thumbs-track" bind:this={thumbTrack}>
							{#each extraImages as image, index (image)}
								<button
									type="button"
									class="cem-product-thumb"
									aria-label={`Afficher l’image ${index + 2} du produit en grand`}
									onclick={() => openProductImage(index + 1)}
								>
									<img src={image} alt="" loading="lazy" decoding="async" />
								</button>
							{/each}
						</div>
						{#if thumbsCanScroll}
							<button
								type="button"
								class="cem-product-thumbs-arrow"
								aria-label="Images suivantes"
								disabled={thumbsAtEnd}
								onclick={() => scrollThumbs(1)}
							>
								<Icon name="arrow-right" size={16} stroke={1.7} />
							</button>
						{/if}
					</div>
				{/if}
			</div>

			<div class="cem-shop-summary">
				<AnimatedH1 class="cem-product-title" value={product.title} {theme} />
				<p class="cem-shop-price cem-shop-price-large cem-product-price">
					{formatPrice(product.price_cents, product.currency || 'eur')}
				</p>
				{#if product.description}
					<p class="wp-block-paragraph cem-shop-description">{product.description}</p>
				{/if}
				<div class="cem-shop-purchase">
					<div class="cem-shop-quantity">
						<span>Quantité</span>
						<div class="cem-cart-qty">
							<button
								type="button"
								class="cem-cart-qty-btn"
								aria-label="Diminuer la quantité"
								disabled={quantity <= 1}
								onclick={() => changeQuantity(-1)}
							>
								−
							</button>
							<span>{quantity}</span>
							<button
								type="button"
								class="cem-cart-qty-btn"
								aria-label="Augmenter la quantité"
								disabled={quantity >= 10}
								onclick={() => changeQuantity(1)}
							>
								+
							</button>
						</div>
					</div>
					<div class="wp-block-buttons">
						<div class="wp-block-button">
							<button type="button" class="wp-block-button__link cem-btn-with-icon" onclick={addToCartClick}>
								<Icon name="cart" size={18} stroke={1.7} />
								<span>{added ? 'Ajouté au panier' : 'Ajouter au panier'}</span>
							</button>
						</div>
					</div>
				</div>
			</div>
		</div>
	</div>
</section>
