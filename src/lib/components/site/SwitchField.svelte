<script>
	import { touch } from '$lib/edit/editor.svelte.js';

	let {
		label = '',
		value = false,
		options = null,
		oninput = null
	} = $props();

	// Deux options : la première est l'état activé (switch à droite), la seconde
	// l'état désactivé. Par défaut : Oui (true) / Non (false).
	const pair = $derived.by(() => {
		if (Array.isArray(options) && options.length >= 2) {
			return {
				on: options[0][0],
				off: options[1][0],
				onLabel: options[0][1] ?? String(options[0][0]),
				offLabel: options[1][1] ?? String(options[1][0])
			};
		}
		return { on: true, off: false, onLabel: 'Oui', offLabel: 'Non' };
	});
	const isOn = $derived(value === pair.on);
	const currentLabel = $derived(isOn ? pair.onLabel : pair.offLabel);

	function toggle() {
		const next = isOn ? pair.off : pair.on;
		if (oninput) oninput(next);
		touch();
	}
</script>

<div class="cem-param cem-switch-param">
	<span class="cem-param-label">{label}</span>
	<span class="cem-switch-control">
		<span class="cem-switch-value">{currentLabel}</span>
		<button
			type="button"
			class="cem-switch"
			class:is-on={isOn}
			role="switch"
			aria-checked={isOn}
			aria-label={label}
			onclick={toggle}
		>
			<span class="cem-switch-thumb"></span>
		</button>
	</span>
</div>
