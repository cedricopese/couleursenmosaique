<script>
	import { toastState, dismissToast } from '$lib/ui/toast.svelte.js';
</script>

<div class="cem-toast-host" aria-live="polite">
	{#each toastState.items as item (item.id)}
		<button
			type="button"
			class="cem-toast {item.type}"
			onclick={() => dismissToast(item.id)}
			style="text-align:left;border:0;cursor:pointer"
		>
			{item.message}
		</button>
	{/each}
</div>
