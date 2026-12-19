<script>
	let { items = [], blockId = 'faq' } = $props();

	// Premier élément ouvert par défaut. Chaque question s'ouvre/se referme
	// indépendamment : ouvrir une réponse ne referme pas les autres et ne décale
	// donc jamais la question cliquée ni le reste de la FAQ.
	let openItems = $state({ 0: true });

	function toggle(index) {
		openItems = { ...openItems, [index]: !openItems[index] };
	}
</script>

<div class="cem-faq-accordion">
	{#each items || [] as item, index (index)}
		{@const open = Boolean(openItems[index])}
		<div class="cem-faq-item" class:is-open={open}>
			<div class="cem-faq-heading">
				<button
					type="button"
					class="cem-faq-question"
					id={`${blockId}-q-${index}`}
					aria-expanded={open}
					aria-controls={`${blockId}-a-${index}`}
					onclick={() => toggle(index)}
				>
					<span class="cem-faq-question-text">{item.question}</span>
					<span class="cem-faq-icon" aria-hidden="true">
						<svg
							viewBox="0 0 24 24"
							width="18"
							height="18"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M6 9l6 6 6-6" />
						</svg>
					</span>
				</button>
			</div>
			<div
				class="cem-faq-panel"
				id={`${blockId}-a-${index}`}
				role="region"
				aria-labelledby={`${blockId}-q-${index}`}
			>
				<div class="cem-faq-panel-inner">
					<p class="cem-faq-answer">{item.answer}</p>
				</div>
			</div>
		</div>
	{/each}
</div>
