<script>
	import { FONTS, FONT_SOURCE_LABELS, fontByName, normalizeFontId } from '$lib/edit/fonts.js';
	import { editor, touch, ensureThemeFonts } from '$lib/edit/editor.svelte.js';
	import { toast } from '$lib/ui/toast.svelte.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import ChoiceSlider from './ChoiceSlider.svelte';

	let { role = 'font_body', label = 'Typographie', help = '', onreset = null } = $props();

	let open = $state(false);
	let search = $state('');
	let loadingId = $state('');

	const current = $derived(fontByName(normalizeFontId(editor.site?.theme?.[role] || 'google:Poppins')));
	let source = $state('google');
	let touchedSource = $state(false);

	$effect(() => {
		if (!touchedSource && current?.source) source = current.source;
	});

	const sourceOptions = [
		['google', FONT_SOURCE_LABELS.google || 'Google Fonts'],
		['fontshare', FONT_SOURCE_LABELS.fontshare || 'Fontshare'],
		['system', FONT_SOURCE_LABELS.system || 'Système']
	];

	const results = $derived.by(() => {
		const q = search.trim().toLowerCase();
		const list = FONTS.filter(
			(font) => font.source === source && (!q || font.name.toLowerCase().includes(q))
		);
		return list.slice(0, 120);
	});
	const totalCount = $derived(
		FONTS.filter((font) => font.source === source && (!search.trim() || font.name.toLowerCase().includes(search.trim().toLowerCase()))).length
	);

	async function chooseFont(font) {
		if (loadingId) return;
		loadingId = font.id;
		try {
			await ensureThemeFonts({ [role]: font.id }, role);
			editor.site.theme[role] = font.id;
			touch();
			toast(`Typo « ${font.name} » téléchargée et appliquée.`, 'success');
			open = false;
		} catch (error) {
			toast(error.message || 'Téléchargement de la typo impossible.', 'error');
		} finally {
			loadingId = '';
		}
	}
</script>

<div class="cem-param cem-font-param">
	<div class="cem-param-head">
		<span class="cem-param-label">{label}</span>
		<span class="cem-font-head-actions">
			{#if onreset}
				<button
					type="button"
					class="cem-param-reset"
					title={`Réinitialiser ${label}`}
					aria-label={`Réinitialiser ${label}`}
					onclick={(event) => {
						event.preventDefault();
						onreset();
					}}
				>
					<Icon name="rotate" size={14} stroke={1.8} />
				</button>
			{/if}
			<button type="button" class="cem-font-current" onclick={() => (open = !open)}>
				<span>{current.name}</span>
				<span class="cem-font-current-source">{FONT_SOURCE_LABELS[current.source] || current.source}</span>
			</button>
		</span>
	</div>
	{#if help}<p class="cem-param-help">{help}</p>{/if}

	{#if open}
		<div class="cem-font-picker">
			<ChoiceSlider
				label="Source"
				value={source}
				options={sourceOptions}
				compact
				oninput={(value) => {
					source = value;
					touchedSource = true;
					search = '';
				}}
			/>
			<div class="cem-param cem-param-compact cem-font-search-row">
				<input
					class="cem-input cem-font-search"
					type="search"
					placeholder={`Rechercher parmi ${totalCount} polices…`}
					bind:value={search}
				/>
			</div>
			<div class="cem-font-results" role="listbox" aria-label="Polices disponibles">
				{#if results.length === 0}
					<p class="cem-font-empty">Aucune police trouvée.</p>
				{:else}
					{#each results as font (font.id)}
						<button
							type="button"
							class="cem-font-item"
							class:active={current.id === font.id}
							disabled={Boolean(loadingId)}
							onclick={() => chooseFont(font)}
						>
							<span>{font.name}</span>
							{#if loadingId === font.id}
								<span class="cem-font-status">Téléchargement…</span>
							{:else if current.id === font.id}
								<span class="cem-font-status">Appliquée</span>
							{/if}
						</button>
					{/each}
					{#if totalCount > results.length}
						<p class="cem-font-more">
							{totalCount - results.length} autres polices — affinez la recherche.
						</p>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
</div>
