<script>
	import PageView from '$lib/components/site/PageView.svelte';
	let { data } = $props();
</script>

<PageView page={data.page} />
