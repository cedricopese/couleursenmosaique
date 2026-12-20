<script>
	import { browser } from '$app/environment';
	import { touch } from '$lib/edit/editor.svelte.js';
	import {
		parseColorHsla,
		hslaToHex,
		normalizeHsla,
		normalizeHexString,
		parseHexInput
	} from '$lib/edit/color.js';
	import ChoiceSlider from './ChoiceSlider.svelte';
	import SwitchField from './SwitchField.svelte';
	import Icon from '$lib/components/ui/Icon.svelte';

	let {
		label = '',
		value = '',
		allowAuto = false,
		fallback = '#16120f',
		help = '',
		palette = [],
		showSource = true,
		oninput = null,
		onreset = null,
		mobileToggle = false,
		mobileActive = false,
		onmobile = null
	} = $props();

	let open = $state(false);
	let trigger;
	let popoverLeft = $state(16);
	let popoverTop = $state(16);
	let localHsla = $state(null);
	let openedAt = 0;
	let lastPaletteRef = '';

	const rawValue = $derived(String(value || '').trim());
	const isPalette = $derived(rawValue.startsWith('palette:'));
	const paletteId = $derived(isPalette ? rawValue.slice(8).trim().toLowerCase() : '');
	const paletteEntry = $derived(
		isPalette ? palette.find((item) => String(item.id).toLowerCase() === paletteId) : null
	);
	const resolved = $derived(
		isPalette ? paletteEntry?.value || fallback || '#16120f' : rawValue || fallback || '#16120f'
	);
	const hsla = $derived(localHsla ?? parseColorHsla(resolved, fallback));
	const displayHex = $derived.by(() => {
		if (!rawValue) return '';
		const normalized = normalizeHexString(resolved);
		if (normalized) return normalized;
		return hslaToHex(hsla);
	});

	const channels = [
		{ key: 'h', label: 'H', min: 0, max: 360, step: 1, unit: '°' },
		{ key: 's', label: 'S', min: 0, max: 100, step: 1, unit: '%' },
		{ key: 'l', label: 'L', min: 0, max: 100, step: 1, unit: '%' },
		{ key: 'a', label: 'A', min: 0, max: 1, step: 0.01, unit: '' }
	];

	function apply(next) {
		if (String(next || '').startsWith('palette:')) lastPaletteRef = String(next);
		if (oninput) oninput(next);
		touch();
	}

	function openPopover(event) {
		event?.stopPropagation?.();
		const rect = trigger?.getBoundingClientRect?.();
		const sheet = trigger?.closest?.('.cem-settings-sheet');
		const sheetRect = sheet?.getBoundingClientRect?.();
		const offsetX = sheetRect?.left || 0;
		const offsetY = sheetRect?.top || 0;
		const vw = window.innerWidth || 1024;
		const vh = window.innerHeight || 768;
		const width = 250;
		const height = 360;
		let left = rect ? rect.right - width : 16;
		let top = rect ? rect.bottom + 8 : 16;
		left = Math.max(12, Math.min(left, vw - width - 12));
		if (top + height > vh - 12) top = Math.max(12, vh - height - 12);
		// Le panneau est transformé (translateX) : position: fixed se réfère à lui.
		popoverLeft = left - offsetX;
		popoverTop = top - offsetY;
		localHsla = parseColorHsla(resolved, fallback);
		openedAt = performance.now();
		open = true;
	}

	function closePopover() {
		open = false;
		localHsla = null;
	}

	function onHexInput(event) {
		const raw = event.currentTarget.value.trim();
		if (!raw) {
			localHsla = null;
			if (allowAuto) apply('');
			return;
		}
		const parsed = parseHexInput(raw);
		if (!parsed) return;
		const next = normalizeHsla(parsed);
		localHsla = next;
		apply(hslaToHex(next));
	}

	function updateChannel(channel, rawValueInput) {
		const next = normalizeHsla({ ...hsla, [channel]: Number(rawValueInput) });
		localHsla = next;
		apply(hslaToHex(next));
	}

	function channelPct(channel) {
		const v = Number(hsla[channel.key]) || 0;
		return Math.max(0, Math.min(100, ((v - channel.min) / (channel.max - channel.min)) * 100));
	}

	function switchSource(nextMode) {
		if (nextMode === 'palette') {
			if (isPalette) return;
			const hasLast = palette.some((item) => `palette:${item.id}` === lastPaletteRef);
			if (hasLast) {
				apply(lastPaletteRef);
				return;
			}
			const currentResolved = resolved.toLowerCase();
			const matching = palette.find((item) => String(item.value || '').toLowerCase() === currentResolved);
			if (matching) {
				apply(`palette:${matching.id}`);
				return;
			}
			const first = palette[0];
			apply(first ? `palette:${first.id}` : resolved);
		} else {
			if (!isPalette) return;
			lastPaletteRef = rawValue;
			localHsla = parseColorHsla(resolved, fallback);
			apply(hslaToHex(normalizeHsla(parseColorHsla(resolved, fallback))));
		}
	}

	function swatchStyle() {
		if (!rawValue && allowAuto) {
			return 'background: linear-gradient(135deg, #fff 45%, #ef4444 46%, #ef4444 54%, #fff 55%);';
		}
		return `background:${resolved};`;
	}

	$effect(() => {
		if (!browser || !open) return;
		const onPointerDown = (event) => {
			const target = event.target;
			if (target?.closest?.('.cem-color-popover')) return;
			if (target?.closest?.('[data-cem-color-trigger]')) return;
			closePopover();
		};
		const onKeyDown = (event) => {
			if (event.key === 'Escape') closePopover();
		};
		const onViewport = (event) => {
			if (event?.type === 'scroll') {
				const target = event.target;
				// Le défilement interne du popover (grille de palette) ne doit pas le fermer.
				if (target instanceof Element && target.closest('.cem-color-popover')) return;
				// Ignore les événements de scroll juste après l'ouverture (le temps que
				// le défilement déclenché par le clic lui-même se termine).
				if (performance.now() - openedAt < 300) return;
			}
			closePopover();
		};
		window.addEventListener('pointerdown', onPointerDown, true);
		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('resize', onViewport);
		window.addEventListener('scroll', onViewport, true);
		return () => {
			window.removeEventListener('pointerdown', onPointerDown, true);
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('resize', onViewport);
			window.removeEventListener('scroll', onViewport, true);
		};
	});
</script>

<div class="cem-param cem-color-param">
	<div class="cem-param-head cem-color-head">
		<span class="cem-param-label">{label}</span>
		<div class="cem-color-tools">
			{#if mobileToggle}
				<button
					type="button"
					class="cem-mobile-toggle"
					class:is-active={mobileActive}
					aria-pressed={mobileActive}
					title={mobileActive ? 'Valeur mobile active - revenir au réglage desktop' : 'Régler ce paramètre pour mobile'}
					onclick={() => onmobile?.()}
				>
					Mobile
				</button>
			{/if}
			{#if allowAuto}
				<button
					type="button"
					class="cem-auto-btn"
					class:active={!rawValue}
					onclick={() => apply('')}
				>
					Auto
				</button>
			{/if}
			{#if onreset}
				<button
					type="button"
					class="cem-param-reset"
					title={`Réinitialiser ${label}`}
					aria-label={`Réinitialiser ${label}`}
					onclick={(event) => {
						event.preventDefault();
						onreset();
					}}
				>
					<Icon name="rotate" size={14} stroke={1.8} />
				</button>
			{/if}
			<button
				bind:this={trigger}
				type="button"
				class="cem-color-swatch"
				class:is-palette={isPalette}
				style={swatchStyle()}
				data-cem-color-trigger
				onclick={openPopover}
				aria-label={`Ouvrir les réglages de couleur : ${label}`}
				title={isPalette ? `Couleur du thème : ${paletteEntry?.name || paletteId}` : 'Régler la couleur (HSLA)'}
			></button>
			<input
				class="cem-color-hex"
				type="text"
				value={displayHex}
				placeholder={allowAuto ? 'Auto' : '#000000'}
				spellcheck="false"
				autocomplete="off"
				oninput={onHexInput}
				aria-label={`Code hexadécimal : ${label}`}
			/>
		</div>
	</div>
	{#if help}<p class="cem-param-help">{help}</p>{/if}

	{#if open}
		<div
			class="cem-color-popover"
			style={`left:${popoverLeft}px; top:${popoverTop}px;`}
			data-cem-color-trigger
		>
			<div class="cem-color-popover-head">
				<span class="cem-color-preview" style={`background:${resolved}`}></span>
				<span class="cem-color-popover-title">{label}</span>
				<button type="button" class="cem-color-close" onclick={closePopover} aria-label="Fermer">
					<span aria-hidden="true">×</span>
				</button>
			</div>

			{#if showSource && palette.length > 0}
				<SwitchField
					label="Utiliser une couleur du thème"
					value={isPalette}
					options={[
						[true, 'Oui'],
						[false, 'Non']
					]}
					oninput={(usePalette) => switchSource(usePalette ? 'palette' : 'custom')}
				/>
			{/if}

			{#if isPalette && showSource}
				<div class="cem-palette-picker">
					{#if palette.length <= 6}
						<ChoiceSlider
							label="Couleur du thème"
							value={rawValue}
							options={palette.map((item) => [`palette:${item.id}`, item.name])}
							compact
							oninput={apply}
						/>
					{:else}
						<div class="cem-palette-choice-grid">
							{#each palette as item (item.id)}
								<button
									type="button"
									class="cem-palette-choice"
									class:active={rawValue === `palette:${item.id}`}
									title={item.name}
									onclick={() => apply(`palette:${item.id}`)}
								>
									<span class="cem-palette-dot" style={`background:${item.value}`}></span>
									<span class="cem-palette-choice-name">{item.name}</span>
								</button>
							{/each}
						</div>
					{/if}
				</div>
			{:else}
				<div class="cem-hsla-rows">
					{#each channels as channel}
						<label class="cem-hsla-row">
							<span class="cem-hsla-letter">{channel.label}</span>
							<input
								class="cem-range cem-range-sm cem-hsla-range"
								type="range"
								min={channel.min}
								max={channel.max}
								step={channel.step}
								value={hsla[channel.key]}
								style={`--cem-range-fill:${channelPct(channel)}%`}
								oninput={(event) => updateChannel(channel.key, event.currentTarget.value)}
								aria-label={`${label} ${channel.label}`}
							/>
							<span class="cem-hsla-value">
								{channel.key === 'a' ? Number(hsla.a).toFixed(2) : Math.round(hsla[channel.key])}{channel.unit}
							</span>
						</label>
					{/each}
				</div>
				<div class="cem-hsla-foot">
					<label class="cem-hsla-hex-wrap">
						<span>HEX</span>
						<input
							class="cem-color-hex"
							type="text"
							value={displayHex}
							spellcheck="false"
							oninput={onHexInput}
							aria-label={`Hexadécimal ${label}`}
						/>
					</label>
				</div>
			{/if}
		</div>
	{/if}
</div>
