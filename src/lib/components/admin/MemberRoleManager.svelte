<script>
	import { MEMBER_ROLES, normalizeMemberRoles } from '$lib/member-roles.js';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { formatDateTime } from '$lib/utils.js';
	import Icon from '$lib/components/ui/Icon.svelte';

	let { accounts = [], onupdate = null } = $props();

	let search = $state('');
	let drafts = $state({});
	let savingId = $state('');

	const list = $derived([...(accounts || [])]);

	const filtered = $derived.by(() => {
		const query = search.trim().toLowerCase();
		if (!query) return list;
		return list.filter((member) =>
			[
				member.first_name,
				member.last_name,
				member.email,
				member.phone,
				member.address_line1,
				member.city,
				member.postal_code
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	function rolesOf(member) {
		return normalizeMemberRoles(drafts[member.id] ?? member.roles, ['client']);
	}

	function toggleRole(member, roleId) {
		const current = new Set(rolesOf(member));
		if (current.has(roleId)) current.delete(roleId);
		else current.add(roleId);
		if (!current.size) current.add('client');
		drafts = { ...drafts, [member.id]: Array.from(current) };
	}

	async function saveRoles(member) {
		const roles = rolesOf(member);
		savingId = member.id;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: member.id, roles })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Enregistrement impossible.');
			const next = { ...drafts };
			delete next[member.id];
			drafts = next;
			notify.success(`Rôles mis à jour pour ${member.email}.`);
			onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Enregistrement impossible.');
		} finally {
			savingId = '';
		}
	}

	function isDirty(member) {
		if (!(member.id in drafts)) return false;
		return rolesOf(member).slice().sort().join(',') !== normalizeMemberRoles(member.roles, ['client']).slice().sort().join(',');
	}
</script>

<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Comptes membres</p>
		<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{list.length}</p>
		<p class="mt-1 text-xs text-black-500">clients, élèves et équipe</p>
	</div>
	<div class="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-sky-800">Équipe</p>
		<p class="mt-2 text-2xl font-semibold text-sky-900" style="font-size:1.6rem;line-height:1.2">
			{list.filter((member) => normalizeMemberRoles(member.roles, []).some((role) => ['admin', 'editorial', 'boutique', 'support'].includes(role))).length}
		</p>
		<p class="mt-1 text-xs text-sky-800/80">accès administration par rôle</p>
	</div>
	<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">Livraison complète</p>
		<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">
			{list.filter((member) => member.deliveryComplete).length}
		</p>
		<p class="mt-1 text-xs text-emerald-800/80">adresse renseignée</p>
	</div>
	<div class="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-amber-800">Profils à compléter</p>
		<p class="mt-2 text-2xl font-semibold text-amber-900" style="font-size:1.6rem;line-height:1.2">
			{list.filter((member) => !member.deliveryComplete).length}
		</p>
		<p class="mt-1 text-xs text-amber-800/80">livraison manquante</p>
	</div>
</div>

<div class="mt-4 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 sm:flex-row sm:items-center">
	<div class="relative min-w-[220px] flex-1">
		<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
			<Icon name="search" size={15} />
		</span>
		<input
			type="search"
			placeholder="Rechercher un membre (nom, e-mail, ville…)"
			class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
			bind:value={search}
		/>
	</div>
	<p class="text-[0.68rem] text-black-500">
		{filtered.length} compte{filtered.length > 1 ? 's' : ''} affiché{filtered.length > 1 ? 's' : ''}
	</p>
</div>

<p class="mt-3 text-xs leading-5 text-black-500">
	Les rôles « Administrateur », « Éditorial », « Boutique & logistique » et « Support & accueil »
	ouvrent l’accès à l’administration (avec les droits correspondants) via le lien magique de
	connexion. Le rôle « Client / élève » donne accès à l’espace membre. Un membre peut cumuler
	plusieurs rôles.
</p>

{#if filtered.length === 0}
	<div class="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
		<p class="text-sm font-medium text-black-700">Aucun compte membre.</p>
		<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
			Les comptes sont créés automatiquement lors d’une connexion par lien magique ou d’une
			commande.
		</p>
	</div>
{:else}
	<div class="mt-4 grid gap-3">
		{#each filtered as member (member.id)}
			<article class="rounded-2xl border border-black/10 bg-white p-4">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div class="min-w-0">
						<p class="text-sm font-semibold text-black-950">
							{[member.first_name, member.last_name].filter(Boolean).join(' ') || member.email}
						</p>
						<p class="mt-0.5 text-xs text-black-600">{member.email}</p>
						<p class="mt-1 text-[0.68rem] text-black-500">
							{#if member.phone}{member.phone} · {/if}
							{#if member.address_line1}
								{member.address_line1}, {member.postal_code} {member.city}
							{:else}
								<span class="text-amber-700">Adresse de livraison à compléter</span>
							{/if}
						</p>
						{#if member.last_login_at}
							<p class="mt-1 text-[0.62rem] text-black-400">
								Dernière connexion : {formatDateTime(member.last_login_at)}
							</p>
						{/if}
					</div>
					<div class="flex flex-wrap items-center gap-2">
						{#if member.deliveryComplete}
							<span class="cem-admin-pill border-emerald-200 bg-emerald-50 text-emerald-800">Livraison complète</span>
						{:else}
							<span class="cem-admin-pill border-amber-200 bg-amber-50 text-amber-800">Livraison incomplète</span>
						{/if}
						{#each rolesOf(member) as role}
							<span class="cem-admin-pill border-black/10 bg-black-50 text-black-700">
								{MEMBER_ROLES.find((item) => item.id === role)?.label || role}
							</span>
						{/each}
					</div>
				</div>

				<div class="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
					{#each MEMBER_ROLES as role}
						{@const active = rolesOf(member).includes(role.id)}
						<label class="flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-xs transition {active ? 'border-blue-300 bg-blue-50/60' : 'border-black/10 bg-white hover:border-black/20'}">
							<input
								type="checkbox"
								checked={active}
								class="mt-0.5 h-4 w-4 accent-blue-600"
								onchange={() => toggleRole(member, role.id)}
							/>
							<span class="min-w-0">
								<span class="block font-medium text-black-900">{role.label}</span>
								<span class="mt-0.5 block text-[0.65rem] leading-4 text-black-500">{role.description}</span>
							</span>
						</label>
					{/each}
				</div>

				<div class="mt-3 flex flex-wrap items-center justify-end gap-2">
					{#if isDirty(member)}
						<button
							type="button"
							class="cem-admin-btn"
							disabled={savingId === member.id}
							onclick={() => {
								drafts = Object.fromEntries(Object.entries(drafts).filter(([key]) => key !== member.id));
							}}
						>
							Annuler
						</button>
						<button
							type="button"
							class="cem-admin-btn is-primary"
							disabled={savingId === member.id}
							onclick={() => saveRoles(member)}
						>
							{savingId === member.id ? 'Enregistrement…' : 'Enregistrer les rôles'}
						</button>
					{/if}
				</div>
			</article>
		{/each}
	</div>
{/if}
