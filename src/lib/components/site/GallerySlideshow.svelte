<script>
	import { browser } from '$app/environment';

	let { gallery = null, editable = false, variant = 'default' } = $props();

	let root = $state(null);
	let splide = null;
	let mountToken = 0;

	const images = $derived(
		(Array.isArray(gallery?.images) ? gallery.images : []).filter((image) => image?.src)
	);

	const signature = $derived(
		JSON.stringify({
			srcs: images.map((image) => image.src),
			autoplay: gallery?.autoplay !== false,
			interval: Number(gallery?.interval) || 4,
			effect: gallery?.effect === 'fade' ? 'fade' : 'slide',
			transition_duration: Math.max(
				150,
				Math.min(5000, Number(gallery?.transition_duration) || 650)
			)
		})
	);

	$effect(() => {
		if (!browser) return;
		const sig = signature;
		const el = root;
		if (!el || !images.length) return;
		const token = ++mountToken;
		let disposed = false;

		(async () => {
			try {
				const mod = await import('@splidejs/splide');
				if (disposed || token !== mountToken || !root) return;
				const Splide = mod.default || mod.Splide;
				if (splide) {
					try {
						splide.destroy(true);
					} catch {
						// instance déjà détruite
					}
					splide = null;
				}
				const multi = images.length > 1;
				const isTile = variant === 'tile';
				const auto = multi && gallery?.autoplay !== false;
				const effect = gallery?.effect === 'fade' ? 'fade' : 'slide';
				const transitionDuration = Math.max(
					150,
					Math.min(5000, Number(gallery?.transition_duration) || 650)
				);
				const looping = effect === 'fade' ? false : auto;
				splide = new Splide(el, {
					type: effect === 'fade' ? 'fade' : looping ? 'loop' : 'slide',
					arrows: isTile ? false : multi,
					pagination: isTile ? false : multi,
					autoplay: auto,
					interval: Math.max(1500, (Number(gallery?.interval) || 4) * 1000),
					speed: transitionDuration,
					easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
					pauseOnHover: isTile ? false : true,
					pauseOnFocus: isTile ? false : true,
					rewind: effect === 'fade' || !looping,
					waitForTransition: false,
					drag: !isTile,
					keyboard: isTile ? false : 'focused',
					ariaLabel: gallery?.title || 'Diaporama'
				});
				splide.mount();
			} catch (error) {
				console.warn('[diaporama] initialisation Splide impossible :', error?.message || error);
			}
		})();

		return () => {
			disposed = true;
			if (splide) {
				try {
					splide.destroy(true);
				} catch {
					// ignore
				}
				splide = null;
			}
		};
	});

	const title = $derived(gallery?.title || 'Diaporama');
</script>

{#if images.length}
	<div
		class="splide cem-slideshow {variant === 'tile' ? 'is-tile' : ''}"
		bind:this={root}
		aria-label={title}
		data-cem-slideshow
	>
		<div class="splide__track">
			<ul class="splide__list">
				{#each images as image, index (image.src + index)}
					<li class="splide__slide cem-slideshow-slide">
						<figure class="wp-block-image cem-slideshow-figure">
							<img
								src={image.src}
								alt={image.alt || title}
								loading={index === 0 ? 'eager' : 'lazy'}
								decoding="async"
								fetchpriority={index === 0 ? 'high' : undefined}
							/>
							{#if image.caption}
								<figcaption class="cem-slideshow-caption">{image.caption}</figcaption>
							{/if}
						</figure>
					</li>
				{/each}
			</ul>
		</div>
	</div>
{:else if editable}
	<div class="cem-slideshow-empty">Sélectionnez une galerie contenant des images.</div>
{/if}
