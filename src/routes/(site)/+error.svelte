<script>
	import { onMount } from 'svelte';
	import { page } from '$app/state';

	onMount(() => {
		document.documentElement.classList.remove('cem-intro-pending', 'cem-intro-running');
	});
</script>

<svelte:head>
	<title>Page introuvable</title>
	<style>
		html.cem-intro-pending:not(.cem-editing) body .cem-site header .site-logo,
		html.cem-intro-pending:not(.cem-editing) body .cem-site header .site-description,
		html.cem-intro-pending:not(.cem-editing) body .cem-site header .site-address,
		html.cem-intro-pending:not(.cem-editing) body .cem-site header .site-phone,
		html.cem-intro-pending:not(.cem-editing) body .cem-site header .site-menu > li,
		html.cem-intro-pending:not(.cem-editing) body .cem-site main h1,
		html.cem-intro-pending:not(.cem-editing) body .cem-site main p,
		html.cem-intro-pending:not(.cem-editing) body .background-objects .objects {
			opacity: 1 !important;
		}
	</style>
</svelte:head>

<h1>Page introuvable</h1>
<div class="wp-block-group">
	<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
		<p class="wp-block-paragraph">
			La page demandée n’existe pas ou a été déplacée. Retournez à l’<a href="/" style="text-decoration:underline">accueil</a>.
		</p>
		<p class="wp-block-paragraph">{page.status ? `Erreur ${page.status}` : ''}</p>
	</div>
</div>
