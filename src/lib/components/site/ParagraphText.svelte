<script>
	import { editor } from '$lib/edit/editor.svelte.js';
	import EditableText from './EditableText.svelte';

	let {
		value = $bindable(''),
		as = 'p',
		class: className = '',
		placeholder = 'Paragraphe'
	} = $props();

	// En édition, le texte brut (avec les liens au format [libellé](url)) est
	// modifiable directement ; sur le site, les liens sont rendus cliquables.
	const editable = $derived(Boolean(editor.active && !editor.settingsOpen));
	const LINK_RE = /\[([^\]]+)\]\(([^)\s]+)\)/g;
	const parts = $derived.by(() => {
		const text = String(value ?? '');
		const out = [];
		let last = 0;
		let match;
		LINK_RE.lastIndex = 0;
		while ((match = LINK_RE.exec(text))) {
			if (match.index > last) out.push({ type: 'text', text: text.slice(last, match.index) });
			const href = match[2];
			out.push({
				type: 'link',
				label: match[1],
				href,
				external: /^https?:\/\//i.test(href)
			});
			last = match.index + match[0].length;
		}
		if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
		return out;
	});
</script>

{#snippet textLines(text)}<span>{#each String(text).split('\n') as line, index (index)}{#if index > 0}<br />{/if}{line}{/each}</span>{/snippet}

{#if editable}
	<EditableText as={as} class={className} bind:value {placeholder} multiline />
{:else}
	<svelte:element this={as} class={`${className} cem-rich-paragraph`}>{#each parts as part, index (index)}{#if part.type === 'link'}<a href={part.href} target={part.external ? '_blank' : undefined} rel={part.external ? 'noopener noreferrer' : undefined}>{part.label}</a>{:else}{@render textLines(part.text)}{/if}{/each}</svelte:element>
{/if}
