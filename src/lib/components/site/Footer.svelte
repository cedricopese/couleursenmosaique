<script>
	import { editor } from '$lib/edit/editor.svelte.js';
	import EditableText from './EditableText.svelte';

	let { site } = $props();
	const currentSite = $derived(editor.active && editor.site ? editor.site : site);
	const identity = $derived(currentSite.identity || {});

	function updateIdentity(key, value) {
		if (editor.active && editor.site) editor.site.identity[key] = value;
	}
</script>

<footer>
	<p>
		{#if editor.active}
			<EditableText
				as="span"
				value={identity.footer_copyright}
				placeholder="© 2024"
				oninput={(v) => updateIdentity('footer_copyright', v)}
			/>
			{' | '}
			<EditableText
				as="span"
				value={identity.footer_activity}
				placeholder="Activité"
				oninput={(v) => updateIdentity('footer_activity', v)}
			/>
		{:else}
			{identity.footer_copyright} | {identity.footer_activity}
		{/if}
		{' '}
		<span class="site-author">
			<a href={identity.author_href || '/florence-sagnard'}>{identity.author_name}</a>
		</span>
		{' | '}
		{#if editor.active}
			<EditableText
				as="span"
				value={identity.footer_address}
				placeholder="Adresse"
				oninput={(v) => updateIdentity('footer_address', v)}
			/>
			{' | '}
			<EditableText
				as="span"
				value={identity.footer_phone}
				placeholder="Téléphone"
				oninput={(v) => updateIdentity('footer_phone', v)}
			/>
		{:else}
			{identity.footer_address} | {identity.footer_phone}
		{/if}
	</p>
</footer>
