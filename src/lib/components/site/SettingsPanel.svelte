<script>
	import { editor, touch } from '$lib/edit/editor.svelte.js';
	import Icon from '$lib/components/ui/Icon.svelte';

	let tab = $state('identity');

	const identityFields = [
		['logo_line1', 'Logo — ligne 1'],
		['logo_line2', 'Logo — ligne 2'],
		['tagline', 'Accroche'],
		['author_prefix', 'Préfixe auteur (« par »)'],
		['author_name', 'Nom de l’auteure'],
		['author_href', 'Lien de l’auteure'],
		['address_line1', 'Adresse — ligne 1'],
		['address_line2', 'Adresse — ligne 2'],
		['phone_label', 'Libellé téléphone'],
		['phone', 'Téléphone affiché'],
		['phone_href', 'Lien téléphone (tel:)'],
		['email', 'E-mail de contact'],
		['footer_copyright', 'Pied de page — copyright'],
		['footer_activity', 'Pied de page — activité'],
		['footer_address', 'Pied de page — adresse'],
		['footer_phone', 'Pied de page — téléphone']
	];

	const themeFields = [
		['text_color', 'Couleur du texte'],
		['background_color', 'Couleur de fond'],
		['button_bg', 'Fond des boutons'],
		['button_color', 'Texte des boutons'],
		['button_hover_bg', 'Fond des boutons au survol'],
		['logo_hover_color', 'Couleur du logo au survol'],
		['link_underline', 'Soulignement des liens'],
		['radius', 'Arrondi (ex : 12px)']
	];

	const parallaxFields = [
		['parallax_speed_1', 'Objet 1 — vitesse parallaxe'],
		['parallax_speed_2', 'Objet 2 — vitesse parallaxe'],
		['parallax_speed_3', 'Objet 3 — vitesse parallaxe'],
		['parallax_speed_4', 'Objet 4 — vitesse parallaxe']
	];

	function setField(group, key, value) {
		if (!editor.site) return;
		editor.site[group][key] = value;
		touch();
	}

	function addNavItem() {
		editor.site.navigation.push({ label: 'Nouveau lien', href: '/' });
		touch();
	}

	function removeNavItem(index) {
		editor.site.navigation.splice(index, 1);
		touch();
	}

	function moveNavItem(index, direction) {
		const target = index + direction;
		if (target < 0 || target >= editor.site.navigation.length) return;
		const [item] = editor.site.navigation.splice(index, 1);
		editor.site.navigation.splice(target, 0, item);
		touch();
	}
</script>

{#if editor.site}
	<div class="fixed inset-0 z-[10001] flex justify-end bg-black/50 backdrop-blur-sm" data-mosa-chrome>
		<aside class="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-black-500">Édition du site</p>
					<h2 class="!m-0 text-lg font-semibold text-black-900">Réglages</h2>
				</div>
				<button
					type="button"
					class="rounded-full p-2 text-black-600 hover:bg-black/5"
					onclick={() => (editor.settingsOpen = false)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>

			<nav class="flex flex-wrap gap-2 border-b border-black/10 px-5 py-3">
				{#each [['identity', 'Identité'], ['navigation', 'Navigation'], ['theme', 'Thème & parallaxe'], ['reservation', 'Réservation']] as [id, label]}
					<button
						type="button"
						class="rounded-full px-3 py-1.5 text-xs font-medium transition {tab === id
							? 'bg-gray-900 text-white'
							: 'bg-gray-100 text-gray-700 hover:bg-gray-200'}"
						onclick={() => (tab = id)}
					>
						{label}
					</button>
				{/each}
			</nav>

			<div class="flex-1 overflow-y-auto p-5">
				{#if tab === 'identity'}
					<div class="grid gap-4 sm:grid-cols-2">
						{#each identityFields as [key, label]}
							<label class="block {key.startsWith('footer_') ? 'sm:col-span-2' : ''}">
								<span class="mb-1 block text-xs font-medium text-black-700">{label}</span>
								<input
									type="text"
									class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm text-black-900 focus:border-blue-500 focus:outline-none"
									value={editor.site.identity?.[key] ?? ''}
									oninput={(event) => setField('identity', key, event.currentTarget.value)}
								/>
							</label>
						{/each}
					</div>
				{:else if tab === 'navigation'}
					<div class="space-y-3">
						{#each editor.site.navigation || [] as item, index}
							<div class="flex flex-wrap items-center gap-2 rounded-xl border border-black/10 p-3">
								<input
									type="text"
									class="min-w-[130px] flex-1 rounded-lg border border-black/10 px-3 py-2 text-sm"
									placeholder="Libellé"
									value={item.label}
									oninput={(event) => {
										item.label = event.currentTarget.value;
										touch();
									}}
								/>
								<input
									type="text"
									class="min-w-[150px] flex-1 rounded-lg border border-black/10 px-3 py-2 text-sm"
									placeholder="/contact"
									value={item.href}
									oninput={(event) => {
										item.href = event.currentTarget.value;
										touch();
									}}
								/>
								<button
									type="button"
									class="rounded-full bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200 disabled:opacity-40"
									disabled={index === 0}
									onclick={() => moveNavItem(index, -1)}>↑</button
								>
								<button
									type="button"
									class="rounded-full bg-gray-100 px-2 py-1 text-xs hover:bg-gray-200 disabled:opacity-40"
									disabled={index === editor.site.navigation.length - 1}
									onclick={() => moveNavItem(index, 1)}>↓</button
								>
								<button
									type="button"
									class="rounded-full bg-red-50 px-2 py-1 text-xs text-red-700 hover:bg-red-100"
									onclick={() => removeNavItem(index)}>Supprimer</button
								>
							</div>
						{/each}
						<button
							type="button"
							class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
							onclick={addNavItem}
						>
							+ Ajouter un lien
						</button>
					</div>
				{:else if tab === 'theme'}
					<div class="grid gap-4 sm:grid-cols-2">
						{#each themeFields as [key, label]}
							<label class="block">
								<span class="mb-1 block text-xs font-medium text-black-700">{label}</span>
								<div class="flex items-center gap-2">
									<span
										class="h-8 w-8 shrink-0 rounded-lg border border-black/10"
										style="background:{editor.site.theme?.[key] || 'transparent'}"
									></span>
									<input
										type="text"
										class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
										value={editor.site.theme?.[key] ?? ''}
										oninput={(event) => setField('theme', key, event.currentTarget.value)}
									/>
								</div>
							</label>
						{/each}
						<div class="sm:col-span-2">
							<h3 class="!m-0 mb-3 text-sm font-semibold text-black-800">Vitesse de parallaxe des objets</h3>
							<div class="grid gap-4 sm:grid-cols-2">
								{#each parallaxFields as [key, label]}
									<label class="block">
										<span class="mb-1 flex items-center justify-between text-xs font-medium text-black-700">
											{label}
											<span class="text-black-500">{Number(editor.site.theme?.[key] ?? 0).toFixed(2)}</span>
										</span>
										<input
											type="range"
											min="0"
											max="0.8"
											step="0.02"
											class="w-full accent-blue-600"
											value={editor.site.theme?.[key] ?? 0.2}
											oninput={(event) => setField('theme', key, Number(event.currentTarget.value))}
										/>
									</label>
								{/each}
							</div>
						</div>
					</div>
				{:else if tab === 'reservation'}
					<div class="space-y-4">
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Texte d’introduction (page réservation)</span>
							<textarea
								rows="4"
								class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
								value={editor.site.reservation?.intro ?? ''}
								oninput={(event) => setField('reservation', 'intro', event.currentTarget.value)}
							></textarea>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Note (horaires / conditions)</span>
							<textarea
								rows="3"
								class="w-full rounded-lg border border-black/10 px-3 py-2 text-sm"
								value={editor.site.reservation?.note ?? ''}
								oninput={(event) => setField('reservation', 'note', event.currentTarget.value)}
							></textarea>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Nombre maximum de participants par atelier</span>
							<input
								type="number"
								min="1"
								max="20"
								class="w-32 rounded-lg border border-black/10 px-3 py-2 text-sm"
								value={editor.site.reservation?.max_participants ?? 5}
								oninput={(event) =>
									setField('reservation', 'max_participants', Number(event.currentTarget.value) || 5)}
							/>
						</label>
					</div>
				{/if}
			</div>

			<footer class="flex items-center justify-between border-t border-black/10 px-5 py-3">
				<p class="text-xs text-black-500">Les réglages sont enregistrés dans le brouillon puis publiés avec la page.</p>
				<button
					type="button"
					class="rounded-full bg-gray-900 px-4 py-2 text-xs font-medium text-white hover:bg-gray-700"
					onclick={() => (editor.settingsOpen = false)}
				>
					Fermer
				</button>
			</footer>
		</aside>
	</div>
{/if}
