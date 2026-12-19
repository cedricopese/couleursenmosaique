<script>
	import { touch } from '$lib/edit/editor.svelte.js';

	let {
		label = '',
		value = 0,
		min = 0,
		max = 100,
		step = 1,
		unit = '',
		help = '',
		oninput = null
	} = $props();

	const num = $derived(Number.isFinite(Number(value)) ? Number(value) : 0);
	const decimals = $derived.by(() => {
		const s = String(step);
		if (s.includes('.')) return s.split('.')[1].replace(/0+$/, '').length;
		return 0;
	});
	const display = $derived(
		`${decimals > 0 ? num.toFixed(Math.max(decimals, 1)) : Math.round(num)}${unit}`
	);
	const pct = $derived(max > min ? Math.max(0, Math.min(100, ((num - min) / (max - min)) * 100)) : 0);

	function handle(event) {
		const next = Number(event.currentTarget.value);
		if (oninput) oninput(next);
		touch();
	}
</script>

<div class="cem-param">
	<div class="cem-param-head">
		<span class="cem-param-label">{label}</span>
		<span class="cem-param-value">{display}</span>
	</div>
	<input
		class="cem-range"
		type="range"
		{min}
		{max}
		{step}
		value={num}
		style={`--cem-range-fill:${pct}%`}
		oninput={handle}
		aria-label={label}
	/>
	{#if help}<p class="cem-param-help">{help}</p>{/if}
</div>
