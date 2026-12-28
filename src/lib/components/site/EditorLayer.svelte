<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import {
		editor,
		startEditing,
		stopEditing,
		flushLive,
		applyThemeVars,
		openMedia,
		themeResponsiveNumber
	} from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import { updateRollySettings } from '$lib/scroll/rolly-store.js';
	import { BASE_PATH } from '$lib/base.js';
	import SettingsPanel from './SettingsPanel.svelte';
	import MediaPicker from './MediaPicker.svelte';

	let { user = null, site, canUseAi = true } = $props();

	const slug = $derived.by(() => {
		let pathname = page.url.pathname || '/';
		if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
			pathname = pathname.slice(BASE_PATH.length) || '/';
		}
		const clean = pathname.replace(/^\/+|\/+$/g, '');
		if (!clean || clean === 'atelier') return 'atelier';
		const first = clean.split('/')[0];
		// Pages fonctionnelles du parcours d'achat : pas de document dans
		// `pages`, on s'appuie sur la page racine pour ouvrir l'éditeur.
		if (['boutique', 'panier', 'paiement'].includes(first)) return 'atelier';
		return first;
	});

	$effect(() => {
		if (!browser) return;
		document.documentElement.classList.toggle('cem-editing', editor.active);
		document.documentElement.classList.toggle('cem-settings-open', Boolean(editor.active && editor.settingsOpen));
		const mode = editor.site?.theme?.editor_outlines;
		document.documentElement.dataset.cemEditOutlines = ['hover', 'always', 'never'].includes(mode)
			? mode
			: 'hover';
	});

	$effect(() => {
		if (!browser) return;
		if (editor.active && editor.site?.theme) {
			applyThemeVars(editor.site.theme);
			updateRollySettings({
				ease: themeResponsiveNumber(editor.site.theme, 'rolly_ease', 0.12),
				mouseMultiplier: themeResponsiveNumber(editor.site.theme, 'rolly_mouse_multiplier', 1),
				touchMultiplier: themeResponsiveNumber(editor.site.theme, 'rolly_touch_multiplier', 1.7)
			});
		} else if (site?.theme) {
			updateRollySettings({
				ease: themeResponsiveNumber(site.theme, 'rolly_ease', 0.12),
				mouseMultiplier: themeResponsiveNumber(site.theme, 'rolly_mouse_multiplier', 1),
				touchMultiplier: themeResponsiveNumber(site.theme, 'rolly_touch_multiplier', 1.7)
			});
		}
	});

	async function toggleEditing() {
		if (editor.loading) return;
		if (editor.active) {
			const ok = await flushLive();
			if (
				!ok &&
				!confirm(
					'La dernière modification n’a pas pu être enregistrée. Quitter le mode édition quand même ?'
				)
			) {
				return;
			}
			stopEditing();
			if (browser) document.documentElement.removeAttribute('style');
			await invalidateAll();
		} else {
			await startEditing(slug, site);
			if (!editor.active && browser) document.documentElement.removeAttribute('style');
			if (browser) {
				const { tick } = await import('svelte');
				await tick();
				const { refreshRolly } = await import('$lib/scroll/rolly-store.js');
				const { refreshMotion } = await import('$lib/scroll/motion.js');
				refreshRolly();
				refreshMotion();
			}
		}
	}

	onMount(() => {
		if (!browser) return;
		const flushIfEditing = () => {
			if (editor.active) void flushLive();
		};
		const onVisibility = () => {
			if (document.visibilityState === 'hidden') flushIfEditing();
		};
		window.addEventListener('pagehide', flushIfEditing);
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			window.removeEventListener('pagehide', flushIfEditing);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	onDestroy(() => {
		if (browser) {
			document.documentElement.classList.remove('cem-editing', 'cem-settings-open', 'cem-panel-dragging');
			document.body?.style.removeProperty('--cem-panel-offset');
		}
	});
</script>

{#if user}
	{#if !editor.active}
		<div class="cem-admin-launcher" data-mosa-chrome>
			<button
				type="button"
				class="rounded-full border-0 bg-gray-900 px-3.5 py-2 text-xs font-medium text-white shadow-lg transition hover:bg-blue-600 disabled:opacity-60"
				onclick={toggleEditing}
				disabled={editor.loading}
			>
				{editor.loading ? 'Chargement…' : 'Éditer le site'}
			</button>
			<a
				href="/admin"
				class="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-gray-900 no-underline shadow-lg ring-1 ring-black/10 transition hover:bg-gray-100"
			>
				Admin — rendez-vous
			</a>
		</div>
	{:else}
		<div class="cem-editor-toolbar" role="toolbar" aria-label="Outils d’édition du site" data-mosa-chrome>
			<span
				class="status"
				title={live.connected ? 'Temps réel connecté' : 'Reconnexion au temps réel…'}
			>
				<span class="cem-live-dot" class:is-online={live.connected} aria-hidden="true"></span>
				{editor.status || 'Édition en direct'}
			</span>
			<button type="button" onclick={() => (editor.settingsOpen = !editor.settingsOpen)}>Réglages</button>
			<button type="button" onclick={() => openMedia(null)}>Médiathèque</button>
			<button type="button" onclick={toggleEditing}>Quitter</button>
		</div>
	{/if}

	{#if editor.active}
		<SettingsPanel {site} {canUseAi} />
	{/if}
	{#if editor.mediaOpen}
		<MediaPicker />
	{/if}
{/if}
