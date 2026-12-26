<script>
	import { onMount, onDestroy } from 'svelte';

	let {
		rows = [],
		columns = [],
		selectedIds = $bindable([]),
		onrowclick = null,
		onselectionchange = null,
		paginationSize = 10,
		placeholder = 'Aucune donnée',
		showSelectAll = true,
		activeRowId = null
	} = $props();

	let container = $state(null);
	let table = $state(null);
	let built = $state(false);
	let destroyed = false;
	let lastRows = null;
	let changeHandler = null;
	let clickHandler = null;

	function escapeAttr(value) {
		return String(value ?? '')
			.replace(/&/g, '&amp;')
			.replace(/"/g, '&quot;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;');
	}

	function isSelected(id) {
		return Array.isArray(selectedIds) && selectedIds.includes(id);
	}

	function selectionFormatter(cell) {
		const id = cell.getData()?.id;
		if (!id) return '';
		return `<input type="checkbox" class="cem-tab-check" data-id="${escapeAttr(id)}" ${isSelected(id) ? 'checked' : ''} aria-label="Sélectionner la ligne" />`;
	}

	function selectionTitleFormatter() {
		if (!showSelectAll) return '';
		return '<input type="checkbox" class="cem-tab-check-all" aria-label="Tout sélectionner" />';
	}

	function syncActiveRow() {
		if (!table) return;
		for (const row of table.getRows()) {
			const element = row.getElement();
			if (!(element instanceof HTMLElement)) continue;
			element.classList.toggle(
				'is-active-account',
				Boolean(activeRowId) && row.getData()?.id === activeRowId
			);
		}
	}

	function syncHeaderCheckbox() {
		if (!container || !table) return;
		const header = container.querySelector('.cem-tab-check-all');
		if (!(header instanceof HTMLInputElement)) return;
		const activeIds = table.getRows('active').map((row) => row.getData()?.id).filter(Boolean);
		const selected = activeIds.filter((id) => isSelected(id));
		header.checked = activeIds.length > 0 && selected.length === activeIds.length;
		header.indeterminate = selected.length > 0 && selected.length < activeIds.length;
	}

	function syncCheckboxes() {
		if (!container) return;
		for (const input of container.querySelectorAll('.cem-tab-check')) {
			if (!(input instanceof HTMLInputElement)) continue;
			input.checked = isSelected(input.dataset.id || '');
		}
		syncHeaderCheckbox();
	}

	function emitSelection() {
		onselectionchange?.(Array.isArray(selectedIds) ? [...selectedIds] : []);
	}

	onMount(() => {
		destroyed = false;
		(async () => {
			try {
				const mod = await import('tabulator-tables');
				if (destroyed || !container) return;
				const Tabulator = mod.TabulatorFull || mod.default;
				const selectCol = columns.find((col) => col.field === '_select');
				const resolvedColumns = columns.map((col) => {
					if (col.field === '_select') {
						return {
							...col,
							formatter: selectionFormatter,
							titleFormatter: selectionTitleFormatter
						};
					}
					return col;
				});
				if (!selectCol) {
					resolvedColumns.unshift({
						title: '',
						field: '_select',
						formatter: selectionFormatter,
						titleFormatter: selectionTitleFormatter,
						hozAlign: 'center',
						headerSort: false,
						width: 44,
						minWidth: 44,
						resizable: false
					});
				}
				table = new Tabulator(container, {
					data: Array.isArray(rows) ? rows : [],
					index: 'id',
					columns: resolvedColumns,
					layout: 'fitDataFill',
					movableColumns: true,
					pagination: true,
					paginationMode: 'local',
					paginationSize,
					paginationSizeSelector: [10, 25, 50, 100],
					paginationCounter: 'rows',
					placeholder,
					headerFilterLiveFilterDelay: 200,
					locale: 'fr',
					langs: {
						fr: {
							groups: { item: 'élément', items: 'éléments' },
							columns: {},
							data: { loading: 'Chargement…', error: 'Erreur' },
							pagination: {
								page_size: 'Par page',
								page_title: 'Page',
								first: 'Premier',
								first_title: 'Première page',
								last: 'Dernier',
								last_title: 'Dernière page',
								prev: 'Précédent',
								prev_title: 'Page précédente',
								next: 'Suivant',
								next_title: 'Page suivante',
								all: 'Tout',
								counter: {
									showing: 'Affichage',
									of: 'sur',
									rows: 'lignes',
									pages: 'pages'
								}
							},
							headerFilters: { default: 'Filtrer…', columns: {} }
						}
					},
					dataFiltered: () => {
						syncCheckboxes();
						syncActiveRow();
					},
					pageLoaded: () => {
						syncCheckboxes();
						syncActiveRow();
					},
					dataSorted: () => {
						syncCheckboxes();
						syncActiveRow();
					},
					renderComplete: () => {
						syncCheckboxes();
						syncActiveRow();
					}
				});
				lastRows = rows;
				built = true;

				changeHandler = (event) => {
					const target = event.target;
					if (!(target instanceof HTMLInputElement)) return;
					if (target.classList.contains('cem-tab-check')) {
						event.stopPropagation();
						const id = target.dataset.id || '';
						if (!id) return;
						const next = new Set(Array.isArray(selectedIds) ? selectedIds : []);
						if (target.checked) next.add(id);
						else next.delete(id);
						selectedIds = Array.from(next);
						emitSelection();
						syncCheckboxes();
					} else if (target.classList.contains('cem-tab-check-all')) {
						event.stopPropagation();
						const activeIds = table
							? table.getRows('active').map((row) => row.getData()?.id).filter(Boolean)
							: [];
						const next = new Set(Array.isArray(selectedIds) ? selectedIds : []);
						if (target.checked) activeIds.forEach((id) => next.add(id));
						else activeIds.forEach((id) => next.delete(id));
						selectedIds = Array.from(next);
						emitSelection();
						syncCheckboxes();
					}
				};
				container.addEventListener('change', changeHandler);
				clickHandler = (event) => {
					const target = event.target;
					if (!(target instanceof Element)) return;
					if (
						target.closest(
							'input, button, a, select, textarea, label, .tabulator-header, .tabulator-footer, .tabulator-col-resize-handle, .tabulator-row-handle'
						)
					) {
						return;
					}
					const rowEl = target.closest('.tabulator-row');
					if (!rowEl || !table) return;
					const row = table.getRows().find((item) => item.getElement() === rowEl);
					if (row) onrowclick?.(row.getData());
				};
				container.addEventListener('click', clickHandler);
				setTimeout(() => {
					syncCheckboxes();
					syncActiveRow();
				}, 0);
			} catch (error) {
				console.error('[admin] chargement Tabulator impossible :', error);
			}
		})();
	});

	$effect(() => {
		if (!table || !built) return;
		const nextRows = Array.isArray(rows) ? rows : [];
		if (nextRows === lastRows) return;
		lastRows = nextRows;
		const validIds = new Set(nextRows.map((row) => row?.id).filter(Boolean));
		if (Array.isArray(selectedIds)) {
			const kept = selectedIds.filter((id) => validIds.has(id));
			if (kept.length !== selectedIds.length) {
				selectedIds = kept;
				emitSelection();
			}
		}
		table
			.replaceData(nextRows)
			.then(() => {
				setTimeout(() => {
					syncCheckboxes();
					syncActiveRow();
				}, 0);
			})
			.catch(() => {});
	});

	$effect(() => {
		// Toute modification de la sélection (interne ou depuis le parent) met à
		// jour les cases à cocher et la case d'en-tête.
		void (Array.isArray(selectedIds) ? selectedIds.join('|') : '');
		if (!table || !built) return;
		syncCheckboxes();
	});

	$effect(() => {
		void activeRowId;
		if (!table || !built) return;
		syncActiveRow();
	});

	onDestroy(() => {
		destroyed = true;
		if (container && changeHandler) container.removeEventListener('change', changeHandler);
		if (container && clickHandler) container.removeEventListener('click', clickHandler);
		try {
			table?.destroy();
		} catch {
			// table déjà détruite
		}
		table = null;
	});
</script>

<div class="cem-admin-tabulator" bind:this={container}></div>
