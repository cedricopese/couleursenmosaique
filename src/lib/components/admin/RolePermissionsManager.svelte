<script>
	import { MEMBER_ROLES } from '$lib/member-roles.js';
	import {
		API_PERMISSIONS,
		CONFIGURABLE_ROLE_IDS,
		PERMISSION_MATRIX_ROLE_IDS,
		defaultRolePermissions,
		normalizeRolePermissions
	} from '$lib/role-permissions.js';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { formatDateTime } from '$lib/utils.js';
	import Icon from '$lib/components/ui/AdminIcon.svelte';

	let { permissions = null, audit = [], onupdate = null } = $props();

	let draft = $state(normalizeRolePermissions(permissions));
	let lastSaved = $state(normalizeRolePermissions(permissions));
	let saving = $state(false);
	let refreshingAudit = $state(false);

	const dirty = $derived(JSON.stringify(draft) !== JSON.stringify(lastSaved));

	const groupedPermissions = $derived.by(() => {
		const groups = new Map();
		for (const permission of API_PERMISSIONS) {
			const list = groups.get(permission.category) || [];
			list.push(permission);
			groups.set(permission.category, list);
		}
		return Array.from(groups.entries()).map(([category, items]) => ({ category, items }));
	});

	function roleInfo(roleId) {
		return MEMBER_ROLES.find((role) => role.id === roleId) || null;
	}

	function roleLabel(roleId) {
		return roleInfo(roleId)?.label || roleId;
	}

	function roleShortLabel(roleId) {
		return roleInfo(roleId)?.shortLabel || roleId;
	}

	function rolePillClass(roleId) {
		if (roleId === 'admin') return 'border-violet-200 bg-violet-50 text-violet-800';
		if (roleId === 'editorial') return 'border-sky-200 bg-sky-50 text-sky-800';
		if (roleId === 'boutique') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
		if (roleId === 'support') return 'border-amber-200 bg-amber-50 text-amber-800';
		if (roleId === 'eleve') return 'border-rose-200 bg-rose-50 text-rose-800';
		return 'border-gray-200 bg-gray-50 text-gray-700';
	}

	function sourceLabel(source) {
		if (source === 'admin') return 'Administration';
		if (source === 'roles_transmit') return 'Transmission de rôle';
		if (source === 'accounts_manage') return 'Gestion des comptes';
		return source || '';
	}

	async function refreshAudit() {
		if (refreshingAudit) return;
		refreshingAudit = true;
		try {
			await onupdate?.();
		} finally {
			refreshingAudit = false;
		}
	}

	function hasPermission(roleId, permissionId) {
		if (roleId === 'admin') return true;
		return Array.isArray(draft?.[roleId]) && draft[roleId].includes(permissionId);
	}

	function togglePermission(roleId, permissionId, checked) {
		if (roleId === 'admin' || saving) return;
		const current = new Set(Array.isArray(draft?.[roleId]) ? draft[roleId] : []);
		if (checked) current.add(permissionId);
		else current.delete(permissionId);
		draft = {
			...draft,
			[roleId]: API_PERMISSIONS.map((permission) => permission.id).filter((id) =>
				current.has(id)
			)
		};
	}

	function resetDefaults() {
		draft = defaultRolePermissions();
	}

	function cancelChanges() {
		draft = structuredClone(lastSaved);
	}

	async function savePermissions() {
		if (saving || !dirty) return;
		saving = true;
		try {
			const res = await fetch('/api/admin/role-permissions', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ permissions: draft })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Enregistrement impossible.');
			const saved = normalizeRolePermissions(payload?.permissions || draft);
			draft = structuredClone(saved);
			lastSaved = structuredClone(saved);
			notify.success('Autorisations API mises à jour.');
			await onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Enregistrement impossible.');
		} finally {
			saving = false;
		}
	}
</script>

<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
	{#each PERMISSION_MATRIX_ROLE_IDS as roleId}
		{@const role = roleInfo(roleId)}
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
				{role?.label || roleId}
			</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
				{#if roleId === 'admin'}
					Toutes
				{:else}
					{draft[roleId]?.length || 0} / {API_PERMISSIONS.length}
				{/if}
			</p>
			<p class="mt-1 text-xs leading-5 text-black-500">
				{#if roleId === 'admin'}
					Accès complet à toutes les API, non modifiable
				{:else if roleId === 'editorial'}
					Site, contenus, médias et réalisations
				{:else if roleId === 'boutique'}
					Boutique, catalogue, commandes et médias
				{:else}
					Rendez-vous, messagerie, comptes et assistant IA
				{/if}
			</p>
		</div>
	{/each}
</div>

<div class="mt-4 rounded-2xl border border-black/10 bg-white p-4">
	<p class="text-xs leading-5 text-black-500">
		Cochez les API autorisées pour chaque rôle. Les modifications s’appliquent aux accès API
		(routes serveur) et aux sections visibles dans l’administration. La permission
		<strong>Élévation / transmission des rôles</strong> permet à un rôle staff d’attribuer ou de
		retirer à un autre compte uniquement les rôles staff qu’il possède, jamais le rôle
		Administrateur. Le rôle <strong>Administrateur</strong> conserve toujours toutes les API et
		lui seul peut attribuer ce rôle. Les rôles <strong>Client</strong> et <strong>Élève</strong>
		accèdent uniquement à l’espace membre et ne disposent pas des API d’administration.
	</p>

	<div class="mt-4 flex flex-wrap items-center justify-between gap-3">
		<p class="text-[0.7rem] font-medium {dirty ? 'text-amber-700' : 'text-black-500'}">
			{dirty ? 'Modifications non enregistrées' : 'Autorisations à jour'}
		</p>
		<div class="flex flex-wrap items-center gap-2">
			<button
				type="button"
				class="cem-admin-btn"
				disabled={saving}
				onclick={resetDefaults}
			>
				<Icon name="rotate" size={14} /> Réinitialiser par défaut
			</button>
			{#if dirty}
				<button type="button" class="cem-admin-btn" disabled={saving} onclick={cancelChanges}>
					Annuler
				</button>
			{/if}
			<button
				type="button"
				class="cem-admin-btn is-primary"
				disabled={!dirty || saving}
				onclick={savePermissions}
			>
				<Icon name="save" size={14} />
				{saving ? 'Enregistrement…' : 'Enregistrer les autorisations'}
			</button>
		</div>
	</div>

	<div class="cem-role-permissions-table mt-4">
		<div class="cem-role-permissions-head">
			<span>API / fonctionnalité</span>
			{#each PERMISSION_MATRIX_ROLE_IDS as roleId}
				<span class="text-center">{roleShortLabel(roleId)}</span>
			{/each}
		</div>

		{#each groupedPermissions as group (group.category)}
			<p class="cem-role-permission-category">{group.category}</p>
			{#each group.items as permission (permission.id)}
				<div class="cem-role-permissions-row">
					<div class="min-w-0">
						<p class="text-xs font-semibold text-black-900">{permission.label}</p>
						<p class="mt-0.5 text-[0.68rem] leading-5 text-black-500">
							{permission.description}
						</p>
						<div class="mt-1.5 flex flex-wrap gap-1">
							{#each permission.apis as api}
								<code class="cem-role-permission-api">{api}</code>
							{/each}
							{#if permission.id === 'accounts_manage'}
								<code class="cem-role-permission-api">Hors rôle Administrateur</code>
							{/if}
						</div>
					</div>
					<div class="cem-role-permission-cell">
						<span class="cem-role-permission-locked" title="Le rôle Administrateur a toujours toutes les API">
							<Icon name="check" size={14} />
							<span class="cem-role-permission-toggle-label">Toujours</span>
						</span>
					</div>
					{#each CONFIGURABLE_ROLE_IDS as roleId}
						{@const role = roleInfo(roleId)}
						<label
							class="cem-role-permission-cell cem-role-permission-toggle {hasPermission(roleId, permission.id) ? 'is-active' : ''}"
							title={role?.description || roleLabel(roleId)}
						>
							<input
								type="checkbox"
								checked={hasPermission(roleId, permission.id)}
								disabled={saving}
								aria-label={`${permission.label} — ${roleLabel(roleId)}`}
								onchange={(event) =>
									togglePermission(roleId, permission.id, event.currentTarget.checked)}
							/>
							<span class="cem-role-permission-toggle-label">{roleShortLabel(roleId)}</span>
						</label>
					{/each}
				</div>
			{/each}
		{/each}
	</div>
</div>

<div class="mt-4 rounded-2xl border border-black/10 bg-white p-4">
	<div class="flex flex-wrap items-start justify-between gap-3">
		<div>
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Audit</p>
			<h3 class="mt-1 text-sm font-semibold text-black-950">
				Journal des attributions de rôles
			</h3>
			<p class="mt-1 max-w-3xl text-xs leading-5 text-black-500">
				Consigne les attributions, retraits et suppressions de rôles, avec l’auteur et les rôles
				modifiés. Les 80 dernières opérations sont affichées.
			</p>
		</div>
		<button
			type="button"
			class="cem-admin-btn"
			disabled={refreshingAudit}
			onclick={refreshAudit}
		>
			<Icon name="rotate" size={14} />
			{refreshingAudit ? 'Actualisation…' : 'Actualiser'}
		</button>
	</div>

	{#if !audit?.length}
		<p class="mt-4 rounded-xl border border-dashed border-black/10 px-4 py-5 text-center text-xs text-black-500">
			Aucune modification de rôle enregistrée pour le moment.
		</p>
	{:else}
		<div class="cem-role-audit-table mt-4">
			<div class="cem-role-audit-head">
				<span>Date</span>
				<span>Auteur</span>
				<span>Cible</span>
				<span>Modifications</span>
			</div>
			{#each audit as entry (entry.id)}
				<div class="cem-role-audit-row">
					<div class="cem-role-audit-date">
						<span>{entry.created ? formatDateTime(entry.created) : '-'}</span>
						{#if entry.source}
							<span class="cem-role-audit-source">{sourceLabel(entry.source)}</span>
						{/if}
					</div>
					<div class="min-w-0">
						<p class="cem-role-audit-email">{entry.actor_email || '-'}</p>
						{#if entry.actor_roles?.length}
							<div class="mt-1 flex flex-wrap gap-1">
								{#each entry.actor_roles as roleId (roleId)}
									<span class="cem-admin-pill {rolePillClass(roleId)}">{roleLabel(roleId)}</span>
								{/each}
							</div>
						{/if}
					</div>
					<div class="min-w-0">
						<p class="cem-role-audit-email">{entry.target_email || '-'}</p>
					</div>
					<div class="cem-role-audit-changes">
						{#if entry.event === 'account_created'}
							<span class="cem-role-audit-badge is-created">Compte créé</span>
						{/if}
						{#if entry.event === 'account_deleted'}
							<span class="cem-role-audit-badge is-removed">Compte supprimé</span>
						{/if}
						{#each (entry.granted_roles || []) as roleId (roleId)}
							<span class="cem-role-audit-badge is-granted">+ {roleLabel(roleId)}</span>
						{/each}
						{#each (entry.removed_roles || []) as roleId (roleId)}
							<span class="cem-role-audit-badge is-removed">− {roleLabel(roleId)}</span>
						{/each}
						{#if !(entry.granted_roles?.length || entry.removed_roles?.length) && entry.event !== 'account_created' && entry.event !== 'account_deleted'}
							<span class="text-[0.68rem] text-black-400">—</span>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>
