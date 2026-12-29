<script>
	import Icon from '$lib/components/ui/AdminIcon.svelte';

	let {
		item = null,
		analyzing = false,
		validating = false,
		compact = false,
		onanalyze = null,
		onvalidaterefusal = null,
		onvalidatereschedule = null
	} = $props();

	const OUTCOMES = {
		auto_confirmed: {
			label: 'IA : confirmée automatiquement',
			cls: 'border-emerald-200 bg-emerald-50 text-emerald-800'
		},
		reschedule_sent: {
			label: 'IA : autre date proposée',
			cls: 'border-amber-200 bg-amber-50 text-amber-800'
		},
		refusal_pending: {
			label: 'IA : refus proposé — à valider',
			cls: 'border-red-200 bg-red-50 text-red-800'
		},
		refused: {
			label: 'IA : refus validé',
			cls: 'border-gray-200 bg-gray-100 text-gray-700'
		},
		proposed: {
			label: 'IA : proposition à valider',
			cls: 'border-blue-200 bg-blue-50 text-blue-800'
		},
		error: {
			label: 'IA : erreur d’analyse',
			cls: 'border-red-200 bg-red-50 text-red-800'
		}
	};

	const info = $derived(OUTCOMES[item?.ai_outcome || ''] || null);
	const showBlock = $derived(Boolean(item?.ai_outcome || item?.status === 'pending'));
	const canValidateRefusal = $derived(
		item?.status === 'pending' && item?.ai_outcome === 'refusal_pending'
	);
	const canValidateReschedule = $derived(
		item?.status === 'pending' &&
			item?.ai_decision === 'reschedule' &&
			item?.ai_outcome === 'proposed'
	);
	const motif = $derived(String(item?.ai_message || '').trim());
	const reason = $derived(String(item?.ai_reason || '').trim());
</script>

{#if showBlock}
	<div
		class="rounded-xl border border-black/10 bg-black-50/50 {compact ? 'p-2.5' : 'mt-2 p-2.5'} text-[0.68rem] leading-4 text-black-600"
	>
		<div class="flex flex-wrap items-center gap-1.5">
			{#if info}
				<span class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold {info.cls}">
					<Icon name="sparkles" size={11} /> {info.label}
				</span>
			{:else if item?.status === 'pending'}
				<span class="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white px-2 py-0.5 text-[0.62rem] font-medium text-black-500">
					Pas encore analysée
				</span>
			{/if}
			{#if item?.ai_model && item?.ai_outcome}
				<span class="text-[0.62rem] text-black-400">{item.ai_model}</span>
			{/if}
		</div>

		{#if reason}
			<p class="mt-1.5 whitespace-pre-line text-black-600">{reason}</p>
		{/if}
		{#if motif && motif !== reason && ['reschedule_sent', 'refusal_pending', 'proposed'].includes(item?.ai_outcome)}
			<p class="mt-1 whitespace-pre-line text-black-500">
				<span class="font-medium text-black-600">Message au client :</span> {motif}
			</p>
		{/if}

		{#if item?.status === 'pending'}
			<div class="mt-2 flex flex-wrap items-center gap-1.5">
				{#if canValidateRefusal}
					<button
						type="button"
						class="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[0.65rem] font-medium text-white hover:bg-red-700 disabled:opacity-50"
						style="background-color:#dc2626;color:#fff"
						disabled={validating || analyzing}
						onclick={() => onvalidaterefusal?.(item)}
					>
						<Icon name="check" size={12} /> {validating ? 'Validation…' : 'Valider le refus'}
					</button>
				{/if}
				{#if canValidateReschedule}
					<button
						type="button"
						class="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2.5 py-1 text-[0.65rem] font-medium text-white hover:bg-amber-700 disabled:opacity-50"
						style="background-color:#d97706;color:#fff"
						disabled={validating || analyzing}
						onclick={() => onvalidatereschedule?.(item)}
					>
						<Icon name="send" size={12} /> {validating ? 'Envoi…' : 'Envoyer l’invitation'}
					</button>
				{/if}
				<button
					type="button"
					class="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[0.65rem] font-medium text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50 disabled:opacity-50"
					disabled={analyzing || validating}
					onclick={() => onanalyze?.(item)}
				>
					<Icon name="sparkles" size={12} />
					{analyzing ? 'Analyse…' : item?.ai_outcome ? 'Réanalyser' : 'Analyser avec l’IA'}
				</button>
			</div>
		{/if}
	</div>
{/if}
