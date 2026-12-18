<script>
	import { editor, openMedia, touch } from '$lib/edit/editor.svelte.js';

	let {
		image = $bindable(),
		class: className = '',
		imgClass = '',
		style = '',
		loading = 'lazy',
		width = null,
		height = null
	} = $props();

	function replace() {
		openMedia((item) => {
			const url = item.url || (item.file ? `/pb/api/files/${item.collectionId}/${item.id}/${item.file}` : '');
			if (!url) return;
			image.src = url;
			if (item.alt) image.alt = item.alt;
			touch();
		});
	}
</script>

{#if editor.active}
	<span class="cem-image-edit {className}">
		<img
			src={image.src}
			alt={image.alt || ''}
			class={imgClass}
			{style}
			{loading}
			width={width}
			height={height}
			decoding="async"
		/>
		<button type="button" class="cem-image-replace" onclick={replace}>Remplacer l’image</button>
	</span>
{:else}
	<img
		src={image.src}
		alt={image.alt || ''}
		class={imgClass}
		{style}
		{loading}
		width={width}
		height={height}
		decoding="async"
	/>
{/if}
