<script>
	import { page } from '$app/state';
</script>

<svelte:head><title>Page introuvable</title></svelte:head>

<h1>Page introuvable</h1>
<div class="wp-block-group">
	<div class="wp-block-group__inner-container is-layout-constrained wp-block-group-is-layout-constrained">
		<p class="wp-block-paragraph">
			La page demandée n’existe pas ou a été déplacée. Retournez à l’<a href="/" style="text-decoration:underline">accueil</a>.
		</p>
		<p class="wp-block-paragraph">{page.status ? `Erreur ${page.status}` : ''}</p>
	</div>
</div>
