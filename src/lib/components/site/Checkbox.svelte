<script>
	import Icon from '$lib/components/ui/Icon.svelte';

	let { checked = $bindable(false), label = '', id = '' } = $props();
</script>

<label class="cem-checkbox-label" for={id || undefined}>
	<input {id} type="checkbox" bind:checked />
	<span class="cem-checkbox-box" aria-hidden="true">
		<Icon name="check" size={15} stroke={2.6} />
	</span>
	<span class="cem-checkbox-text">{label}</span>
</label>
