<script>
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import gsap from 'gsap';
	import { onRollyChange } from '$lib/scroll/rolly-store.js';
	import { editor } from '$lib/edit/editor.svelte.js';
	import EditableText from './EditableText.svelte';

	let { site, user = null } = $props();

	let headerEl;
	const currentSite = $derived(editor.active && editor.site ? editor.site : site);
	const identity = $derived(currentSite.identity || {});
	const navigation = $derived(currentSite.navigation || []);

	function updateHeaderOffset(state = null) {
		if (!headerEl || !browser) return;
		const desktop = window.matchMedia('(min-width: 1024px) and (min-height: 768px)').matches;
		if (desktop && state) {
			headerEl.style.transform = `translate3d(0, ${Number(state.current || 0)}px, 0)`;
		} else if (desktop) {
			headerEl.style.transform = 'translate3d(0, 0, 0)';
		} else {
			headerEl.style.transform = '';
		}
	}

	onMount(() => {
		const unsub = onRollyChange((state) => updateHeaderOffset(state));
		const onResize = () => updateHeaderOffset(null);
		window.addEventListener('resize', onResize);

		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (!reduce && headerEl) {
			const tween = gsap.fromTo(
				headerEl.querySelectorAll('.site-logo, .site-description, .site-address, .site-phone, .site-menu > li'),
				{ y: 22, opacity: 0 },
				{ y: 0, opacity: 1, duration: 0.75, stagger: 0.08, ease: 'power3.out', clearProps: 'transform,opacity' }
			);
			return () => {
				tween.kill();
				unsub?.();
				window.removeEventListener('resize', onResize);
			};
		}

		return () => {
			unsub?.();
			window.removeEventListener('resize', onResize);
		};
	});

	function updateIdentity(key, value) {
		if (editor.active && editor.site) editor.site.identity[key] = value;
	}

	function updateNavLabel(index, value) {
		if (editor.active && editor.site) editor.site.navigation[index].label = value;
	}
</script>

<header bind:this={headerEl}>
	<div class="site-branding">
		<div class="site-logo">
			{#if editor.active}
				<EditableText
					as="span"
					value={identity.logo_line1}
					placeholder="Ligne 1"
					oninput={(v) => updateIdentity('logo_line1', v)}
				/><br />
				<EditableText
					as="span"
					value={identity.logo_line2}
					placeholder="Ligne 2"
					oninput={(v) => updateIdentity('logo_line2', v)}
				/>
			{:else}
				{identity.logo_line1}<br />{identity.logo_line2}
			{/if}
		</div>
		<div class="site-infos">
			<p class="site-description">
				<span>
					{#if editor.active}
						<EditableText
							as="span"
							value={identity.tagline}
							placeholder="Accroche"
							oninput={(v) => updateIdentity('tagline', v)}
						/>
					{:else}
						{identity.tagline}
					{/if}
				</span>
				<span class="site-author">
					{#if editor.active}
						<EditableText
							as="span"
							value={identity.author_prefix}
							placeholder="par"
							oninput={(v) => updateIdentity('author_prefix', v)}
						/>
					{:else}
						{identity.author_prefix}
					{/if}
					{' '}
					<a href={identity.author_href || '/florence-sagnard'}>
						{#if editor.active}
							<EditableText
								as="span"
								value={identity.author_name}
								placeholder="Nom"
								oninput={(v) => updateIdentity('author_name', v)}
							/>
						{:else}
							{identity.author_name}
						{/if}
					</a>
				</span>
			</p>
			<p class="site-address">
				{#if editor.active}
					<EditableText
						as="span"
						value={identity.address_line1}
						placeholder="Adresse"
						oninput={(v) => updateIdentity('address_line1', v)}
					/><br />
					<EditableText
						as="span"
						value={identity.address_line2}
						placeholder="Code postal, ville"
						oninput={(v) => updateIdentity('address_line2', v)}
					/>
				{:else}
					{identity.address_line1}<br />{identity.address_line2}
				{/if}
			</p>
			<p class="site-phone">
				{#if editor.active}
					<EditableText
						as="span"
						value={identity.phone_label}
						placeholder="Libellé"
						oninput={(v) => updateIdentity('phone_label', v)}
					/><br />
					<EditableText
						as="span"
						value={identity.phone}
						placeholder="Téléphone"
						oninput={(v) => updateIdentity('phone', v)}
					/>
				{:else}
					{identity.phone_label}<br />{identity.phone}
				{/if}
			</p>
		</div>
	</div>
	<ul class="site-menu">
		{#each navigation as item, index (index)}
			<li>
				{#if editor.active}
					<a
						href={item.href}
						onclick={(event) => {
							if (editor.active) event.preventDefault();
						}}
					>
						<EditableText
							as="span"
							value={item.label}
							placeholder="Lien"
							oninput={(v) => updateNavLabel(index, v)}
						/>
					</a>
				{:else}
					<a href={item.href}>{item.label}</a>
				{/if}
			</li>
		{/each}
	</ul>
</header>
