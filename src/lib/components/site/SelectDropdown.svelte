<script>
	import { tick } from 'svelte';
	import Icon from '$lib/components/ui/Icon.svelte';

	let {
		value = $bindable(''),
		options = [],
		placeholder = '',
		id = '',
		name = '',
		invalid = false,
		ariaLabel = ''
	} = $props();

	let open = $state(false);
	let highlightedIndex = $state(-1);
	let dropUp = $state(false);
	let rootEl = $state(null);
	let triggerEl = $state(null);
	let menuEl = $state(null);

	const optionsList = $derived(
		(Array.isArray(options) ? options : []).map((option) =>
			option && typeof option === 'object' && !Array.isArray(option)
				? {
						value: option.value,
						label: option.label ?? String(option.value ?? ''),
						disabled: Boolean(option.disabled)
					}
				: { value: option, label: String(option ?? ''), disabled: false }
		)
	);
	const listId = $derived(`${id || name || 'cem-dropdown'}-menu`);
	const enabledIndexes = $derived(
		optionsList.map((option, index) => (option.disabled ? -1 : index)).filter((index) => index >= 0)
	);
	const selectedOption = $derived(
		optionsList.find((option) => sameValue(option.value, value)) || null
	);
	const empty = $derived(!selectedOption);
	const menuLabel = $derived(ariaLabel || placeholder || 'Options');

	function sameValue(a, b) {
		return a === b || String(a ?? '') === String(b ?? '');
	}

	function indexOfValue() {
		return optionsList.findIndex((option) => !option.disabled && sameValue(option.value, value));
	}

	function updatePlacement() {
		if (!triggerEl || !menuEl) return;
		const rect = triggerEl.getBoundingClientRect();
		const menuHeight = Math.min(menuEl.scrollHeight || 0, 260) + 12;
		const spaceBelow = window.innerHeight - rect.bottom;
		const spaceAbove = rect.top;
		dropUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;
	}

	function scrollHighlightedIntoView() {
		if (!menuEl || highlightedIndex < 0) return;
		const option = menuEl.querySelectorAll('.cem-dropdown-option')[highlightedIndex];
		option?.scrollIntoView?.({ block: 'nearest' });
	}

	async function openMenu(direction = 0) {
		if (open || !enabledIndexes.length) return;
		const selected = indexOfValue();
		const first = enabledIndexes[0];
		const last = enabledIndexes[enabledIndexes.length - 1];
		if (selected >= 0) highlightedIndex = selected;
		else if (direction < 0) highlightedIndex = last;
		else highlightedIndex = first;
		open = true;
		await tick();
		updatePlacement();
		scrollHighlightedIntoView();
	}

	function closeMenu(restoreFocus = false) {
		if (!open) return;
		open = false;
		highlightedIndex = -1;
		dropUp = false;
		if (restoreFocus) triggerEl?.focus?.();
	}

	function toggleMenu() {
		if (open) closeMenu(false);
		else void openMenu();
	}

	function moveHighlight(step) {
		const indexes = enabledIndexes;
		if (!indexes.length) return;
		const position = indexes.indexOf(highlightedIndex);
		let next;
		if (position === -1) next = step > 0 ? 0 : indexes.length - 1;
		else next = (position + step + indexes.length) % indexes.length;
		highlightedIndex = indexes[next];
		scrollHighlightedIntoView();
	}

	function selectOption(option) {
		if (!option || option.disabled) return;
		value = option.value;
		closeMenu(false);
	}

	function onTriggerKeydown(event) {
		const key = event.key;
		if (key === 'ArrowDown' || key === 'ArrowUp') {
			event.preventDefault();
			if (!open) void openMenu(key === 'ArrowUp' ? -1 : 1);
			else moveHighlight(key === 'ArrowUp' ? -1 : 1);
			return;
		}
		if (key === 'Home' || key === 'End') {
			if (!open) return;
			event.preventDefault();
			if (enabledIndexes.length) {
				highlightedIndex = key === 'Home' ? enabledIndexes[0] : enabledIndexes[enabledIndexes.length - 1];
				scrollHighlightedIntoView();
			}
			return;
		}
		if (key === 'Enter' || key === ' ') {
			event.preventDefault();
			if (open) {
				const option = optionsList[highlightedIndex];
				if (option && !option.disabled) selectOption(option);
			} else {
				void openMenu();
			}
			return;
		}
		if (key === 'Escape') {
			if (open) {
				event.preventDefault();
				closeMenu(true);
			}
			return;
		}
		if (key === 'Tab' && open) closeMenu(false);
	}

	$effect(() => {
		if (typeof window === 'undefined' || !open) return;
		const onPointerDown = (event) => {
			const target = event.target;
			if (rootEl && target instanceof Node && rootEl.contains(target)) return;
			closeMenu(false);
		};
		const onKeyDown = (event) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				closeMenu(true);
			}
		};
		const onResize = () => closeMenu(false);
		window.addEventListener('pointerdown', onPointerDown, true);
		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('resize', onResize);
		return () => {
			window.removeEventListener('pointerdown', onPointerDown, true);
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('resize', onResize);
		};
	});
</script>

<div
	class="cem-dropdown"
	class:is-open={open}
	class:is-empty={empty}
	class:is-invalid={invalid}
	class:is-drop-up={dropUp}
	bind:this={rootEl}
>
	<input type="hidden" {name} value={value ?? ''} />
	<button
		bind:this={triggerEl}
		{id}
		type="button"
		class="cem-dropdown-trigger"
		class:wpcf7-not-valid={invalid}
		aria-label={ariaLabel || undefined}
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-controls={listId}
		onclick={toggleMenu}
		onkeydown={onTriggerKeydown}
	>
		<span class="cem-dropdown-value">{selectedOption ? selectedOption.label : placeholder}</span>
		<span class="cem-dropdown-arrow" aria-hidden="true">
			<Icon name="chevron-down" size={16} stroke={1.8} />
		</span>
	</button>
	{#if open}
		<ul
			bind:this={menuEl}
			class="cem-dropdown-menu"
			id={listId}
			role="listbox"
			tabindex="-1"
			aria-label={menuLabel}
		>
			{#each optionsList as option, index (index)}
				{@const selected = sameValue(option.value, value)}
				<li
					role="option"
					class="cem-dropdown-option"
					class:is-selected={selected}
					class:is-highlighted={highlightedIndex === index}
					class:is-disabled={option.disabled}
					aria-selected={selected}
					aria-disabled={option.disabled ? 'true' : undefined}
					onpointerdown={(event) => event.preventDefault()}
					onpointerenter={() => {
						if (!option.disabled) highlightedIndex = index;
					}}
					onclick={() => selectOption(option)}
					onkeydown={(event) => {
						if (event.key === 'Enter' || event.key === ' ') {
							event.preventDefault();
							selectOption(option);
						}
					}}
				>
					{option.label}
				</li>
			{/each}
		</ul>
	{/if}
</div>
