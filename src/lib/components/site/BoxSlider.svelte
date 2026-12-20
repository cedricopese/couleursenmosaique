<script>
	import { untrack, tick } from 'svelte';
	import { touch } from '$lib/edit/editor.svelte.js';
	import Icon from '$lib/components/ui/Icon.svelte';

	let {
		label = '',
		value = [0, 0, 0, 0],
		min = 0,
		max = 200,
		step = 1,
		unit = 'px',
		oninput = null,
		onreset = null,
		mobileToggle = false,
		mobileActive = false,
		onmobile = null
	} = $props();

	const SIDES = [
		{ key: 'top', label: 'Haut' },
		{ key: 'right', label: 'Droite' },
		{ key: 'bottom', label: 'Bas' },
		{ key: 'left', label: 'Gauche' }
	];

	function toBox(input) {
		if (Array.isArray(input)) {
			return [0, 1, 2, 3].map((index) => Number(input[index]) || 0);
		}
		if (input && typeof input === 'object') {
			return [input.top, input.right, input.bottom, input.left].map((v) => Number(v) || 0);
		}
		const num = Number(input) || 0;
		return [num, num, num, num];
	}

	const initial = untrack(() => toBox(value));
	const box = $derived(toBox(value));
	let linked = $state(initial.every((item) => item === initial[0]));
	let editingKey = $state(null);
	let draft = $state('');
	let editInput = $state(null);

	const decimals = $derived.by(() => {
		const s = String(step);
		if (s.includes('.')) return s.split('.')[1].replace(/0+$/, '').length;
		return 0;
	});
	const decimalsCount = $derived(Math.max(decimals, 1));

	function format(valueToFormat) {
		const num = Number(valueToFormat) || 0;
		return `${decimals > 0 ? num.toFixed(decimalsCount) : Math.round(num)}${unit}`;
	}

	function emit(next) {
		if (oninput) oninput(next.map((item) => Math.max(min, Math.min(max, Number(item) || 0))));
		touch();
	}

	function setLinkedValue(raw) {
		const v = Number(raw);
		emit([v, v, v, v]);
	}

	function setSideValue(index, raw) {
		const next = [...box];
		next[index] = Number(raw);
		emit(next);
	}

	function toggleLinked() {
		const nextLinked = !linked;
		linked = nextLinked;
		if (nextLinked) {
			// En reliant, on aligne les quatre côtés sur la première valeur.
			emit([box[0], box[0], box[0], box[0]]);
		}
	}

	function pct(valueToFormat) {
		const num = Number(valueToFormat) || 0;
		return max > min ? Math.max(0, Math.min(100, ((num - min) / (max - min)) * 100)) : 0;
	}

	function startEdit(key, currentValue) {
		editingKey = key;
		draft = String(Number(currentValue) || 0);
		tick().then(() => {
			editInput?.focus();
			editInput?.select();
		});
	}

	function commitEdit() {
		if (editingKey === null) return;
		const key = editingKey;
		const parsed = Number(String(draft).replace(',', '.'));
		editingKey = null;
		if (!Number.isFinite(parsed)) return;
		const clamped = Math.max(min, Math.min(max, parsed));
		const stepNumber = Number(step) || 0;
		const snapped = stepNumber > 0 ? Math.round(clamped / stepNumber) * stepNumber : clamped;
		const next = decimals > 0 ? Number(snapped.toFixed(decimals)) : Math.round(snapped);
		if (key === 'all') setLinkedValue(next);
		else setSideValue(Number(key), next);
	}

	function cancelEdit() {
		editingKey = null;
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

<div class="cem-param cem-box-param" class:is-mobile-mode={mobileActive}>
	<div class="cem-param-head cem-box-head">
		<span class="cem-param-label">{label}</span>
		<span class="cem-head-actions">
			{#if mobileToggle}
				<button
					type="button"
					class="cem-mobile-toggle"
					class:is-active={mobileActive}
					aria-pressed={mobileActive}
					title={mobileActive ? 'Valeur mobile active - revenir au réglage desktop' : 'Régler ce paramètre pour mobile (0 partout = valeur desktop / automatique)'}
					onclick={() => onmobile?.()}
				>
					Mobile
				</button>
			{/if}
			{#if onreset && !linked}
				<button
					type="button"
					class="cem-param-reset"
					title={`Réinitialiser ${label}`}
					aria-label={`Réinitialiser ${label}`}
					onclick={(event) => {
						event.preventDefault();
						editingKey = null;
						onreset();
					}}
				>
					<Icon name="rotate" size={14} stroke={1.8} />
				</button>
			{/if}
			<button
				type="button"
				class="cem-chain-btn"
				class:is-linked={linked}
				aria-pressed={linked}
				aria-label={linked ? 'Délier les quatre côtés' : 'Lier les quatre côtés'}
				title={linked ? 'Délier les quatre côtés' : 'Lier les quatre côtés'}
				onclick={toggleLinked}
			>
				{#if linked}
					<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
						<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
					</svg>
				{:else}
					<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M15 7h3a5 5 0 0 1 0 10h-3" />
						<path d="M9 17H6a5 5 0 0 1 0-10h3" />
						<line x1="8" y1="12" x2="16" y2="12" stroke-dasharray="2 3" />
					</svg>
				{/if}
			</button>
		</span>
	</div>
	{#if linked}
		<div class="cem-slider-row">
			<input
				class="cem-range"
				type="range"
				{min}
				{max}
				{step}
				value={box[0]}
				style={`--cem-range-fill:${pct(box[0])}%`}
				oninput={(event) => setLinkedValue(event.currentTarget.value)}
				aria-label={label}
			/>
			{#if onreset}
				<button
					type="button"
					class="cem-param-reset cem-param-reset-row"
					title={`Réinitialiser ${label}`}
					aria-label={`Réinitialiser ${label}`}
					onclick={(event) => {
						event.preventDefault();
						editingKey = null;
						onreset();
					}}
				>
					<Icon name="rotate" size={14} stroke={1.8} />
				</button>
			{/if}
			{#if editingKey === 'all'}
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
					ondblclick={() => startEdit('all', box[0])}
					onkeydown={(event) => {
						if (event.key === 'Enter' || event.key === 'F2') {
							event.preventDefault();
							startEdit('all', box[0]);
						}
					}}>{format(box[0])}</span
				>
			{/if}
		</div>
	{:else}
		<div class="cem-box-grid">
			{#each SIDES as side, index (side.key)}
				<label class="cem-box-side">
					<span class="cem-box-side-label">{side.label}</span>
					<input
						class="cem-range cem-range-sm"
						type="range"
						{min}
						{max}
						{step}
						value={box[index]}
						style={`--cem-range-fill:${pct(box[index])}%`}
						oninput={(event) => setSideValue(index, event.currentTarget.value)}
						aria-label={`${label} - ${side.label}`}
					/>
					{#if editingKey === index}
						<input
							bind:this={editInput}
							class="cem-param-value-input cem-box-value-input"
							type="number"
							{min}
							{max}
							{step}
							value={draft}
							aria-label={`${label} - ${side.label} - saisie directe`}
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
							ondblclick={() => startEdit(index, box[index])}
							onkeydown={(event) => {
								if (event.key === 'Enter' || event.key === 'F2') {
									event.preventDefault();
									startEdit(index, box[index]);
								}
							}}>{format(box[index])}</span
						>
					{/if}
				</label>
			{/each}
		</div>
	{/if}
</div>
