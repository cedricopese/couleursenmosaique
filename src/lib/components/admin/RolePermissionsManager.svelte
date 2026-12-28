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
	import Icon from '$lib/components/ui/Icon.svelte';

	let { permissions = null, onupdate = null } = $props();

	let draft = $state(normalizeRolePermissions(permissions));
	let lastSaved = $state(normalizeRolePermissions(permissions));
	let saving = $state(false);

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
		(routes serveur) et aux sections visibles dans l’administration. Le rôle
		<strong>Administrateur</strong> conserve toujours toutes les API et lui seul peut attribuer ce
		rôle. Les rôles <strong>Client</strong> et <strong>Élève</strong> accèdent uniquement à l’espace
		membre et ne disposent pas des API d’administration.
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
