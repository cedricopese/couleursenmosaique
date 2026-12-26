<script>
	import { tick } from 'svelte';
	import gsap from 'gsap';
	import { pushState } from '$app/navigation';
	import { page as pageState } from '$app/state';
	import { live } from '$lib/live/live.svelte.js';
	import { editor, computePageEntrySchedule, computePageExitSchedule } from '$lib/edit/editor.svelte.js';
	import { addToCart } from '$lib/shop/cart.svelte.js';
	import { resetRollyScroll } from '$lib/scroll/rolly-store.js';
	import { formatPrice } from '$lib/utils.js';
	import AnimatedH1 from '$lib/components/site/AnimatedH1.svelte';
	import PageEntryAnimation from '$lib/components/site/PageEntryAnimation.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import HoloImage from '$lib/components/site/HoloImage.svelte';

	let { data } = $props();
	let addedId = $state('');
	let addedTimer = null;
	let gridEl = $state(null);
	let paging = $state(false);

	const theme = $derived(
		(editor.active && editor.site?.theme) || live.site?.theme || pageState.data?.site?.theme || {}
	);
	const siteName = $derived(
		pageState.data?.site?.seo?.site_name ||
			pageState.data?.site?.identity?.logo_line1 ||
			'Couleurs En Mosaïque'
	);
	const allProducts = $derived(Array.isArray(data.products) ? data.products : []);
	const perPage = $derived(
		Math.max(1, Math.min(100, Math.round(Number(theme.shop_products_per_page) || 12)))
	);
	const totalPages = $derived(Math.max(1, Math.ceil(allProducts.length / perPage)));
	function pageFromSearch(search) {
		const value = Math.floor(Number(new URLSearchParams(search || '').get('page')) || 1);
		return Math.min(Math.max(1, value), totalPages);
	}
	const initialPage = pageFromSearch(pageState.url?.search || '');
	let requestedPage = $state(initialPage);
	let lastUrlSearch = pageState.url?.search || '';
	const currentPage = $derived(Math.min(Math.max(1, requestedPage), totalPages));
	const pagedProducts = $derived(
		allProducts.slice((currentPage - 1) * perPage, currentPage * perPage)
	);
	const paginationEntries = $derived(buildPaginationEntries(currentPage, totalPages));

	async function revealCards() {
		if (typeof window === 'undefined' || !gridEl) {
			paging = false;
			return;
		}
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			paging = false;
			return;
		}
		const schedule = computePageEntrySchedule(theme, { navigation: true });
		if (!schedule) {
			paging = false;
			return;
		}
		const cards = Array.from(gridEl.querySelectorAll('.cem-shop-card'));
		if (!cards.length) {
			paging = false;
			return;
		}
		gsap.killTweensOf(cards);
		gsap.set(cards, { y: 26, opacity: 0 });
		const duration = Math.max(
			0.05,
			schedule.contentDuration ?? schedule.dynamic.duration / 1000
		);
		const stagger = Math.max(0, schedule.contentStagger ?? schedule.dynamic.stagger / 1000);
		gsap.to(cards, {
			y: 0,
			opacity: 1,
			duration,
			stagger,
			ease: schedule.dynamic.gsapEase,
			clearProps: 'transform,opacity',
			onComplete: () => {
				paging = false;
			}
		});
	}

	async function syncPageFromHistory(target) {
		// Retour/avance dans l'historique : SvelteKit met à jour l'URL (shallow routing).
		if (paging) {
			if (gridEl) gsap.killTweensOf(gridEl.querySelectorAll('.cem-shop-card'));
			paging = false;
		}
		paging = true;
		resetRollyScroll();
		requestedPage = target;
		await tick();
		await revealCards();
	}

	$effect(() => {
		const search = pageState.url?.search || '';
		if (search === lastUrlSearch) return;
		lastUrlSearch = search;
		if (typeof window === 'undefined') return;
		const target = pageFromSearch(search);
		if (target === requestedPage) return;
		void syncPageFromHistory(target);
	});

	async function goToPage(event, page) {
		event?.preventDefault?.();
		if (paging) return;
		const target = Math.min(totalPages, Math.max(1, Math.floor(Number(page) || 1)));
		if (target === currentPage) return;
		paging = true;
		const reduceMotion =
			typeof window !== 'undefined' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const oldCards = gridEl ? Array.from(gridEl.querySelectorAll('.cem-shop-card')) : [];
		if (oldCards.length && !reduceMotion) {
			const exitSchedule = computePageExitSchedule(theme);
			if (exitSchedule) {
				gsap.killTweensOf(oldCards);
				await new Promise((resolve) => {
					const timeline = gsap.timeline({ onComplete: resolve });
					timeline.to(
						oldCards,
						{
							opacity: 0,
							y: -20,
							duration: exitSchedule.duration,
							stagger: exitSchedule.stagger,
							ease: exitSchedule.dynamic.gsapEase,
							force3D: true
						},
						0
					);
				});
			}
		}
		resetRollyScroll();
		requestedPage = target;
		if (typeof window !== 'undefined') {
			try {
				const url = new URL(window.location.href);
				if (target > 1) url.searchParams.set('page', String(target));
				else url.searchParams.delete('page');
				const next = `${url.pathname}${url.search}${url.hash}`;
				pushState(next, {});
				// SvelteKit enregistre l'URL courante dans l'entrée créée : on la
				// remplace par l'URL cible pour que les retours/avances dans
				// l'historique restaurent bien la page demandée.
				if (window.history.state && typeof window.history.state === 'object') {
					window.history.replaceState(
						{ ...window.history.state, 'sveltekit:pageurl': url.href },
						'',
						next
					);
				}
				lastUrlSearch = url.search;
			} catch {
				// navigation interne : la pagination reste fonctionnelle
			}
		}
		await tick();
		await revealCards();
	}

	function paginationLink(node, page) {
		let currentTarget = page;
		const handleClick = (event) => {
			event.preventDefault();
			void goToPage(event, currentTarget);
		};
		node.addEventListener('click', handleClick);
		return {
			update(nextPage) {
				currentTarget = nextPage;
			},
			destroy() {
				node.removeEventListener('click', handleClick);
			}
		};
	}

	function buildPaginationEntries(current, total) {
		if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
		const entries = [1];
		const start = Math.max(2, current - 1);
		const end = Math.min(total - 1, current + 1);
		if (start > 2) entries.push('ellipsis');
		for (let page = start; page <= end; page += 1) entries.push(page);
		if (end < total - 1) entries.push('ellipsis');
		entries.push(total);
		return entries;
	}

	function add(product) {
		addToCart(
			{
				id: product.id,
				slug: product.slug,
				title: product.title,
				price_cents: product.price_cents,
				currency: product.currency,
				image_url: product.image_url
			},
			1
		);
		addedId = product.id;
		clearTimeout(addedTimer);
		addedTimer = setTimeout(() => {
			if (addedId === product.id) addedId = '';
		}, 1600);
	}
</script>

<svelte:head>
	<title>Boutique — {siteName}</title>
	<meta
		name="description"
		content={`Découvrez les créations et produits de l’atelier ${siteName}.`}
	/>
</svelte:head>

<PageEntryAnimation />

<section class="wp-block-group cem-shop-page cem-boutique-page">
		<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
			<AnimatedH1 value="Boutique" {theme} />

			{#if allProducts.length === 0}
				<div class="cem-shop-empty">
					<p class="wp-block-paragraph">La boutique sera bientôt disponible.</p>
					<p class="wp-block-paragraph">Revenez prochainement découvrir les nouvelles créations.</p>
					<div class="wp-block-buttons">
						<div class="wp-block-button">
							<a href="/" class="wp-block-button__link cem-btn-with-icon">
								<Icon name="arrow-right" size={18} stroke={1.7} />
								<span>Découvrir l’atelier</span>
							</a>
						</div>
					</div>
				</div>
			{:else}
				<div class="cem-shop-grid" bind:this={gridEl}>
					{#each pagedProducts as product (product.id)}
						<article class="cem-shop-card">
							<a href={`/boutique/${encodeURIComponent(product.slug)}`} class="cem-shop-image-link" data-no-link-fx>
								{#if product.image_url}
									<figure class="wp-block-image cem-shop-figure">
										<HoloImage
											src={product.image_url}
											images={product.images}
											slideshow={Boolean(product.hover_slideshow)}
											alt={product.title}
											loading="eager"
											decoding="async"
										/>
									</figure>
								{:else}
									<div class="cem-shop-image-placeholder">
										<Icon name="image" size={30} />
									</div>
								{/if}
							</a>
							<div class="cem-shop-card-body">
								<h2 class="wp-block-heading cem-shop-title">
									<a href={`/boutique/${encodeURIComponent(product.slug)}`}>{product.title}</a>
								</h2>
								{#if theme.shop_show_description !== false && product.description}
									<p class="wp-block-paragraph cem-shop-desc">{product.description}</p>
								{/if}
								<div class="cem-shop-card-footer-wrap">
									<div class="cem-shop-card-footer">
										<p class="cem-shop-price">
											{formatPrice(product.price_cents, product.currency || 'eur')}
										</p>
										{#if theme.shop_show_add_button !== false}
											<div class="wp-block-buttons">
												<div class="wp-block-button">
													<button
														type="button"
														class="wp-block-button__link cem-btn-with-icon"
														onclick={() => add(product)}
													>
														<Icon name="cart" size={18} stroke={1.7} />
														<span>{addedId === product.id ? 'Ajouté au panier' : 'Ajouter au panier'}</span>
													</button>
												</div>
											</div>
										{/if}
									</div>
								</div>
							</div>
						</article>
					{/each}
				</div>

				{#if totalPages > 1}
					<nav class="cem-shop-pagination" aria-label="Pagination de la boutique">
						{#if currentPage > 1}
							<a
								class="cem-shop-pagination-link"
								href={`/boutique?page=${currentPage - 1}`}
								rel="prev"
								aria-label="Page précédente"
								data-no-link-fx
								data-no-page-exit
								use:paginationLink={currentPage - 1}
							>
								<Icon name="arrow-left" size={16} stroke={1.7} />
							</a>
						{:else}
							<span class="cem-shop-pagination-link is-disabled" aria-hidden="true">
								<Icon name="arrow-left" size={16} stroke={1.7} />
							</span>
						{/if}

						{#each paginationEntries as entry, index (index)}
							{#if entry === 'ellipsis'}
								<span class="cem-shop-pagination-ellipsis" aria-hidden="true">…</span>
							{:else if entry === currentPage}
								<span class="cem-shop-pagination-link is-current" aria-current="page">{entry}</span>
							{:else}
								<a
									class="cem-shop-pagination-link"
									href={`/boutique?page=${entry}`}
									aria-label={`Page ${entry}`}
									data-no-link-fx
									data-no-page-exit
									use:paginationLink={entry}
								>
									{entry}
								</a>
							{/if}
						{/each}

						{#if currentPage < totalPages}
							<a
								class="cem-shop-pagination-link"
								href={`/boutique?page=${currentPage + 1}`}
								rel="next"
								aria-label="Page suivante"
								data-no-link-fx
								data-no-page-exit
								use:paginationLink={currentPage + 1}
							>
								<Icon name="arrow-right" size={16} stroke={1.7} />
							</a>
						{:else}
							<span class="cem-shop-pagination-link is-disabled" aria-hidden="true">
								<Icon name="arrow-right" size={16} stroke={1.7} />
							</span>
						{/if}
					</nav>
				{/if}
			{/if}
		</div>
	</section>
