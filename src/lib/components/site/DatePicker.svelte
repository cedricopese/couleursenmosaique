<script>
	import { tick } from 'svelte';
	import Icon from '$lib/components/ui/Icon.svelte';

	let {
		value = $bindable(''),
		min = '',
		id = '',
		name = 'date',
		invalid = false,
		ariaLabel = 'Date souhaitée'
	} = $props();

	const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
	const MONTHS = [
		'janvier',
		'février',
		'mars',
		'avril',
		'mai',
		'juin',
		'juillet',
		'août',
		'septembre',
		'octobre',
		'novembre',
		'décembre'
	];

	let open = $state(false);
	let pickerEl = $state(null);
	let popoverEl = $state(null);
	let viewYear = $state(new Date().getFullYear());
	let viewMonth = $state(new Date().getMonth());

	function pad(value) {
		return String(value).padStart(2, '0');
	}

	function toYmd(date) {
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
	}

	function todayYmd() {
		return toYmd(new Date());
	}

	function parseYmd(input) {
		const str = String(input || '').trim();
		const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
		if (!match) return null;
		const year = Number(match[1]);
		const month = Number(match[2]);
		const day = Number(match[3]);
		const date = new Date(year, month - 1, day);
		if (
			date.getFullYear() !== year ||
			date.getMonth() !== month - 1 ||
			date.getDate() !== day
		) {
			return null;
		}
		return { year, month, day };
	}

	const parsedValue = $derived(parseYmd(value));
	const displayValue = $derived(
		parsedValue
			? `${pad(parsedValue.day)}/${pad(parsedValue.month)}/${parsedValue.year}`
			: ''
	);
	const monthLabel = $derived(`${MONTHS[viewMonth]} ${viewYear}`);
	const today = $derived(todayYmd());

	const cells = $derived.by(() => {
		const first = new Date(viewYear, viewMonth, 1);
		const startOffset = (first.getDay() + 6) % 7;
		const start = new Date(viewYear, viewMonth, 1 - startOffset);
		return Array.from({ length: 42 }, (_, index) => {
			const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
			const ymd = toYmd(date);
			return {
				ymd,
				day: date.getDate(),
				inMonth: date.getMonth() === viewMonth,
				disabled: Boolean(min && ymd < min),
				selected: value === ymd,
				today: ymd === today
			};
		});
	});

	function openPicker(event) {
		event?.preventDefault?.();
		if (open) return;
		const base = parsedValue || parseYmd(min) || parseYmd(today) || {
			year: viewYear,
			month: viewMonth + 1
		};
		viewYear = base.year;
		viewMonth = base.month - 1;
		open = true;
		tick().then(() => popoverEl?.focus?.());
	}

	function closePicker() {
		open = false;
	}

	function moveMonth(delta) {
		const next = new Date(viewYear, viewMonth + delta, 1);
		viewYear = next.getFullYear();
		viewMonth = next.getMonth();
	}

	function selectDay(cell) {
		if (cell.disabled) return;
		value = cell.ymd;
		closePicker();
	}

	function clearValue() {
		value = '';
		closePicker();
	}

	$effect(() => {
		if (typeof window === 'undefined' || !open) return;
		const onPointerDown = (event) => {
			const target = event.target;
			if (pickerEl && target instanceof Node && pickerEl.contains(target)) return;
			closePicker();
		};
		const onKeyDown = (event) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				closePicker();
			}
		};
		window.addEventListener('pointerdown', onPointerDown, true);
		window.addEventListener('keydown', onKeyDown);
		return () => {
			window.removeEventListener('pointerdown', onPointerDown, true);
			window.removeEventListener('keydown', onKeyDown);
		};
	});
</script>

<div class="cem-date-picker" class:is-open={open} class:is-invalid={invalid} bind:this={pickerEl}>
	<input type="hidden" {name} value={value} />
	<input
		{id}
		class="cem-date-input"
		class:wpcf7-not-valid={invalid}
		type="text"
		readonly
		value={displayValue}
		placeholder="jj/mm/aaaa"
		autocomplete="off"
		role="combobox"
		aria-label={ariaLabel}
		aria-haspopup="dialog"
		aria-expanded={open}
		onfocus={openPicker}
		onclick={openPicker}
		onkeydown={(event) => {
			if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
				event.preventDefault();
				openPicker(event);
			}
		}}
	/>
	<button
		type="button"
		class="cem-date-toggle"
		data-no-link-fx
		aria-label="Ouvrir le calendrier"
		tabindex="-1"
		onclick={openPicker}
	>
		<Icon name="calendar" size={18} stroke={1.7} />
	</button>

	{#if open}
		<div
			class="cem-date-popover"
			role="dialog"
			aria-label="Choisir une date"
			tabindex="-1"
			bind:this={popoverEl}
		>
			<div class="cem-date-head">
				<button
					type="button"
					class="cem-date-nav"
					aria-label="Mois précédent"
					onclick={() => moveMonth(-1)}
				>
					<Icon name="chevron-left" size={16} stroke={1.8} />
				</button>
				<span class="cem-date-month" aria-live="polite">{monthLabel}</span>
				<button
					type="button"
					class="cem-date-nav"
					aria-label="Mois suivant"
					onclick={() => moveMonth(1)}
				>
					<Icon name="chevron-right" size={16} stroke={1.8} />
				</button>
			</div>
			<div class="cem-date-weekdays" aria-hidden="true">
				{#each WEEKDAYS as day, index (index)}
					<span>{day}</span>
				{/each}
			</div>
			<div class="cem-date-grid" role="grid">
				{#each cells as cell (cell.ymd)}
					<button
						type="button"
						class="cem-date-day"
						class:is-outside={!cell.inMonth}
						class:is-selected={cell.selected}
						class:is-today={cell.today}
						disabled={cell.disabled}
						aria-label={cell.ymd}
						aria-pressed={cell.selected}
						onclick={() => selectDay(cell)}
					>
						{cell.day}
					</button>
				{/each}
			</div>
			<div class="cem-date-foot">
				{#if value}
					<button type="button" class="cem-date-foot-btn" onclick={clearValue}>Effacer</button>
				{/if}
				<button type="button" class="cem-date-foot-btn" onclick={closePicker}>Fermer</button>
			</div>
		</div>
	{/if}
</div>
