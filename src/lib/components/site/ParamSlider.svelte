<script>
	import { tick } from 'svelte';
	import { touch } from '$lib/edit/editor.svelte.js';
	import Icon from '$lib/components/ui/Icon.svelte';

	let {
		label = '',
		value = 0,
		min = 0,
		max = 100,
		step = 1,
		unit = '',
		help = '',
		oninput = null,
		onreset = null,
		mobileToggle = false,
		mobileActive = false,
		onmobile = null
	} = $props();

	let editing = $state(false);
	let draft = $state('');
	let editInput = $state(null);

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

	function startEdit() {
		editing = true;
		draft = String(num);
		tick().then(() => {
			editInput?.focus();
			editInput?.select();
		});
	}

	function commitEdit() {
		if (!editing) return;
		const parsed = Number(String(draft).replace(',', '.'));
		editing = false;
		if (!Number.isFinite(parsed)) return;
		const clamped = Math.max(min, Math.min(max, parsed));
		const stepNumber = Number(step) || 0;
		const snapped = stepNumber > 0 ? Math.round(clamped / stepNumber) * stepNumber : clamped;
		const next = decimals > 0 ? Number(snapped.toFixed(decimals)) : Math.round(snapped);
		if (next !== num) {
			if (oninput) oninput(next);
			touch();
		}
	}

	function cancelEdit() {
		editing = false;
	}

	function handleEditKey(event) {
		if (event.key === 'Enter') {
			event.preventDefault();
			commitEdit();
		} else if (event.key === 'Escape') {
			event.preventDefault();
			cancelEdit();
		}
	}
</script>

<div class="cem-param" class:is-mobile-mode={mobileActive}>
	<div class="cem-param-head">
		<span class="cem-param-label">{label}</span>
		{#if mobileToggle}
			<button
				type="button"
				class="cem-mobile-toggle"
				class:is-active={mobileActive}
				aria-pressed={mobileActive}
				title={mobileActive ? 'Valeur mobile active - revenir au réglage desktop' : 'Régler ce paramètre pour mobile (0 = valeur desktop / automatique)'}
				onclick={() => onmobile?.()}
			>
				Mobile
			</button>
		{/if}
	</div>
	<div class="cem-slider-row">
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
			title={help || undefined}
		/>
		{#if onreset}
			<button
				type="button"
				class="cem-param-reset"
				title={`Réinitialiser ${label}`}
				aria-label={`Réinitialiser ${label}`}
				onclick={(event) => {
					event.preventDefault();
					editing = false;
					onreset();
				}}
			>
				<Icon name="rotate" size={14} stroke={1.8} />
			</button>
		{/if}
		{#if editing}
			<input
				bind:this={editInput}
				class="cem-param-value-input"
				type="number"
				{min}
				{max}
				{step}
				value={draft}
				aria-label={`${label} - saisie directe`}
				oninput={(event) => (draft = event.currentTarget.value)}
				onblur={commitEdit}
				onkeydown={handleEditKey}
			/>
		{:else}
			<span
				class="cem-param-value"
				role="button"
				tabindex="0"
				title="Double-cliquez pour saisir une valeur"
				ondblclick={startEdit}
				onkeydown={(event) => {
					if (event.key === 'Enter' || event.key === 'F2') {
						event.preventDefault();
						startEdit();
					}
				}}
			>
				{display}
			</span>
		{/if}
	</div>
</div>
