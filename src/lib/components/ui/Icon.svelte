<script>
	import paths from './icon-paths.js';

	let {
		name = 'arrow-right',
		size = 20,
		stroke = 1.6,
		class: className = '',
		label = ''
	} = $props();

	const d = $derived(paths[name] || paths['arrow-right']);
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={stroke}
	stroke-linecap="round"
	stroke-linejoin="round"
	class={className}
	aria-hidden={label ? undefined : 'true'}
	role={label ? 'img' : undefined}
>
	{#if label}<title>{label}</title>{/if}
	<path d={d} />
</svg>
