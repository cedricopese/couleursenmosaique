<script>
	import { onMount, onDestroy } from 'svelte';

	let { siteKey = '', onToken = null, theme = 'auto', appearance = 'interaction-only' } = $props();

	let container = $state(null);
	let widgetId = null;
	let destroyed = false;
	let interactive = $state(false);

	function waitForTurnstile() {
		if (typeof window === 'undefined') return Promise.resolve(null);
		if (window.turnstile) return Promise.resolve(window.turnstile);
		return new Promise((resolve, reject) => {
			const existing = document.querySelector('script[data-cem-turnstile]');
			if (!existing) {
				const script = document.createElement('script');
				script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
				script.async = true;
				script.defer = true;
				script.dataset.cemTurnstile = '1';
				script.onerror = () => reject(new Error('Turnstile indisponible.'));
				document.head.appendChild(script);
			}
			let attempts = 0;
			const timer = setInterval(() => {
				attempts += 1;
				if (window.turnstile) {
					clearInterval(timer);
					resolve(window.turnstile);
				} else if (attempts > 150) {
					clearInterval(timer);
					reject(new Error('Turnstile indisponible.'));
				}
			}, 100);
		});
	}

	onMount(async () => {
		if (!siteKey || !container) return;
		try {
			const turnstile = await waitForTurnstile();
			if (destroyed || !turnstile || !container) return;
			widgetId = turnstile.render(container, {
				sitekey: siteKey,
				theme,
				appearance,
				'before-interactive-callback': () => {
					interactive = true;
				},
				'after-interactive-callback': () => {
					interactive = false;
				},
				callback: (token) => {
					interactive = false;
					onToken?.(token || '');
				},
				'expired-callback': () => onToken?.(''),
				'error-callback': () => onToken?.('')
			});
		} catch {
			onToken?.('');
		}
	});

	onDestroy(() => {
		destroyed = true;
		if (widgetId !== null && typeof window !== 'undefined' && window.turnstile) {
			try {
				window.turnstile.remove(widgetId);
			} catch {
				// ignore
			}
		}
		if (container) container.innerHTML = '';
	});
</script>

{#if siteKey}
	<div
		class="cem-turnstile"
		class:is-interactive={interactive}
		bind:this={container}
		aria-label="Vérification anti-spam"
	></div>
{/if}
