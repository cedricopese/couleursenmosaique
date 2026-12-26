<script>
	import { page } from '$app/state';
	import { editor } from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import AnimatedH1 from '$lib/components/site/AnimatedH1.svelte';
	import PageEntryAnimation from '$lib/components/site/PageEntryAnimation.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';

	const site = $derived((editor.active && editor.site) || live.site || page.data?.site || {});
	const theme = $derived(site.theme || {});
	const siteName = $derived(
		site.seo?.site_name || site.identity?.logo_line1 || 'Couleurs En Mosaïque'
	);
	const status = $derived(Number(page.status) || 404);
	const isNotFound = $derived(status === 404);
	const title = $derived(isNotFound ? 'Page introuvable' : 'Une erreur est survenue');
	const message = $derived(
		isNotFound
			? 'La page que vous recherchez n’existe pas, a été déplacée ou n’est plus accessible pour le moment.'
			: 'Un incident inattendu a empêché l’affichage de cette page. Vous pouvez réessayer dans un instant.'
	);

	function navPath(href) {
		const raw = String(href || '').trim();
		if (!raw || raw.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(raw)) return '';
		const path = raw.split('#')[0].split('?')[0];
		if (!path.startsWith('/')) return '';
		return path.replace(/\/+$/, '') || '/';
	}

	const contactAvailable = $derived.by(() => {
		const nav = Array.isArray(site.navigation) ? site.navigation : [];
		return !nav.some((item) => item?.disabled && navPath(item.href) === '/contact');
	});

	function reloadPage() {
		if (typeof window !== 'undefined') window.location.reload();
	}
</script>

<PageEntryAnimation />

<svelte:head>
	<title>{title} — {siteName}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="cem-error-page wp-block-group">
	<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
		<div class="cem-error-visual" aria-hidden="true">
			<span class="cem-error-code">{status}</span>
		</div>
		<p class="cem-error-kicker">{isNotFound ? 'Erreur 404' : `Erreur ${status}`}</p>
		<AnimatedH1 value={title} {theme} />
		<p class="wp-block-paragraph cem-error-text">{message}</p>
		<div class="wp-block-buttons cem-error-actions">
			{#if !isNotFound}
				<div class="wp-block-button">
					<button type="button" class="wp-block-button__link cem-btn-with-icon" onclick={reloadPage}>
						<Icon name="arrow-right" size={18} stroke={1.7} />
						Réessayer
					</button>
				</div>
			{/if}
			<div class="wp-block-button">
				<a class="wp-block-button__link cem-btn-with-icon" href="/">
					<Icon name="arrow-left" size={18} stroke={1.7} />
					Retour à l’accueil
				</a>
			</div>
			{#if isNotFound && contactAvailable}
				<div class="wp-block-button">
					<a class="wp-block-button__link cem-btn-with-icon" href="/contact">
						<Icon name="mail" size={18} stroke={1.7} />
						Nous contacter
					</a>
				</div>
			{/if}
		</div>
	</div>
</div>
