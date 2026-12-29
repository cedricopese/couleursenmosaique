<script>
	import { ADMIN_ICONOIR_ICONS } from './admin-iconoir.js';

	let {
		name = 'arrow-right',
		size = 20,
		stroke = 1.5,
		class: className = '',
		label = ''
	} = $props();

	const markup = $derived(ADMIN_ICONOIR_ICONS[name] || ADMIN_ICONOIR_ICONS['arrow-right']);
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
	{@html markup}
</svg>
