<script>
	import '../app.css';
	import ToastHost from '$lib/components/ui/ToastHost.svelte';

	let { children } = $props();
</script>

{@render children()}
<ToastHost />
