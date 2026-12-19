<script>
	import { editor, touch } from '$lib/edit/editor.svelte.js';

	let {
		value = $bindable(''),
		as: Tag = 'p',
		class: className = '',
		placeholder = 'Texte',
		multiline = false,
		oninput = null
	} = $props();

	// Lorsque le panneau de réglages est ouvert, on affiche le rendu normal du
	// site (pas de contenu éditable, pas de guides, animations actives).
	const editable = $derived(Boolean(editor.active && !editor.settingsOpen));

	function attach(node, initial) {
		node.textContent = initial ?? '';
		return {
			update(next) {
				if (document.activeElement !== node && node.textContent !== (next ?? '')) {
					node.textContent = next ?? '';
				}
			}
		};
	}

	function handleInput(event) {
		const next = event.currentTarget.textContent ?? '';
		if (oninput) oninput(next);
		else value = next;
		touch();
	}

	function handleKeydown(event) {
		if (!multiline && event.key === 'Enter') {
			event.preventDefault();
			event.currentTarget.blur();
		}
		if (event.key === 'Escape') {
			event.currentTarget.blur();
		}
	}
</script>

{#if editable}
	{#if Tag === 'h1'}
		<h1
			class="{className} cem-editable"
			contenteditable="true"
			role="textbox"
			tabindex="0"
			data-cem-editable
			data-placeholder={placeholder}
			use:attach={value}
			oninput={handleInput}
			onkeydown={handleKeydown}
		></h1>
	{:else if Tag === 'h2'}
		<h2
			class="{className} cem-editable"
			contenteditable="true"
			role="textbox"
			tabindex="0"
			data-cem-editable
			data-placeholder={placeholder}
			use:attach={value}
			oninput={handleInput}
			onkeydown={handleKeydown}
		></h2>
	{:else if Tag === 'h3'}
		<h3
			class="{className} cem-editable"
			contenteditable="true"
			role="textbox"
			tabindex="0"
			data-cem-editable
			data-placeholder={placeholder}
			use:attach={value}
			oninput={handleInput}
			onkeydown={handleKeydown}
		></h3>
	{:else if Tag === 'span'}
		<span
			class="{className} cem-editable"
			contenteditable="true"
			role="textbox"
			tabindex="0"
			data-cem-editable
			data-placeholder={placeholder}
			use:attach={value}
			oninput={handleInput}
			onkeydown={handleKeydown}
		></span>
	{:else}
		<p
			class="{className} cem-editable"
			contenteditable="true"
			role="textbox"
			tabindex="0"
			data-cem-editable
			data-placeholder={placeholder}
			use:attach={value}
			oninput={handleInput}
			onkeydown={handleKeydown}
		></p>
	{/if}
{:else}
	<svelte:element this={Tag} class={className}>{value}</svelte:element>
{/if}
