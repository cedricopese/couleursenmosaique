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

	let {
		label = '',
		value = '',
		allowAuto = false,
		fallback = '#16120f',
		help = '',
		oninput = null
	} = $props();

	let open = $state(false);
	let trigger;
	let popoverLeft = $state(16);
	let popoverTop = $state(16);
	let localHsla = $state(null);

	const resolved = $derived(String(value || '').trim() || fallback || '#16120f');
	const hsla = $derived(localHsla ?? parseColorHsla(resolved, fallback));
	const displayHex = $derived.by(() => {
		const raw = String(value || '').trim();
		if (!raw) return '';
		const normalized = normalizeHexString(raw);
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
		const width = 236;
		const height = 238;
		let left = rect ? rect.right - width : 16;
		let top = rect ? rect.bottom + 8 : 16;
		left = Math.max(12, Math.min(left, vw - width - 12));
		if (top + height > vh - 12) top = Math.max(12, rect.top - height - 8);
		// Le panneau est transformé (translateX) : position: fixed se réfère à lui.
		popoverLeft = left - offsetX;
		popoverTop = top - offsetY;
		localHsla = parseColorHsla(resolved, fallback);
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

	function updateChannel(channel, rawValue) {
		const next = normalizeHsla({ ...hsla, [channel]: Number(rawValue) });
		localHsla = next;
		apply(hslaToHex(next));
	}

	function channelPct(channel) {
		const v = Number(hsla[channel.key]) || 0;
		return Math.max(0, Math.min(100, ((v - channel.min) / (channel.max - channel.min)) * 100));
	}

	function swatchStyle() {
		if (!value && allowAuto) {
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
		const onViewport = () => closePopover();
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
			{#if allowAuto}
				<button
					type="button"
					class="cem-auto-btn"
					class:active={!String(value || '').trim()}
					onclick={() => apply('')}
				>
					Auto
				</button>
			{/if}
			<button
				bind:this={trigger}
				type="button"
				class="cem-color-swatch"
				style={swatchStyle()}
				data-cem-color-trigger
				onclick={openPopover}
				aria-label={`Ouvrir les réglages HSLA : ${label}`}
				title="Régler la couleur (HSLA)"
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
		</div>
	{/if}
</div>
