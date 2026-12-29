<script>
	import Icon from '$lib/components/ui/AdminIcon.svelte';

	let {
		items = [],
		selectedIds = $bindable([]),
		page = $bindable(1),
		pageSize = $bindable(10),
		categoryLabel = 'Cours',
		emptyText = 'Aucun élément à afficher.',
		onopen = null,
		ondelete = null
	} = $props();

	const total = $derived(Array.isArray(items) ? items.length : 0);
	const totalPages = $derived(Math.max(1, Math.ceil(total / Math.max(1, Number(pageSize) || 10))));
	const currentPage = $derived(Math.min(Math.max(1, Number(page) || 1), totalPages));
	const startIndex = $derived((currentPage - 1) * Math.max(1, Number(pageSize) || 10));
	const pageItems = $derived((items || []).slice(startIndex, startIndex + Math.max(1, Number(pageSize) || 10)));
	const pageIds = $derived(pageItems.map((item) => item.id));
	const allPageSelected = $derived(
		pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id))
	);
	const somePageSelected = $derived(pageIds.some((id) => selectedIds.includes(id)));

	$effect(() => {
		if (Number(page) !== currentPage) page = currentPage;
	});

	function setIndeterminate(node, value) {
		node.indeterminate = Boolean(value);
	}

	function toggleRow(id, checked) {
		const set = new Set(selectedIds || []);
		if (checked) set.add(id);
		else set.delete(id);
		selectedIds = Array.from(set);
	}

	function togglePage(checked) {
		const set = new Set(selectedIds || []);
		for (const id of pageIds) {
			if (checked) set.add(id);
			else set.delete(id);
		}
		selectedIds = Array.from(set);
	}

	function goPage(next) {
		page = Math.min(Math.max(1, next), totalPages);
	}

	function handleRowKey(event, row) {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onopen?.(row);
		}
	}
</script>

{#if total === 0}
	<div class="cem-admin-mailbox-empty">{emptyText}</div>
{:else}
	<div class="cem-admin-mailbox">
		<div class="cem-admin-mailbox-scroll">
			<table class="cem-admin-mailbox-table">
				<thead>
					<tr>
						<th class="cem-admin-mailbox-check">
							<input
								type="checkbox"
								checked={allPageSelected}
								use:setIndeterminate={somePageSelected && !allPageSelected}
								onchange={(event) => togglePage(event.currentTarget.checked)}
								aria-label="Tout sélectionner sur cette page"
							/>
						</th>
						<th>Expéditeur</th>
						<th>{categoryLabel}</th>
						<th>Message</th>
						<th>Statut</th>
						<th class="cem-admin-mailbox-date-col">Reçu le / Actions</th>
					</tr>
				</thead>
				<tbody>
					{#each pageItems as row (row.id)}
						<tr
							class="cem-admin-mailbox-row"
							tabindex="0"
							onclick={() => onopen?.(row)}
							onkeydown={(event) => handleRowKey(event, row)}
						>
							<td class="cem-admin-mailbox-check" onclick={(event) => event.stopPropagation()}>
								<input
									type="checkbox"
									checked={selectedIds.includes(row.id)}
									onchange={(event) => toggleRow(row.id, event.currentTarget.checked)}
									aria-label={`Sélectionner ${row.sender || 'la ligne'}`}
								/>
							</td>
							<td class="cem-admin-mailbox-sender">{row.sender || '—'}</td>
							<td class="cem-admin-mailbox-category">{row.category || '—'}</td>
							<td class="cem-admin-mailbox-message">
								<span class="cem-admin-mailbox-line" title={row.message || ''}>{row.message || '—'}</span>
							</td>
							<td>
								<span class="cem-admin-pill {row.statusClass || ''}">{row.statusLabel || '—'}</span>
							</td>
							<td class="cem-admin-mailbox-date-col">
								<div class="cem-admin-mailbox-meta">
									<span class="cem-admin-mailbox-date">{row.dateLabel || '—'}</span>
									<div class="cem-admin-row-actions">
										<button
											type="button"
											title="Ouvrir la fiche"
											aria-label="Ouvrir la fiche"
											onclick={(event) => {
												event.stopPropagation();
												onopen?.(row);
											}}
										>
											<Icon name="eye" size={14} />
										</button>
										<button
											type="button"
											title="Supprimer"
											aria-label="Supprimer"
											class="is-danger"
											onclick={(event) => {
												event.stopPropagation();
												ondelete?.(row);
											}}
										>
											<Icon name="trash" size={14} />
										</button>
									</div>
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<div class="cem-admin-pagination">
			<p class="cem-admin-pagination-info">
				{startIndex + 1}–{Math.min(startIndex + pageItems.length, total)} sur {total}
			</p>
			<div class="cem-admin-pagination-controls">
				<label class="cem-admin-pagination-size">
					<span>Par page</span>
					<select bind:value={pageSize} aria-label="Nombre de lignes par page">
						<option value={10}>10</option>
						<option value={25}>25</option>
						<option value={50}>50</option>
					</select>
				</label>
				<button
					type="button"
					class="cem-admin-page-btn"
					disabled={currentPage <= 1}
					onclick={() => goPage(currentPage - 1)}
					aria-label="Page précédente"
				>
					<Icon name="chevron-left" size={15} />
				</button>
				<span class="cem-admin-page-current">Page {currentPage} / {totalPages}</span>
				<button
					type="button"
					class="cem-admin-page-btn"
					disabled={currentPage >= totalPages}
					onclick={() => goPage(currentPage + 1)}
					aria-label="Page suivante"
				>
					<Icon name="chevron-right" size={15} />
				</button>
			</div>
		</div>
	</div>
{/if}
