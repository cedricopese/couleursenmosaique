<script>
	import { MEMBER_ROLES, STAFF_ROLE_IDS, normalizeMemberRoles } from '$lib/member-roles.js';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { formatDateShort, formatDateTime, formatPrice } from '$lib/utils.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import AdminTabulator from '$lib/components/admin/AdminTabulator.svelte';

	let { accounts = [], members = [], canManage = false, currentEmail = '', onupdate = null } = $props();

	let search = $state('');
	let view = $state('table');
	let gridColumns = $state(4);
	let selectedKey = $state('');
	let selectedIds = $state([]);
	let drafts = $state({});
	let savingId = $state('');
	let magicId = $state('');
	let resettingId = $state('');
	let createOpen = $state(false);
	let createForm = $state(emptyCreateForm());
	let creating = $state(false);

	function emptyCreateForm() {
		return {
			email: '',
			first_name: '',
			last_name: '',
			phone: '',
			roles: ['client']
		};
	}

	function cleanEmail(value) {
		return String(value || '').trim().toLowerCase();
	}

	function escapeHtml(value) {
		return String(value ?? '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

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
		return 'border-black/10 bg-black-50 text-black-700';
	}

	function initialsFrom(firstName, lastName, email) {
		const fromName = `${firstName || ''} ${lastName || ''}`
			.trim()
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part[0])
			.join('');
		if (fromName) return fromName.toUpperCase();
		const local = String(email || '').split('@')[0].replace(/[^a-zA-Z0-9]/g, '');
		return (local.slice(0, 2) || '?').toUpperCase();
	}

	function enrichAccount(account, stats, fallbackOnly) {
		const email = cleanEmail(account.email);
		const first_name = account.first_name || stats?.firstname || '';
		const last_name = account.last_name || stats?.name || '';
		const phone = account.phone || stats?.phone || '';
		const roles = normalizeMemberRoles(account.roles, ['client']);
		const recordId = account.id || '';
		return {
			...account,
			email,
			first_name,
			last_name,
			phone,
			roles,
			staff: roles.some((role) => STAFF_ROLE_IDS.includes(role)),
			recordId,
			key: recordId || `email:${email}`,
			display_name: [first_name, last_name].filter(Boolean).join(' ') || email,
			initials: initialsFrom(first_name, last_name, email),
			deliveryComplete: Boolean(account.deliveryComplete),
			appointment: stats || null,
			fallbackOnly: Boolean(fallbackOnly)
		};
	}

	const combinedAccounts = $derived.by(() => {
		const statsByEmail = new Map();
		for (const row of members || []) {
			const email = cleanEmail(row?.email);
			if (email) statsByEmail.set(email, row);
		}
		const seen = new Set();
		const list = [];
		for (const account of accounts || []) {
			const email = cleanEmail(account?.email);
			if (!email || seen.has(email)) continue;
			seen.add(email);
			list.push(enrichAccount(account, statsByEmail.get(email) || null, false));
		}
		for (const row of members || []) {
			const email = cleanEmail(row?.email);
			if (!email || seen.has(email)) continue;
			seen.add(email);
			list.push(
				enrichAccount(
					{
						email,
						roles: ['client'],
						country: 'France',
						last_login_at: ''
					},
					row,
					true
				)
			);
		}
		return list.sort(
			(a, b) =>
				String(a.last_name || a.first_name || a.display_name || a.email).localeCompare(
					String(b.last_name || b.first_name || b.display_name || b.email),
					'fr'
				) || a.email.localeCompare(b.email)
		);
	});

	const stats = $derived.by(() => {
		const list = combinedAccounts;
		return {
			total: list.length,
			staff: list.filter((account) => account.staff).length,
			deliveryComplete: list.filter((account) => account.deliveryComplete).length,
			incomplete: list.filter((account) => !account.deliveryComplete).length
		};
	});

	const filtered = $derived.by(() => {
		const query = search.trim().toLowerCase();
		if (!query) return combinedAccounts;
		return combinedAccounts.filter((account) => {
			const haystack = [
				account.display_name,
				account.email,
				account.phone,
				account.address_line1,
				account.address_line2,
				account.postal_code,
				account.city,
				...(account.roles || []).map(roleLabel),
				...(account.appointment?.courses || []),
				account.appointment?.lastReference
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase();
			return haystack.includes(query);
		});
	});

	const selectedAccount = $derived(combinedAccounts.find((account) => account.key === selectedKey) || null);
	const selectedIsSelf = $derived(
		Boolean(selectedAccount && currentEmail) &&
			cleanEmail(selectedAccount.email) === cleanEmail(currentEmail)
	);

	const tableRows = $derived(
		filtered.map((account) => {
			const appointment = account.appointment;
			let schedule = '—';
			if (appointment) {
				if (appointment.nextDate) {
					schedule = `Prochain : ${formatDateShort(appointment.nextDate)} · ${appointment.nextCourse || 'Cours'}`;
				} else if (appointment.lastDate) {
					schedule = `Dernier : ${formatDateShort(appointment.lastDate)} · ${appointment.lastCourse || 'Cours'}`;
				} else {
					schedule = 'Bon cadeau / date à convenir';
				}
			}
			return {
				...account,
				id: account.key,
				roles_search: account.roles.map(roleLabel).join(' '),
				contact_display:
					[
						account.phone,
						[account.postal_code, account.city].filter(Boolean).join(' ')
					]
						.filter(Boolean)
						.join(' · ') || '—',
				delivery_label: account.deliveryComplete ? 'Complète' : 'Incomplète',
				appointments_display: appointment
					? `${appointment.confirmedCount} confirmé${appointment.confirmedCount > 1 ? 's' : ''} / ${appointment.totalCount} au total`
					: '—',
				paid_display: appointment ? formatPrice(appointment.paidTotal || 0, 'eur') : '—',
				schedule_display: schedule,
				last_login_display: account.last_login_at ? formatDateTime(account.last_login_at) : '—',
				created_display: account.created ? formatDateTime(account.created) : '—'
			};
		})
	);

	function accountCellFormatter(cell) {
		const row = cell.getData();
		return `<div class="cem-account-tab-name">${escapeHtml(row.display_name || '—')}</div><div class="cem-account-tab-email">${escapeHtml(row.email || '')}</div>`;
	}

	function rolesCellFormatter(cell) {
		const roles = Array.isArray(cell.getData().roles) ? cell.getData().roles : [];
		if (!roles.length) return '<span class="cem-tab-muted">—</span>';
		return roles
			.map(
				(role) =>
					`<span class="cem-admin-pill ${rolePillClass(role)}">${escapeHtml(roleShortLabel(role))}</span>`
			)
			.join(' ');
	}

	function deliveryCellFormatter(cell) {
		const complete = Boolean(cell.getData().deliveryComplete);
		return `<span class="cem-admin-pill ${
			complete
				? 'border-emerald-200 bg-emerald-50 text-emerald-800'
				: 'border-amber-200 bg-amber-50 text-amber-800'
		}">${complete ? 'Complète' : 'Incomplète'}</span>`;
	}

	const tableColumns = [
		{
			title: 'N°',
			field: '_num',
			formatter: 'rownum',
			headerSort: false,
			headerFilter: false,
			hozAlign: 'right',
			width: 58,
			resizable: false
		},
		{
			title: '',
			field: '_select',
			headerSort: false,
			headerFilter: false,
			width: 44,
			minWidth: 44,
			resizable: false
		},
		{
			title: 'Compte',
			field: 'display_name',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Nom ou e-mail',
			width: 210,
			formatter: accountCellFormatter
		},
		{
			title: 'Rôles',
			field: 'roles_search',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Rôle',
			width: 185,
			formatter: rolesCellFormatter
		},
		{
			title: 'Contact',
			field: 'contact_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Téléphone, ville',
			width: 165
		},
		{
			title: 'Livraison',
			field: 'delivery_label',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Livraison',
			width: 118,
			formatter: deliveryCellFormatter
		},
		{
			title: 'Rendez-vous',
			field: 'appointments_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'RDV',
			width: 145
		},
		{
			title: 'Paiements',
			field: 'paid_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Montant',
			width: 105
		},
		{
			title: 'Prochain / dernier cours',
			field: 'schedule_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Cours',
			width: 220
		},
		{
			title: 'Dernière connexion',
			field: 'last_login_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'AAAA-MM-JJ',
			width: 150
		}
	];

	function selectAccount(key) {
		selectedKey = key || '';
		selectedIds = key ? [key] : [];
	}

	function handleSelectionChange(ids) {
		const nextIds = Array.isArray(ids) ? ids : [];
		if (!nextIds.length) {
			selectedKey = '';
			selectedIds = [];
			return;
		}
		selectAccount(nextIds[nextIds.length - 1]);
	}

	function rolesOf(account) {
		return normalizeMemberRoles(drafts[account.recordId] ?? account.roles, ['client']);
	}

	function toggleRole(account, roleId) {
		if (!canManage || !account.recordId) return;
		const current = new Set(rolesOf(account));
		if (current.has(roleId)) current.delete(roleId);
		else current.add(roleId);
		if (!current.size) current.add('client');
		drafts = { ...drafts, [account.recordId]: Array.from(current) };
	}

	function isDirty(account) {
		if (!account.recordId || !(account.recordId in drafts)) return false;
		return (
			rolesOf(account).slice().sort().join(',') !==
			normalizeMemberRoles(account.roles, ['client']).slice().sort().join(',')
		);
	}

	function cancelDraft(account) {
		if (!account.recordId) return;
		drafts = Object.fromEntries(
			Object.entries(drafts).filter(([key]) => key !== account.recordId)
		);
	}

	async function saveRoles(account) {
		if (!account.recordId || savingId) return;
		const roles = rolesOf(account);
		savingId = account.recordId;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: account.recordId, roles })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Enregistrement impossible.');
			cancelDraft(account);
			notify.success(`Rôles mis à jour pour ${account.email}.`);
			await onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Enregistrement impossible.');
		} finally {
			savingId = '';
		}
	}

	async function sendMagicLink(account) {
		if (!account.recordId || magicId) return;
		magicId = account.recordId;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: account.recordId, action: 'magic_link' })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Envoi impossible.');
			notify.success(payload?.message || `Lien de connexion envoyé à ${account.email}.`);
			await onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Envoi impossible.');
		} finally {
			magicId = '';
		}
	}

	async function resetStaffRoles(account) {
		if (!account.recordId || resettingId) return;
		if (selectedIsSelf) {
			notify.error('Impossible de retirer vos propres accès depuis ce compte.');
			return;
		}
		if (
			!confirm(
				`Retirer tous les rôles staff de ${account.email} et conserver uniquement le rôle Client ?`
			)
		) {
			return;
		}
		resettingId = account.recordId;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: account.recordId, roles: ['client'] })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Mise à jour impossible.');
			cancelDraft(account);
			notify.success(`Accès staff retirés pour ${account.email}.`);
			await onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Mise à jour impossible.');
		} finally {
			resettingId = '';
		}
	}

	function openCreate() {
		createForm = emptyCreateForm();
		createOpen = true;
	}

	function toggleCreateRole(roleId) {
		const current = new Set(createForm.roles || []);
		if (current.has(roleId)) current.delete(roleId);
		else current.add(roleId);
		if (!current.size) current.add('client');
		createForm = { ...createForm, roles: Array.from(current) };
	}

	async function submitCreate(event) {
		event.preventDefault();
		if (creating) return;
		const email = cleanEmail(createForm.email);
		if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
			notify.error('Adresse e-mail invalide.');
			return;
		}
		creating = true;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					email,
					first_name: createForm.first_name,
					last_name: createForm.last_name,
					phone: createForm.phone,
					roles: createForm.roles
				})
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Création impossible.');
			const member = payload?.member;
			notify.success(`Compte ${member?.email || email} créé.`);
			createOpen = false;
			createForm = emptyCreateForm();
			await onupdate?.();
			if (member?.id) selectAccount(member.id);
		} catch (error) {
			notify.error(error?.message || 'Création impossible.');
		} finally {
			creating = false;
		}
	}
</script>

<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Comptes</p>
		<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
			{stats.total}
		</p>
		<p class="mt-1 text-xs text-black-500">clients, élèves et équipe</p>
	</div>
	<div class="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-sky-800">Équipe</p>
		<p class="mt-2 text-2xl font-semibold text-sky-900" style="font-size:1.6rem;line-height:1.2">
			{stats.staff}
		</p>
		<p class="mt-1 text-xs text-sky-800/80">accès administration par rôle</p>
	</div>
	<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">
			Livraison complète
		</p>
		<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">
			{stats.deliveryComplete}
		</p>
		<p class="mt-1 text-xs text-emerald-800/80">adresse renseignée</p>
	</div>
	<div class="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-amber-800">
			Profils à compléter
		</p>
		<p class="mt-2 text-2xl font-semibold text-amber-900" style="font-size:1.6rem;line-height:1.2">
			{stats.incomplete}
		</p>
		<p class="mt-1 text-xs text-amber-800/80">livraison manquante</p>
	</div>
</div>

<div class="mt-4 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4">
	<div class="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
		<div class="flex flex-1 flex-wrap items-center gap-2">
			<div class="relative min-w-[220px] flex-1">
				<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
					<Icon name="search" size={15} />
				</span>
				<input
					type="search"
					placeholder="Rechercher un compte (nom, e-mail, ville, rôle, cours…)"
					class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
					bind:value={search}
				/>
			</div>
			<p class="text-[0.68rem] text-black-500">
				{filtered.length} compte{filtered.length > 1 ? 's' : ''} affiché{filtered.length > 1 ? 's' : ''}
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<div class="cem-admin-view-toggle" role="group" aria-label="Mode d’affichage des comptes">
				<button
					type="button"
					class="cem-admin-view-btn {view === 'table' ? 'is-active' : ''}"
					aria-pressed={view === 'table'}
					onclick={() => (view = 'table')}
				>
					<Icon name="columns" size={14} /> Tableau
				</button>
				<button
					type="button"
					class="cem-admin-view-btn {view === 'grid' ? 'is-active' : ''}"
					aria-pressed={view === 'grid'}
					onclick={() => (view = 'grid')}
				>
					<Icon name="grid" size={14} /> Grille
				</button>
			</div>
			{#if view === 'grid'}
				<div class="cem-admin-view-toggle" role="group" aria-label="Nombre de colonnes de la grille">
					{#each [3, 4, 5, 6] as columns}
						<button
							type="button"
							class="cem-admin-view-btn {gridColumns === columns ? 'is-active' : ''}"
							aria-label={`${columns} colonnes`}
							aria-pressed={gridColumns === columns}
							title={`${columns} colonnes`}
							onclick={() => (gridColumns = columns)}
						>
							{columns}
						</button>
					{/each}
				</div>
			{/if}
			{#if canManage}
				<button
					type="button"
					class="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700"
					style="background-color:#2563eb;color:#fff"
					onclick={openCreate}
				>
					<Icon name="user-plus" size={14} /> Nouveau compte
				</button>
			{/if}
		</div>
	</div>
</div>

<div class="cem-accounts-layout mt-4">
	<div class="cem-accounts-main">
		{#if view === 'table'}
			<AdminTabulator
				rows={tableRows}
				columns={tableColumns}
				bind:selectedIds
				showSelectAll={false}
				activeRowId={selectedKey}
				onrowclick={(row) => selectAccount(row?.key)}
				onselectionchange={handleSelectionChange}
				placeholder="Aucun compte à afficher."
			/>
		{:else if filtered.length === 0}
			<div class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
				<p class="text-sm font-medium text-black-700">Aucun compte à afficher.</p>
				<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
					Modifiez la recherche ou créez un nouveau compte.
				</p>
			</div>
		{:else}
			<div class={`cem-accounts-grid is-cols-${gridColumns}`}>
				{#each filtered as account (account.key)}
					<button
						type="button"
						class="cem-account-card {selectedKey === account.key ? 'is-selected' : ''}"
						aria-pressed={selectedKey === account.key}
						onclick={() => selectAccount(account.key)}
					>
						<span class="flex items-start gap-2.5">
							<span class="cem-account-avatar">{account.initials}</span>
							<span class="min-w-0 flex-1">
								<span class="cem-account-card-name block" title={account.display_name}>
									{account.display_name}
								</span>
								<span class="cem-account-card-email block" title={account.email}>
									{account.email}
								</span>
							</span>
						</span>
						<span class="mt-2.5 flex flex-wrap gap-1">
							{#each account.roles as role}
								<span class="cem-admin-pill {rolePillClass(role)}">{roleShortLabel(role)}</span>
							{/each}
						</span>
						<span class="cem-account-card-meta mt-2.5 grid gap-1 text-[0.66rem] leading-4 text-black-500">
							<span class={account.deliveryComplete ? 'text-emerald-700' : 'text-amber-700'}>
								{account.deliveryComplete ? 'Livraison complète' : 'Adresse à compléter'}
							</span>
							{#if account.appointment?.confirmedCount}
								<span>
									{account.appointment.confirmedCount} rendez-vous confirmé{account.appointment.confirmedCount > 1
										? 's'
										: ''}
								</span>
							{/if}
							{#if account.phone}
								<span>{account.phone}</span>
							{/if}
							{#if account.last_login_at}
								<span>Connexion : {formatDateTime(account.last_login_at)}</span>
							{/if}
						</span>
					</button>
				{/each}
			</div>
		{/if}
	</div>

	<aside class="cem-accounts-side" aria-label="Actions sur le compte sélectionné">
		<div class="cem-account-action-card">
			{#if !selectedAccount}
				<div class="flex flex-col items-center px-4 py-10 text-center">
					<span class="cem-account-empty-icon">
						<Icon name="users" size={22} />
					</span>
					<p class="mt-3 text-sm font-semibold text-black-900">Sélectionnez un compte</p>
					<p class="mt-1 text-xs leading-5 text-black-500">
						Choisissez d’abord un compte dans le tableau ou la grille pour lui attribuer des rôles
						ou lancer une action.
					</p>
				</div>
			{:else}
				<header class="border-b border-black/10 p-4">
					<div class="flex items-start justify-between gap-2">
						<div class="min-w-0">
							<p class="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-black-500">
								Compte sélectionné
							</p>
							<h2 class="mt-1 truncate text-base font-semibold text-black-950" title={selectedAccount.display_name}>
								{selectedAccount.display_name}
							</h2>
							<p class="mt-0.5 break-all text-xs text-black-500">{selectedAccount.email}</p>
						</div>
						<button
							type="button"
							class="rounded-full p-1.5 text-black-400 transition hover:bg-black/5 hover:text-black-700"
							title="Désélectionner le compte"
							aria-label="Désélectionner le compte"
							onclick={() => selectAccount('')}
						>
							<Icon name="x" size={15} />
						</button>
					</div>
					<div class="mt-2.5 flex flex-wrap gap-1.5">
						{#each rolesOf(selectedAccount) as role}
							<span class="cem-admin-pill {rolePillClass(role)}">{roleLabel(role)}</span>
						{/each}
						{#if selectedIsSelf}
							<span class="cem-admin-pill border-sky-200 bg-sky-50 text-sky-800">Compte connecté</span>
						{/if}
					</div>
				</header>

				<div class="grid gap-4 p-4">
					<dl class="grid gap-1.5 text-[0.7rem] leading-5">
						{#if selectedAccount.phone}
							<div class="flex items-start justify-between gap-2">
								<dt class="text-black-400">Téléphone</dt>
								<dd class="text-right font-medium text-black-700">{selectedAccount.phone}</dd>
							</div>
						{/if}
						<div class="flex items-start justify-between gap-2">
							<dt class="text-black-400">Livraison</dt>
							<dd class={selectedAccount.deliveryComplete ? 'text-right font-medium text-emerald-700' : 'text-right font-medium text-amber-700'}>
								{selectedAccount.deliveryComplete ? 'Complète' : 'À compléter'}
							</dd>
						</div>
						{#if selectedAccount.address_line1}
							<div class="flex items-start justify-between gap-2">
								<dt class="text-black-400">Adresse</dt>
								<dd class="text-right font-medium text-black-700">
									{selectedAccount.address_line1}{selectedAccount.address_line2
										? `, ${selectedAccount.address_line2}`
										: ''}, {selectedAccount.postal_code} {selectedAccount.city}
								</dd>
							</div>
						{/if}
						{#if selectedAccount.appointment}
							<div class="flex items-start justify-between gap-2">
								<dt class="text-black-400">Rendez-vous</dt>
								<dd class="text-right font-medium text-black-700">
									{selectedAccount.appointment.confirmedCount} confirmé{selectedAccount.appointment.confirmedCount > 1
										? 's'
										: ''} / {selectedAccount.appointment.totalCount}
								</dd>
							</div>
							<div class="flex items-start justify-between gap-2">
								<dt class="text-black-400">Paiements</dt>
								<dd class="text-right font-medium text-black-700">
									{formatPrice(selectedAccount.appointment.paidTotal || 0, 'eur')} réglés
								</dd>
							</div>
						{/if}
						{#if selectedAccount.last_login_at}
							<div class="flex items-start justify-between gap-2">
								<dt class="text-black-400">Dernière connexion</dt>
								<dd class="text-right font-medium text-black-700">
									{formatDateTime(selectedAccount.last_login_at)}
								</dd>
							</div>
						{/if}
						{#if selectedAccount.created}
							<div class="flex items-start justify-between gap-2">
								<dt class="text-black-400">Compte créé</dt>
								<dd class="text-right font-medium text-black-700">
									{formatDateTime(selectedAccount.created)}
								</dd>
							</div>
						{/if}
					</dl>

					<section>
						<h3 class="text-xs font-semibold text-black-900">Rôles attribuables</h3>
						{#if !canManage}
							<p class="mt-1 text-[0.66rem] leading-4 text-black-500">
								Seul un administrateur peut modifier les rôles ou créer un compte.
							</p>
						{:else if !selectedAccount.recordId}
							<p class="mt-1 text-[0.66rem] leading-4 text-amber-700">
								Ce compte est en attente de synchronisation. Rechargez la page pour pouvoir le
								modifier.
							</p>
						{/if}
						<div class="mt-2 grid gap-2">
							{#each MEMBER_ROLES as role}
								{@const active = rolesOf(selectedAccount).includes(role.id)}
								<label
									class="flex items-start gap-2 rounded-xl border p-2.5 text-xs transition {active
										? 'border-blue-300 bg-blue-50/60'
										: 'border-black/10 bg-white hover:border-black/20'} {canManage &&
									selectedAccount.recordId
										? 'cursor-pointer'
										: 'cursor-default'}"
								>
									<input
										type="checkbox"
										checked={active}
										disabled={!canManage ||
											!selectedAccount.recordId ||
											savingId === selectedAccount.recordId}
										class="mt-0.5 h-4 w-4 accent-blue-600"
										onchange={() => toggleRole(selectedAccount, role.id)}
									/>
									<span class="min-w-0">
										<span class="block font-medium text-black-900">{role.label}</span>
										<span class="mt-0.5 block text-[0.64rem] leading-4 text-black-500">
											{role.description}
										</span>
									</span>
								</label>
							{/each}
						</div>
						{#if canManage && selectedAccount.recordId}
							<div class="mt-3 flex flex-wrap justify-end gap-2">
								{#if isDirty(selectedAccount)}
									<button
										type="button"
										class="cem-admin-btn"
										disabled={savingId === selectedAccount.recordId}
										onclick={() => cancelDraft(selectedAccount)}
									>
										Annuler
									</button>
								{/if}
								<button
									type="button"
									class="cem-admin-btn is-primary"
									disabled={!isDirty(selectedAccount) || savingId === selectedAccount.recordId}
									onclick={() => saveRoles(selectedAccount)}
								>
									{savingId === selectedAccount.recordId ? 'Enregistrement…' : 'Enregistrer les rôles'}
								</button>
							</div>
						{/if}
					</section>

					{#if canManage && selectedAccount.recordId}
						<section class="border-t border-black/10 pt-4">
							<h3 class="text-xs font-semibold text-black-900">Autres actions</h3>
							<div class="mt-2 grid gap-2">
								<button
									type="button"
									class="cem-admin-btn w-full justify-center"
									disabled={magicId === selectedAccount.recordId}
									onclick={() => sendMagicLink(selectedAccount)}
								>
									<Icon name="mail" size={14} />
									{magicId === selectedAccount.recordId
										? 'Envoi du lien…'
										: 'Envoyer un lien de connexion'}
								</button>
								{#if selectedAccount.staff}
									<button
										type="button"
										class="cem-admin-btn is-danger w-full justify-center"
										disabled={resettingId === selectedAccount.recordId || selectedIsSelf}
										title={selectedIsSelf
											? 'Impossible de retirer vos propres accès staff depuis ce compte.'
											: ''}
										onclick={() => resetStaffRoles(selectedAccount)}
									>
										<Icon name="shield" size={14} />
										{resettingId === selectedAccount.recordId
											? 'Retrait des accès…'
											: 'Retirer les accès staff'}
									</button>
								{/if}
							</div>
						</section>
					{/if}
				</div>
			{/if}
		</div>
	</aside>
</div>

{#if createOpen}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div
			class="my-auto w-full max-w-xl rounded-2xl bg-white shadow-2xl"
			role="dialog"
			aria-modal="true"
			aria-labelledby="cem-account-create-title"
		>
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						Comptes
					</p>
					<h2
						id="cem-account-create-title"
						class="!m-0 text-lg font-semibold text-black-950"
						style="font-size:1.15rem;line-height:1.2"
					>
						Nouveau compte
					</h2>
				</div>
				<button
					type="button"
					class="rounded-full p-2 text-black-500 hover:bg-black/5"
					aria-label="Fermer"
					onclick={() => (createOpen = false)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="max-h-[78vh] overflow-y-auto p-5" onsubmit={submitCreate}>
				<div class="grid gap-4 sm:grid-cols-2">
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Adresse e-mail *</span>
						<input
							type="email"
							required
							autocomplete="email"
							placeholder="prenom.nom@exemple.fr"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={createForm.email}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Prénom</span>
						<input
							type="text"
							autocomplete="given-name"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={createForm.first_name}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Nom</span>
						<input
							type="text"
							autocomplete="family-name"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={createForm.last_name}
						/>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Téléphone</span>
						<input
							type="tel"
							autocomplete="tel"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={createForm.phone}
						/>
					</label>
					<div class="sm:col-span-2">
						<p class="text-xs font-medium text-black-700">Rôles attribuables</p>
						<p class="mt-0.5 text-[0.68rem] leading-5 text-black-500">
							Les rôles staff ouvrent l’administration, le rôle Client donne accès à l’espace
							membre. Un compte peut cumuler plusieurs rôles.
						</p>
						<div class="mt-2 grid gap-2 sm:grid-cols-2">
							{#each MEMBER_ROLES as role}
								{@const active = createForm.roles.includes(role.id)}
								<label
									class="flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 text-xs transition {active
										? 'border-blue-300 bg-blue-50/60'
										: 'border-black/10 bg-white hover:border-black/20'}"
								>
									<input
										type="checkbox"
										checked={active}
										class="mt-0.5 h-4 w-4 accent-blue-600"
										onchange={() => toggleCreateRole(role.id)}
									/>
									<span class="min-w-0">
										<span class="block font-medium text-black-900">{role.label}</span>
										<span class="mt-0.5 block text-[0.64rem] leading-4 text-black-500">
											{role.description}
										</span>
									</span>
								</label>
							{/each}
						</div>
					</div>
				</div>
				<p class="mt-3 text-[0.68rem] leading-5 text-black-500">
					Le compte est créé immédiatement. Vous pourrez ensuite lui envoyer un lien de connexion
					depuis sa fiche.
				</p>
				<div class="mt-5 flex justify-end gap-2">
					<button type="button" class="cem-admin-btn" onclick={() => (createOpen = false)}>
						Annuler
					</button>
					<button type="submit" class="cem-admin-btn is-primary" disabled={creating}>
						<Icon name="plus" size={14} />
						{creating ? 'Création…' : 'Créer le compte'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
