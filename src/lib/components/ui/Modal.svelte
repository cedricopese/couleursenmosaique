<script>
	import Icon from './Icon.svelte';
	import { fade, fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';

	let {
		open = $bindable(false),
		title = '',
		description = '',
		size = 'md',
		closeOnBackdrop = true,
		onclose = null,
		children,
		footer
	} = $props();

	let dialog;
	let panel;

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) {
			dialog.showModal();
			document.documentElement.style.overflow = 'hidden';
		} else if (!open && dialog.open) {
			dialog.close();
		}
		return () => {
			document.documentElement.style.overflow = '';
		};
	});

	function close() {
		open = false;
		onclose?.();
	}

	function handleBackdrop(event) {
		if (!closeOnBackdrop) return;
		if (event.target === dialog) close();
	}

	const sizes = {
		sm: 'max-w-md',
		md: 'max-w-2xl',
		lg: 'max-w-4xl',
		xl: 'max-w-6xl'
	};
</script>

<dialog
	bind:this={dialog}
	class="modal-root fixed inset-0 z-[150] m-auto h-full max-h-none w-full max-w-none bg-transparent p-0"
	onclose={() => {
		open = false;
		onclose?.();
	}}
	onclick={handleBackdrop}
	onkeydown={(event) => event.key === 'Escape' && close()}
>
	<div class="flex min-h-full items-end justify-center p-3 sm:items-center sm:p-6">
		<div
			bind:this={panel}
			class={[
				'relative w-full overflow-hidden rounded-[1.5rem] bg-white shadow-[0_50px_88px_-28px_rgba(10,0,2,.48)]',
				sizes[size] || sizes.md
			]}
			transition:fly={{ y: 30, duration: 420, easing: cubicOut }}
		>
			{#if title || description}
				<header class="flex items-start justify-between gap-6 border-b border-black/8 px-6 py-5 sm:px-8">
					<div>
						{#if title}<h2 class="text-xl font-medium tracking-tight text-black-950">{title}</h2>{/if}
						{#if description}<p class="mt-1 text-sm text-black-500">{description}</p>{/if}
					</div>
					<button
						type="button"
						class="-mr-2 rounded-full p-2 text-black-400 transition hover:bg-black-50 hover:text-black-900"
						onclick={close}
						aria-label="Fermer"
					>
						<Icon name="x" size={18} />
					</button>
				</header>
			{/if}
			<div class="max-h-[70vh] overflow-y-auto px-6 py-6 sm:px-8">
				{@render children?.()}
			</div>
			{#if footer}
				<footer class="flex flex-wrap items-center justify-end gap-3 border-t border-black/8 px-6 py-4 sm:px-8">
					{@render footer?.()}
				</footer>
			{/if}
		</div>
	</div>
</dialog>

<style>
	.modal-root::backdrop {
		background: rgb(10 0 2 / 0.55);
		backdrop-filter: blur(6px);
	}
	.modal-root[open] {
		animation: modal-in 0.3s ease-out;
	}
	@keyframes modal-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
</style>
