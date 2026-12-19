<script>
	import { editor } from '$lib/edit/editor.svelte.js';
	import EditableText from './EditableText.svelte';

	let { site } = $props();
	const currentSite = $derived(editor.active && editor.site ? editor.site : site);
	const identity = $derived(currentSite.identity || {});
	const editable = $derived(Boolean(editor.active && !editor.settingsOpen));

	function updateIdentity(key, value) {
		if (editor.active && editor.site) editor.site.identity[key] = value;
	}
</script>

<footer>
	<p>
		{#if editable}
			<EditableText
				as="span"
				value={identity.footer_copyright}
				placeholder="© 2026"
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
		{#if editable}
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
		{#if identity.footer_credit_name || identity.footer_credit_prefix}
			{' | '}
			<span class="site-credit">
				{#if editable}
					<EditableText
						as="span"
						value={identity.footer_credit_prefix}
						placeholder="Réalisation agence"
						oninput={(v) => updateIdentity('footer_credit_prefix', v)}
					/>{' '}
				{:else}
					{identity.footer_credit_prefix}{' '}
				{/if}
				<a
					class="cem-site-author-link"
					href={identity.footer_credit_href || 'https://attractives.fr'}
					target="_blank"
					rel="noopener noreferrer"
					onclick={(event) => {
						if (editable) event.preventDefault();
					}}
				>
					{#if editable}
						<EditableText
							as="span"
							value={identity.footer_credit_name}
							placeholder="Attractives"
							oninput={(v) => updateIdentity('footer_credit_name', v)}
						/>
					{:else}
						{identity.footer_credit_name || 'Attractives'}
					{/if}
				</a>
			</span>
		{/if}
		{#if identity.footer_legal_label !== ''}
			{' | '}
			<a
				class="cem-footer-legal"
				href={identity.footer_legal_href || '/mentions-legales'}
				onclick={(event) => {
					if (editable) event.preventDefault();
				}}
			>
				{#if editable}
					<EditableText
						as="span"
						value={identity.footer_legal_label}
						placeholder="Mentions légales"
						oninput={(v) => updateIdentity('footer_legal_label', v)}
					/>
				{:else}
					{identity.footer_legal_label || 'Mentions légales'}
				{/if}
			</a>
		{/if}
	</p>
</footer>
