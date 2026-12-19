<script>
	import { touch } from '$lib/edit/editor.svelte.js';

	let {
		label = '',
		value = '',
		options = [],
		help = '',
		compact = false,
		oninput = null
	} = $props();

	const index = $derived.by(() => {
		const found = options.findIndex(([optionValue]) => optionValue === value);
		return found >= 0 ? found : 0;
	});
	const currentLabel = $derived(options[index]?.[1] ?? '');
	const pct = $derived(options.length > 1 ? (index / (options.length - 1)) * 100 : 0);

	function selectIndex(nextIndex) {
		const option = options[nextIndex];
		if (!option) return;
		if (oninput) oninput(option[0]);
		touch();
	}

	function handle(event) {
		selectIndex(Number(event.currentTarget.value));
	}
</script>

<div class="cem-param" class:cem-param-compact={compact}>
	<div class="cem-param-head">
		<span class="cem-param-label">{label}</span>
		<span class="cem-param-value">{currentLabel}</span>
	</div>
	<input
		class="cem-range"
		type="range"
		min="0"
		max={Math.max(0, options.length - 1)}
		step="1"
		value={index}
		style={`--cem-range-fill:${pct}%`}
		oninput={handle}
		aria-label={label}
	/>
	<div
		class="cem-choice-ticks"
		style={`grid-template-columns:repeat(${Math.max(1, options.length)},minmax(0,1fr))`}
	>
		{#each options as [optionValue, optionLabel], optionIndex (optionValue)}
			<button
				type="button"
				class="cem-choice-tick"
				class:active={optionIndex === index}
				onclick={() => selectIndex(optionIndex)}
			>
				{optionLabel}
			</button>
		{/each}
	</div>
	{#if help}<p class="cem-param-help">{help}</p>{/if}
</div>
