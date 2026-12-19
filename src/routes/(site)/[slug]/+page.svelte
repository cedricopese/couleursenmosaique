<script>
	import { page as pageState } from '$app/state';
	import PageView from '$lib/components/site/PageView.svelte';
	let { data } = $props();
</script>

{#key pageState.url.pathname}
	<PageView page={data.page} />
{/key}
