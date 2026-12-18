<script>
	import { editor } from '$lib/edit/editor.svelte.js';
	import EditableText from './EditableText.svelte';
	import PageBlocks from './PageBlocks.svelte';

	let { page } = $props();

	const doc = $derived(
		editor.active && editor.page && editor.page.slug === page.slug ? editor.page.doc : page.doc
	);

	function setTitle(value) {
		if (editor.active && editor.page && editor.page.slug === page.slug) {
			editor.page.doc.title = value;
		}
	}

	function description(doc) {
		for (const block of doc?.blocks || []) {
			const text = block.text || block.paragraphs?.[0] || block.items?.[0]?.answer || '';
			if (text) return String(text).slice(0, 160);
		}
		return 'Couleurs En Mosaïque — Atelier de mosaïque sur Lille par Florence Sagnard.';
	}
</script>

<svelte:head>
	<title>{doc.title || page.title}</title>
	<meta name="description" content={description(doc)} />
</svelte:head>

{#if editor.active && editor.page && editor.page.slug === page.slug}
	<EditableText as="h1" value={doc.title} oninput={setTitle} placeholder="Titre de la page" />
{:else}
	<h1>{doc.title || page.title}</h1>
{/if}

<PageBlocks {doc} />
