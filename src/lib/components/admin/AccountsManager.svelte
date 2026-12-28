<script>
	import { MEMBER_ROLES, STAFF_ROLE_IDS, normalizeMemberRoles } from '$lib/member-roles.js';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { formatDateShort, formatDateTime, formatPrice } from '$lib/utils.js';
	import {
		ORDER_FULFILLMENT_OPTIONS,
		orderFulfillmentLabel,
		orderPaymentLabel
	} from '$lib/shop/order-status.js';
	import { onMount } from 'svelte';
	import Icon from '$lib/components/ui/Icon.svelte';
	import AdminTabulator from '$lib/components/admin/AdminTabulator.svelte';
	import {
		DEFAULT_WELCOME_BODY,
		DEFAULT_WELCOME_SUBJECT
	} from '$lib/member-welcome.js';
	import { getUiPreference, setUiPreferences } from '$lib/ui/preferences.js';

	let {
		accounts = [],
		members = [],
		orders = [],
		canManage = false,
		canManageRoles = false,
		allowedRoles = [],
		currentEmail = '',
		onupdate = null
	} = $props();

	let search = $state('');
	let view = $state('grid');
	let gridColumns = $state(4);
	let preferencesReady = $state(false);
	let selectedKey = $state('');
	let selectedIds = $state([]);
	let drafts = $state({});
	let savingId = $state('');
	let magicId = $state('');
	let resettingId = $state('');
	let profileEditing = $state(null);
	let profileSaving = $state(false);
	let profileFileInput = $state(null);
	let profileAvatarUploading = $state(false);
	let createOpen = $state(false);
	let createForm = $state(emptyCreateForm());
	let createFileInput = $state(null);
	let createAvatarUploading = $state(false);
	let creating = $state(false);
	let sendWelcome = $state(false);
	let welcomeSubject = $state(DEFAULT_WELCOME_SUBJECT);
	let welcomeMessage = $state(DEFAULT_WELCOME_BODY);
	let welcomeScheduleMode = $state('now');
	let welcomeSendAt = $state('');
	let orderEditing = $state(null);
	let orderSaving = $state(false);
	let deleteConfirmOpen = $state(false);
	let deletingAccount = $state(false);

	onMount(() => {
		const savedView = getUiPreference('accounts.view', 'grid');
		if (savedView === 'table' || savedView === 'grid') view = savedView;
		const savedColumns = Number(getUiPreference('accounts.gridColumns', 4));
		if ([3, 4, 5, 6].includes(savedColumns)) gridColumns = savedColumns;
		preferencesReady = true;
	});

	$effect(() => {
		if (!preferencesReady) return;
		setUiPreferences({
			'accounts.view': view,
			'accounts.gridColumns': gridColumns
		});
	});

	function emptyCreateForm() {
		return {
			username: '',
			avatar: '',
			email: '',
			first_name: '',
			last_name: '',
			phone: '',
			roles: []
		};
	}

	function cleanEmail(value) {
		return String(value || '').trim().toLowerCase();
	}

	function formatSeniority(value) {
		if (!value) return '';
		const date = new Date(String(value).replace(' ', 'T'));
		if (Number.isNaN(date.getTime())) return '';
		const now = new Date();
		const diffDays = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 86400000));
		if (diffDays < 1) return "Aujourd’hui";
		if (diffDays === 1) return '1 jour';
		let months =
			(now.getFullYear() - date.getFullYear()) * 12 + (now.getMonth() - date.getMonth());
		if (now.getDate() < date.getDate()) months -= 1;
		months = Math.max(0, months);
		if (months < 1) return `${diffDays} jour${diffDays > 1 ? 's' : ''}`;
		if (months < 12) return `${months} mois`;
		const years = Math.floor(months / 12);
		const remainingMonths = months % 12;
		return remainingMonths
			? `${years} an${years > 1 ? 's' : ''} et ${remainingMonths} mois`
			: `${years} an${years > 1 ? 's' : ''}`;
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

	function roleTooltip(role) {
		return `${role.label} — ${role.description}`;
	}

	function rolePillClass(roleId) {
		if (roleId === 'admin') return 'border-violet-200 bg-violet-50 text-violet-800';
		if (roleId === 'editorial') return 'border-sky-200 bg-sky-50 text-sky-800';
		if (roleId === 'boutique') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
		if (roleId === 'support') return 'border-amber-200 bg-amber-50 text-amber-800';
		if (roleId === 'eleve') return 'border-rose-200 bg-rose-50 text-rose-800';
		return 'border-blue-200 bg-blue-50 text-blue-800';
	}

	function orderStatusPillClass(status) {
		if (status === 'paid') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
		if (status === 'cancelled') return 'border-red-200 bg-red-50 text-red-700';
		if (status === 'refunded') return 'border-orange-200 bg-orange-50 text-orange-800';
		return 'border-amber-200 bg-amber-50 text-amber-800';
	}

	function initialsFrom(firstName, lastName, username, email) {
		const fromName = `${firstName || ''} ${lastName || ''}`
			.trim()
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part[0])
			.join('');
		if (fromName) return fromName.toUpperCase();
		const source = String(username || email || '').split('@')[0].replace(/[^a-zA-Z0-9]/g, '');
		return (source.slice(0, 2) || '?').toUpperCase();
	}

	function mediaUrl(record) {
		if (!record) return '';
		if (record.url) return record.url;
		if (record.file) {
			const collection = record.collectionId || record.collectionName || 'media';
			return `/pb/api/files/${collection}/${record.id}/${record.file}`;
		}
		return '';
	}

	function enrichAccount(account, stats, orderList, fallbackOnly) {
		const email = cleanEmail(account.email);
		const username = String(account.username || '').trim().replace(/^@+/, '');
		const first_name = account.first_name || stats?.firstname || '';
		const last_name = account.last_name || stats?.name || '';
		const phone = account.phone || stats?.phone || '';
		const roles = normalizeMemberRoles(account.roles, []);
		const recordId = account.id || '';
		const accountOrders = Array.isArray(orderList) ? orderList : [];
		const paidOrders = accountOrders.filter((order) => order?.status === 'paid');
		const pendingOrders = accountOrders.filter((order) => order?.status === 'pending');
		return {
			...account,
			email,
			username,
			first_name,
			last_name,
			phone,
			roles,
			staff: roles.some((role) => STAFF_ROLE_IDS.includes(role)),
			recordId,
			key: recordId || `email:${email}`,
			display_name: [first_name, last_name].filter(Boolean).join(' ') || username || email,
			initials: initialsFrom(first_name, last_name, username, email),
			deliveryComplete: Boolean(account.deliveryComplete),
			avatar: String(account.avatar || '').trim(),
			seniority: formatSeniority(account.created),
			appointment: stats || null,
			orders: accountOrders,
			orderCount: accountOrders.length,
			orderPaidCount: paidOrders.length,
			orderPaidTotal: paidOrders.reduce((sum, order) => sum + Number(order.amount_cents || 0), 0),
			orderPendingCount: pendingOrders.length,
			orderPendingTotal: pendingOrders.reduce(
				(sum, order) => sum + Number(order.amount_cents || 0),
				0
			),
			isClient: roles.includes('client') || accountOrders.length > 0,
			fallbackOnly: Boolean(fallbackOnly)
		};
	}

	const ordersByEmail = $derived.by(() => {
		const map = new Map();
		for (const order of orders || []) {
			const email = cleanEmail(order?.email);
			if (!email) continue;
			const list = map.get(email) || [];
			list.push(order);
			map.set(email, list);
		}
		for (const list of map.values()) {
			list.sort((a, b) =>
				String(b?.created || '').localeCompare(String(a?.created || ''))
			);
		}
		return map;
	});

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
			list.push(
				enrichAccount(
					account,
					statsByEmail.get(email) || null,
					ordersByEmail.get(email) || [],
					false
				)
			);
		}
		for (const row of members || []) {
			const email = cleanEmail(row?.email);
			if (!email || seen.has(email)) continue;
			seen.add(email);
			list.push(
				enrichAccount(
					{
						email,
						roles: ['eleve'],
						country: 'France',
						last_login_at: ''
					},
					row,
					ordersByEmail.get(email) || [],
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
			clients: list.filter((account) => account.roles.includes('client')).length,
			eleves: list.filter((account) => account.roles.includes('eleve')).length,
			staff: list.filter((account) => account.staff).length,
			deliveryComplete: list.filter((account) => account.deliveryComplete).length,
			incomplete: list.filter((account) => !account.deliveryComplete).length,
			confirmedAppointments: list.reduce(
				(sum, account) => sum + Number(account.appointment?.confirmedCount || 0),
				0
			),
			upcomingCourses: list.filter((account) => Boolean(account.appointment?.nextDate)).length,
			coursesPaid: list.reduce(
				(sum, account) => sum + Number(account.appointment?.paidTotal || 0),
				0
			),
			shopRevenue: list.reduce((sum, account) => sum + Number(account.orderPaidTotal || 0), 0),
			orderCount: list.reduce((sum, account) => sum + Number(account.orderCount || 0), 0),
			paidOrderCount: list.reduce((sum, account) => sum + Number(account.orderPaidCount || 0), 0)
		};
	});

	const filtered = $derived.by(() => {
		const query = search.trim().toLowerCase();
		if (!query) return combinedAccounts;
		return combinedAccounts.filter((account) => {
			const haystack = [
				account.display_name,
				account.username,
				account.email,
				account.phone,
				account.address_line1,
				account.address_line2,
				account.postal_code,
				account.city,
				...(account.roles || []).map(roleLabel),
				...(account.appointment?.courses || []),
				account.appointment?.lastReference,
				...(account.orders || []).map((order) => order.reference)
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase();
			return haystack.includes(query);
		});
	});

	const selectedAccount = $derived(
		combinedAccounts.find((account) => account.key === selectedKey) || null
	);
	const selectedIsSelf = $derived(
		Boolean(selectedAccount && currentEmail) &&
			cleanEmail(selectedAccount.email) === cleanEmail(currentEmail)
	);

	const tableRows = $derived(
		filtered.map((account) => {
			const appointment = account.appointment;
			return {
				...account,
				id: account.key,
				roles_search: account.roles.map(roleLabel).join(' '),
				delivery_label: account.deliveryComplete ? 'Fiche complète' : 'Fiche à compléter',
				seniority_display: account.seniority,
				orders_count: Number(account.orderCount || 0),
				orders_paid_amount: Number(account.orderPaidTotal || 0),
				appointments_count: Number(appointment?.confirmedCount || 0),
				appointments_total: Number(appointment?.totalCount || 0),
				appointments_paid_amount: Number(appointment?.paidTotal || 0),
				upcoming_date: appointment?.nextDate || '',
				next_course: appointment?.nextCourse || '',
				last_date: appointment?.lastDate || '',
				last_course: appointment?.lastCourse || '',
				last_login_display: account.last_login_at ? formatDateTime(account.last_login_at) : '',
				created_display: account.created ? formatDateTime(account.created) : ''
			};
		})
	);

	function textCellFormatter(cell) {
		const value = String(cell.getValue() ?? '').trim();
		return value ? escapeHtml(value) : '<span class="cem-tab-muted">—</span>';
	}

	function dateCellFormatter(cell) {
		const value = String(cell.getValue() ?? '').trim();
		return value
			? escapeHtml(formatDateShort(value))
			: '<span class="cem-tab-muted">—</span>';
	}

	function moneyCellFormatter(cell) {
		const value = Number(cell.getValue() || 0);
		if (!value) return '<span class="cem-tab-muted">—</span>';
		return escapeHtml(formatPrice(value, 'eur'));
	}

	function countCellFormatter(cell) {
		const value = Number(cell.getValue() || 0);
		return value ? String(value) : '<span class="cem-tab-muted">—</span>';
	}

	function avatarCellFormatter(cell) {
		const row = cell.getData();
		if (row.avatar) {
			return `<img src="${escapeHtml(row.avatar)}" alt="" class="cem-account-tab-avatar" loading="lazy" />`;
		}
		return `<span class="cem-account-tab-avatar cem-account-tab-avatar-fallback">${escapeHtml(row.initials || '?')}</span>`;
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
		}">${complete ? 'Fiche complète' : 'Fiche à compléter'}</span>`;
	}

	const tableColumns = [
		{
			title: 'N°',
			field: '_num',
			formatter: 'rownum',
			headerSort: false,
			headerFilter: false,
			hozAlign: 'right',
			width: 56,
			resizable: false
		},
		{
			title: '',
			field: '_select',
			headerSort: false,
			headerFilter: false,
			width: 42,
			minWidth: 42,
			resizable: false
		},
		{
			title: 'Photo',
			field: 'avatar',
			headerSort: false,
			headerFilter: false,
			width: 64,
			hozAlign: 'center',
			resizable: false,
			formatter: avatarCellFormatter
		},
		{
			title: 'Nom d’utilisateur',
			field: 'username',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Nom d’utilisateur',
			width: 155,
			formatter: textCellFormatter
		},
		{
			title: 'Prénom',
			field: 'first_name',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Prénom',
			width: 125,
			formatter: textCellFormatter
		},
		{
			title: 'Nom',
			field: 'last_name',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Nom',
			width: 135,
			formatter: textCellFormatter
		},
		{
			title: 'E-mail',
			field: 'email',
			headerFilter: 'input',
			headerFilterPlaceholder: 'E-mail',
			width: 215,
			formatter: textCellFormatter
		},
		{
			title: 'Téléphone',
			field: 'phone',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Téléphone',
			width: 130,
			formatter: textCellFormatter
		},
		{
			title: 'Adresse',
			field: 'address_line1',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Adresse',
			width: 190,
			formatter: textCellFormatter
		},
		{
			title: 'Code postal',
			field: 'postal_code',
			headerFilter: 'input',
			headerFilterPlaceholder: 'CP',
			width: 95,
			formatter: textCellFormatter
		},
		{
			title: 'Ville',
			field: 'city',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Ville',
			width: 130,
			formatter: textCellFormatter
		},
		{
			title: 'Rôles',
			field: 'roles_search',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Rôle',
			width: 170,
			formatter: rolesCellFormatter
		},
		{
			title: 'Fiche',
			field: 'delivery_label',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Fiche',
			width: 132,
			formatter: deliveryCellFormatter
		},
		{
			title: 'Commandes',
			field: 'orders_count',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Nb',
			width: 95,
			hozAlign: 'center',
			formatter: countCellFormatter
		},
		{
			title: 'Achats boutique',
			field: 'orders_paid_amount',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Montant',
			width: 125,
			hozAlign: 'right',
			formatter: moneyCellFormatter
		},
		{
			title: 'RDV confirmés',
			field: 'appointments_count',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Nb',
			width: 110,
			hozAlign: 'center',
			formatter: countCellFormatter
		},
		{
			title: 'RDV total',
			field: 'appointments_total',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Nb',
			width: 92,
			hozAlign: 'center',
			formatter: countCellFormatter
		},
		{
			title: 'Total réglé cours',
			field: 'appointments_paid_amount',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Montant',
			width: 130,
			hozAlign: 'right',
			formatter: moneyCellFormatter
		},
		{
			title: 'Prochaine date',
			field: 'upcoming_date',
			headerFilter: 'input',
			headerFilterPlaceholder: 'AAAA-MM-JJ',
			width: 130,
			formatter: dateCellFormatter
		},
		{
			title: 'Prochain cours',
			field: 'next_course',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Cours',
			width: 165,
			formatter: textCellFormatter
		},
		{
			title: 'Dernière date',
			field: 'last_date',
			headerFilter: 'input',
			headerFilterPlaceholder: 'AAAA-MM-JJ',
			width: 130,
			formatter: dateCellFormatter
		},
		{
			title: 'Dernier cours',
			field: 'last_course',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Cours',
			width: 160,
			formatter: textCellFormatter
		},
		{
			title: 'Dernière connexion',
			field: 'last_login_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'AAAA-MM-JJ',
			width: 150,
			formatter: textCellFormatter
		},
		{
			title: 'Compte créé',
			field: 'created_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'AAAA-MM-JJ',
			width: 150,
			formatter: textCellFormatter
		},
		{
			title: 'Ancienneté',
			field: 'seniority_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Ancienneté',
			width: 120,
			formatter: textCellFormatter
		}
	];

	function selectAccount(key) {
		if (selectedKey !== key) {
			profileEditing = null;
			orderEditing = null;
			deleteConfirmOpen = false;
		}
		selectedKey = key || '';
		selectedIds = key ? [key] : [];
	}

	function handleSelectionChange(ids) {
		const nextIds = Array.isArray(ids) ? ids : [];
		if (!nextIds.length) {
			selectAccount('');
			return;
		}
		selectAccount(nextIds[nextIds.length - 1]);
	}

	function rolesOf(account) {
		return normalizeMemberRoles(drafts[account.recordId] ?? account.roles, []);
	}

	function canEditRolesFor(account) {
		if (!canManageRoles || !account?.recordId) return false;
		if (account.email && currentEmail && cleanEmail(account.email) === cleanEmail(currentEmail)) {
			return false;
		}
		if ((account.roles || []).includes('admin') && !allowedRoles.includes('admin')) {
			return false;
		}
		return true;
	}

	function canEditRoleFor(account, roleId) {
		return canEditRolesFor(account) && allowedRoles.includes(roleId);
	}

	function canResetStaffFor(account) {
		if (!canManage || !canEditRolesFor(account)) return false;
		const targetStaffRoles = rolesOf(account).filter((role) => STAFF_ROLE_IDS.includes(role));
		return (
			targetStaffRoles.length > 0 &&
			targetStaffRoles.every((role) => allowedRoles.includes(role))
		);
	}

	function toggleRole(account, roleId, checked) {
		if (!canEditRoleFor(account, roleId) || savingId) return;
		const current = new Set(rolesOf(account));
		if (checked) current.add(roleId);
		else current.delete(roleId);
		const roles = Array.from(current);
		drafts = { ...drafts, [account.recordId]: roles };
		void applyRoles(account, roles);
	}

	async function applyRoles(account, roles) {
		savingId = account.recordId;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: account.recordId, roles })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Mise à jour impossible.');
			notify.success(`Rôles mis à jour pour ${account.email}.`);
			await onupdate?.();
			cancelDraft(account);
		} catch (error) {
			cancelDraft(account);
			notify.error(error?.message || 'Mise à jour impossible.');
		} finally {
			savingId = '';
		}
	}

	function cancelDraft(account) {
		if (!account.recordId) return;
		drafts = Object.fromEntries(
			Object.entries(drafts).filter(([key]) => key !== account.recordId)
		);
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
		if (!canResetStaffFor(account)) {
			notify.error('Vous ne pouvez pas retirer ces rôles staff.');
			return;
		}
		if (
			!confirm(
				`Retirer tous les rôles staff de ${account.email} ? Les rôles Client et Élève seront conservés.`
			)
		) {
			return;
		}
		resettingId = account.recordId;
		try {
			const roles = rolesOf(account).filter((role) => !STAFF_ROLE_IDS.includes(role));
			const res = await fetch('/api/admin/members', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: account.recordId, roles })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Mise à jour impossible.');
			notify.success(`Accès staff retirés pour ${account.email}.`);
			await onupdate?.();
			cancelDraft(account);
		} catch (error) {
			notify.error(error?.message || 'Mise à jour impossible.');
		} finally {
			resettingId = '';
		}
	}

	async function deleteAccount(account) {
		if (!canManage || !account?.recordId || deletingAccount) return;
		if (selectedIsSelf) {
			notify.error('Impossible de supprimer votre propre compte depuis la liste des comptes.');
			return;
		}
		deletingAccount = true;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: account.recordId })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Suppression impossible.');
			notify.success(`Compte ${account.email} supprimé.`);
			deleteConfirmOpen = false;
			selectAccount('');
			await onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Suppression impossible.');
		} finally {
			deletingAccount = false;
		}
	}

	function startProfileEdit(account) {
		profileEditing = {
			username: account.username || '',
			avatar: account.avatar || '',
			first_name: account.first_name || '',
			last_name: account.last_name || '',
			phone: account.phone || '',
			address_line1: account.address_line1 || '',
			address_line2: account.address_line2 || '',
			postal_code: account.postal_code || '',
			city: account.city || '',
			country: account.country || 'France',
			delivery_notes: account.delivery_notes || ''
		};
	}

	async function uploadAvatar(file) {
		if (!(file instanceof File)) return '';
		if (!file.type.startsWith('image/')) {
			throw new Error('Seules les images sont acceptées.');
		}
		const form = new FormData();
		form.append('file', file, file.name);
		form.append('name', file.name);
		form.append('alt', `Photo de profil ${file.name.replace(/\.[a-z0-9]+$/i, '')}`);
		form.append('folder', 'avatars');
		const res = await fetch('/api/admin/media', { method: 'POST', body: form });
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message || 'Téléversement impossible.');
		return mediaUrl(data?.record);
	}

	async function onProfileAvatarSelected(event) {
		const input = event.currentTarget;
		const file = input?.files?.[0];
		if (!file || !profileEditing) return;
		profileAvatarUploading = true;
		try {
			const url = await uploadAvatar(file);
			if (url) {
				profileEditing.avatar = url;
				notify.success('Image de profil ajoutée.');
			}
		} catch (error) {
			notify.error(error?.message || 'Téléversement impossible.');
		} finally {
			profileAvatarUploading = false;
			if (input) input.value = '';
		}
	}

	async function saveProfile(event) {
		event.preventDefault();
		if (!selectedAccount?.recordId || !profileEditing || profileSaving) return;
		profileSaving = true;
		const targetId = selectedAccount.recordId;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					id: targetId,
					action: 'profile',
					profile: profileEditing
				})
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Enregistrement impossible.');
			notify.success(`Informations mises à jour pour ${selectedAccount.email}.`);
			profileEditing = null;
			await onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Enregistrement impossible.');
		} finally {
			profileSaving = false;
		}
	}

	function openOrderEditor(order) {
		if (!order?.id) return;
		orderEditing = {
			id: order.id,
			reference: order.reference || '',
			fulfillment_status: order.fulfillment_status || 'pending',
			tracking_number: order.tracking_number || '',
			tracking_url: order.tracking_url || ''
		};
	}

	async function saveOrder(event) {
		event?.preventDefault?.();
		if (!orderEditing || orderSaving) return;
		orderSaving = true;
		try {
			const res = await fetch('/api/admin/shop/orders', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(orderEditing)
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Enregistrement impossible.');
			notify.success('Suivi de la commande mis à jour.');
			orderEditing = null;
			await onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Enregistrement impossible.');
		} finally {
			orderSaving = false;
		}
	}

	function defaultWelcomeScheduleValue() {
		const date = new Date(Date.now() + 60 * 60 * 1000);
		date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0);
		const pad = (value) => String(value).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
	}

	function openCreate() {
		createForm = emptyCreateForm();
		sendWelcome = false;
		welcomeSubject = DEFAULT_WELCOME_SUBJECT;
		welcomeMessage = DEFAULT_WELCOME_BODY;
		welcomeScheduleMode = 'now';
		welcomeSendAt = defaultWelcomeScheduleValue();
		createOpen = true;
	}

	function toggleCreateRole(roleId) {
		if (!allowedRoles.includes(roleId)) return;
		const current = new Set(createForm.roles || []);
		if (current.has(roleId)) current.delete(roleId);
		else current.add(roleId);
		createForm = { ...createForm, roles: Array.from(current) };
	}

	async function onCreateAvatarSelected(event) {
		const input = event.currentTarget;
		const file = input?.files?.[0];
		if (!file) return;
		createAvatarUploading = true;
		try {
			const url = await uploadAvatar(file);
			if (url) {
				createForm = { ...createForm, avatar: url };
				notify.success('Image de profil ajoutée.');
			}
		} catch (error) {
			notify.error(error?.message || 'Téléversement impossible.');
		} finally {
			createAvatarUploading = false;
			if (input) input.value = '';
		}
	}

	async function submitCreate(event) {
		event.preventDefault();
		if (creating) return;
		const email = cleanEmail(createForm.email);
		if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
			notify.error('Adresse e-mail invalide.');
			return;
		}
		let welcomePayload = null;
		if (sendWelcome) {
			const subject = welcomeSubject.trim();
			const message = welcomeMessage.trim();
			if (!subject || !message) {
				notify.error('L’objet et le message de bienvenue sont obligatoires.');
				return;
			}
			if (welcomeScheduleMode === 'later') {
				const when = new Date(welcomeSendAt);
				if (!Number.isFinite(when.getTime()) || when.getTime() < Date.now() + 30000) {
					notify.error('Choisissez une date et une heure futures pour l’envoi différé.');
					return;
				}
				welcomePayload = {
					subject,
					message,
					scheduled: true,
					sendAt: when.toISOString()
				};
			} else {
				welcomePayload = { subject, message, scheduled: false };
			}
		}
		creating = true;
		try {
			const res = await fetch('/api/admin/members', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					email,
					username: createForm.username,
					avatar: createForm.avatar,
					first_name: createForm.first_name,
					last_name: createForm.last_name,
					phone: createForm.phone,
					roles: (createForm.roles || []).filter((role) => allowedRoles.includes(role)),
					welcome: welcomePayload
				})
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Création impossible.');
			const member = payload?.member;
			const welcome = payload?.welcome;
			if (welcome?.scheduled) {
				notify.success(
					`Compte ${member?.email || email} créé. E-mail de bienvenue programmé pour le ${formatDateTime(welcome.sendAt)}.`
				);
			} else if (welcome && welcome.sent === false) {
				notify.warning(
					`Compte ${member?.email || email} créé, mais l’e-mail de bienvenue n’a pas pu être envoyé${welcome.error ? ` : ${welcome.error}` : '.'}`
				);
			} else if (welcome?.sent) {
				notify.success(
					`Compte ${member?.email || email} créé et e-mail de bienvenue envoyé.`
				);
			} else {
				notify.success(`Compte ${member?.email || email} créé.`);
			}
			createOpen = false;
			createForm = emptyCreateForm();
			sendWelcome = false;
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
		<p class="mt-1 text-xs text-black-500">
			{stats.clients} client{stats.clients > 1 ? 's' : ''} · {stats.eleves} élève{stats.eleves > 1
				? 's'
				: ''} · {stats.staff} équipe
		</p>
	</div>
	<div class="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-blue-800">Clients</p>
		<p class="mt-2 text-2xl font-semibold text-blue-900" style="font-size:1.6rem;line-height:1.2">
			{stats.clients}
		</p>
		<p class="mt-1 text-xs text-blue-800/80">ont passé une commande boutique</p>
	</div>
	<div class="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-rose-800">Élèves</p>
		<p class="mt-2 text-2xl font-semibold text-rose-900" style="font-size:1.6rem;line-height:1.2">
			{stats.eleves}
		</p>
		<p class="mt-1 text-xs text-rose-800/80">ont participé à un cours</p>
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
			Rendez-vous confirmés
		</p>
		<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">
			{stats.confirmedAppointments}
		</p>
		<p class="mt-1 text-xs text-emerald-800/80">tous comptes confondus</p>
	</div>
	<div class="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-sky-800">
			Avec un cours à venir
		</p>
		<p class="mt-2 text-2xl font-semibold text-sky-900" style="font-size:1.6rem;line-height:1.2">
			{stats.upcomingCourses}
		</p>
		<p class="mt-1 text-xs text-sky-800/80">prochain rendez-vous planifié</p>
	</div>
	<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">
			Total réglé cours
		</p>
		<p class="mt-2 text-xl font-semibold text-emerald-900" style="font-size:1.4rem;line-height:1.2">
			{formatPrice(stats.coursesPaid, 'eur')}
		</p>
		<p class="mt-1 text-xs text-emerald-800/80">paiements de cours encaissés</p>
	</div>
	<div class="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-amber-800">
			Chiffre d’affaires boutique
		</p>
		<p class="mt-2 text-xl font-semibold text-amber-900" style="font-size:1.4rem;line-height:1.2">
			{formatPrice(stats.shopRevenue, 'eur')}
		</p>
		<p class="mt-1 text-xs text-amber-800/80">
			{stats.paidOrderCount} commande{stats.paidOrderCount > 1 ? 's' : ''} payée{stats.paidOrderCount >
			1
				? 's'
				: ''} sur {stats.orderCount}
		</p>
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
					placeholder="Rechercher un compte (nom, utilisateur, e-mail, ville, rôle, commande, cours…)"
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
							{#if account.avatar}
								<img
									src={account.avatar}
									alt=""
									class="cem-account-avatar"
									loading="lazy"
								/>
							{:else}
								<span class="cem-account-avatar">{account.initials}</span>
							{/if}
							<span class="min-w-0 flex-1">
								<span class="cem-account-card-name block" title={account.display_name}>
									{account.display_name}
								</span>
								<span class="cem-account-card-username block">
									{account.username ? `@${account.username}` : 'Sans nom d’utilisateur'}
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
								{account.deliveryComplete ? 'Fiche complète' : 'Fiche à compléter'}
							</span>
							{#if account.seniority}
								<span>Ancienneté : {account.seniority}</span>
							{/if}
							{#if account.orderCount}
								<span>
									{account.orderCount} commande{account.orderCount > 1 ? 's' : ''} · {formatPrice(
										account.orderPaidTotal,
										'eur'
									)}
								</span>
							{/if}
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
						Choisissez d’abord un compte dans le tableau ou la grille pour consulter sa fiche,
						modifier ses informations ou lancer une action.
					</p>
				</div>
			{:else}
				<header class="border-b border-black/10 p-4">
					<div class="flex items-start gap-3">
						{#if selectedAccount.avatar}
							<img
								src={selectedAccount.avatar}
								alt=""
								class="cem-account-avatar cem-account-avatar-lg"
								loading="lazy"
							/>
						{:else}
							<span class="cem-account-avatar cem-account-avatar-lg">{selectedAccount.initials}</span>
						{/if}
						<div class="min-w-0 flex-1">
							<p class="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-black-500">
								Compte sélectionné
							</p>
							<h2
								class="mt-1 truncate text-base font-semibold text-black-950"
								title={selectedAccount.display_name}
							>
								{selectedAccount.display_name}
							</h2>
							<p class="mt-0.5 truncate text-xs text-black-500">
								{#if selectedAccount.username}@{selectedAccount.username}{/if}
								{#if selectedAccount.username}<span class="mx-1">·</span>{/if}
								<span class="break-all">{selectedAccount.email}</span>
							</p>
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
					<section>
						<div class="flex items-center justify-between gap-2">
							<h3 class="text-xs font-semibold text-black-900">Informations du compte</h3>
							{#if canManage && selectedAccount.recordId && !profileEditing}
								<button
									type="button"
									class="cem-admin-btn !px-2.5 !py-1.5"
									onclick={() => startProfileEdit(selectedAccount)}
								>
									<Icon name="edit" size={13} /> Modifier
								</button>
							{/if}
						</div>

						{#if profileEditing}
							<form class="mt-3 grid gap-2.5" onsubmit={saveProfile}>
								<div class="flex items-center gap-3 rounded-xl border border-black/10 bg-black-50/40 p-2.5">
									{#if profileEditing.avatar}
										<img src={profileEditing.avatar} alt="" class="cem-account-avatar cem-account-avatar-lg" />
									{:else}
										<span class="cem-account-avatar cem-account-avatar-lg">{selectedAccount.initials}</span>
									{/if}
									<div class="flex flex-1 flex-wrap items-center gap-2">
										<button
											type="button"
											class="cem-admin-btn !px-2.5 !py-1.5"
											disabled={profileAvatarUploading}
											onclick={() => profileFileInput?.click()}
										>
											<Icon name="upload" size={13} />
											{profileAvatarUploading ? 'Envoi…' : 'Image de profil'}
										</button>
										{#if profileEditing.avatar}
											<button
												type="button"
												class="cem-admin-btn !px-2.5 !py-1.5"
												onclick={() => (profileEditing.avatar = '')}
											>
												Retirer
											</button>
										{/if}
									</div>
									<input
										bind:this={profileFileInput}
										type="file"
										accept="image/*"
										class="hidden"
										onchange={onProfileAvatarSelected}
									/>
								</div>
								<label class="block">
									<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Nom d’utilisateur</span>
									<input
										type="text"
										class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
										placeholder="ex. camille.mosaique"
										bind:value={profileEditing.username}
									/>
								</label>
								<div class="grid grid-cols-2 gap-2">
									<label class="block">
										<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Prénom</span>
										<input
											type="text"
											class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
											bind:value={profileEditing.first_name}
										/>
									</label>
									<label class="block">
										<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Nom</span>
										<input
											type="text"
											class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
											bind:value={profileEditing.last_name}
										/>
									</label>
								</div>
								<label class="block">
									<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Téléphone</span>
									<input
										type="tel"
										class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
										bind:value={profileEditing.phone}
									/>
								</label>
								<label class="block">
									<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Adresse</span>
									<input
										type="text"
										class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
										bind:value={profileEditing.address_line1}
									/>
								</label>
								<label class="block">
									<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Complément d’adresse</span>
									<input
										type="text"
										class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
										bind:value={profileEditing.address_line2}
									/>
								</label>
								<div class="grid grid-cols-2 gap-2">
									<label class="block">
										<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Code postal</span>
										<input
											type="text"
											class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
											bind:value={profileEditing.postal_code}
										/>
									</label>
									<label class="block">
										<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Ville</span>
										<input
											type="text"
											class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
											bind:value={profileEditing.city}
										/>
									</label>
								</div>
								<label class="block">
									<span class="mb-1 block text-[0.68rem] font-medium text-black-700">Pays</span>
									<input
										type="text"
										class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
										bind:value={profileEditing.country}
									/>
								</label>
								<label class="block">
									<span class="mb-1 block text-[0.68rem] font-medium text-black-700">
										Instructions de livraison
									</span>
									<textarea
										rows="2"
										class="w-full rounded-xl border border-black/10 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
										bind:value={profileEditing.delivery_notes}
									></textarea>
								</label>
								<div class="flex flex-wrap justify-end gap-2">
									<button
										type="button"
										class="cem-admin-btn"
										disabled={profileSaving}
										onclick={() => (profileEditing = null)}
									>
										Annuler
									</button>
									<button type="submit" class="cem-admin-btn is-primary" disabled={profileSaving}>
										<Icon name="save" size={13} />
										{profileSaving ? 'Enregistrement…' : 'Enregistrer'}
									</button>
								</div>
							</form>
						{:else}
							<dl class="mt-2 grid gap-1.5 text-[0.7rem] leading-5">
								<div class="flex items-start justify-between gap-2">
									<dt class="text-black-400">Nom d’utilisateur</dt>
									<dd class="text-right font-medium text-black-700">
										{selectedAccount.username ? `@${selectedAccount.username}` : '—'}
									</dd>
								</div>
								{#if selectedAccount.phone}
									<div class="flex items-start justify-between gap-2">
										<dt class="text-black-400">Téléphone</dt>
										<dd class="text-right font-medium text-black-700">{selectedAccount.phone}</dd>
									</div>
								{/if}
								<div class="flex items-start justify-between gap-2">
									<dt class="text-black-400">Fiche</dt>
									<dd class={selectedAccount.deliveryComplete ? 'text-right font-medium text-emerald-700' : 'text-right font-medium text-amber-700'}>
										{selectedAccount.deliveryComplete ? 'Fiche complète' : 'Fiche à compléter'}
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
										<dt class="text-black-400">Paiements cours</dt>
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
								{#if selectedAccount.seniority}
									<div class="flex items-start justify-between gap-2">
										<dt class="text-black-400">Ancienneté</dt>
										<dd class="text-right font-medium text-black-700">
											{selectedAccount.seniority}
										</dd>
									</div>
								{/if}
							</dl>
						{/if}
					</section>

										{#if selectedAccount.isClient}
						<section class="border-t border-black/10 pt-4">
							<div class="flex items-center justify-between gap-2">
								<h3 class="text-xs font-semibold text-black-900">Commandes boutique</h3>
								<span class="text-[0.64rem] text-black-500">
									{selectedAccount.orderCount} commande{selectedAccount.orderCount > 1 ? 's' : ''}
									{#if selectedAccount.orderPaidTotal}
										· {formatPrice(selectedAccount.orderPaidTotal, 'eur')}
									{/if}
								</span>
							</div>
							<div class="cem-account-mini-stats mt-2">
								<div class="cem-account-mini-stat">
									<p class="cem-account-mini-stat-label">Commandes</p>
									<p class="cem-account-mini-stat-value">{selectedAccount.orderCount}</p>
								</div>
								<div class="cem-account-mini-stat">
									<p class="cem-account-mini-stat-label">Payées</p>
									<p class="cem-account-mini-stat-value">{selectedAccount.orderPaidCount}</p>
								</div>
								<div class="cem-account-mini-stat">
									<p class="cem-account-mini-stat-label">Total payé</p>
									<p class="cem-account-mini-stat-value">
										{formatPrice(selectedAccount.orderPaidTotal, 'eur')}
									</p>
								</div>
							</div>
							{#if selectedAccount.orderPendingCount > 0}
								<p class="mt-1.5 text-[0.64rem] text-amber-700">
									{selectedAccount.orderPendingCount} commande{selectedAccount.orderPendingCount > 1
										? 's'
										: ''} en attente · {formatPrice(selectedAccount.orderPendingTotal, 'eur')}
								</p>
							{/if}
							{#if selectedAccount.orders.length === 0}
								<p class="mt-2 rounded-xl border border-dashed border-black/10 px-3 py-3 text-[0.66rem] leading-4 text-black-500">
									Aucune commande passée sur la boutique.
								</p>
							{:else}
								<div class="mt-2 grid gap-2">
									{#each selectedAccount.orders.slice(0, 3) as order (order.id || order.reference)}
										<div class="cem-account-order-card">
											<div class="flex items-start justify-between gap-2">
												<div class="min-w-0">
													<p class="truncate text-[0.7rem] font-semibold text-black-900">
														{order.reference || 'Commande'}
													</p>
													<p class="mt-0.5 text-[0.64rem] text-black-500">
														{order.created ? formatDateTime(order.created) : '—'} ·
														{formatPrice(order.amount_cents || 0, order.currency || 'eur')}
													</p>
												</div>
												<span class="cem-admin-pill {orderStatusPillClass(order.status)}">
													{orderPaymentLabel(order.status)}
												</span>
											</div>
											<div class="mt-2 flex flex-wrap items-center justify-between gap-2">
												<div class="flex flex-wrap items-center gap-1.5">
													<span class="cem-admin-pill border-sky-200 bg-sky-50 text-sky-800">
														{orderFulfillmentLabel(order.fulfillment_status)}
													</span>
													{#if order.tracking_number}
														<span class="text-[0.62rem] text-black-500">
															Suivi : {order.tracking_number}
														</span>
													{/if}
												</div>
												<div class="flex items-center gap-1.5">
													{#if order.payment_token && order.reference}
														<a
															href={`/paiement/${encodeURIComponent(order.reference)}?token=${encodeURIComponent(order.payment_token)}`}
															target="_blank"
															rel="noopener"
															class="cem-admin-btn !px-2 !py-1"
															title="Ouvrir la page de la commande"
														>
															Voir
														</a>
													{/if}
													{#if canManage}
														<button
															type="button"
															class="cem-admin-btn !px-2 !py-1"
															onclick={() => openOrderEditor(order)}
														>
															Suivi
														</button>
													{/if}
												</div>
											</div>
										</div>
									{/each}
									{#if selectedAccount.orders.length > 3}
										<p class="text-[0.64rem] text-black-500">
											+ {selectedAccount.orders.length - 3} autre{selectedAccount.orders.length - 3 >
											1
												? 's'
												: ''} commande{selectedAccount.orders.length - 3 > 1 ? 's' : ''}.
										</p>
									{/if}
								</div>
							{/if}
						</section>
					{/if}

					{#if selectedAccount.appointment || selectedAccount.roles.includes('eleve')}
						<section class="border-t border-black/10 pt-4">
							<div class="flex items-center justify-between gap-2">
								<h3 class="text-xs font-semibold text-black-900">Cours</h3>
								<span class="text-[0.64rem] text-black-500">
									{selectedAccount.appointment?.confirmedCount || 0} confirmé{selectedAccount.appointment?.confirmedCount > 1
										? 's'
										: ''}
								</span>
							</div>
							<div class="cem-account-mini-stats mt-2">
								<div class="cem-account-mini-stat">
									<p class="cem-account-mini-stat-label">Cours confirmés</p>
									<p class="cem-account-mini-stat-value">
										{selectedAccount.appointment?.confirmedCount || 0}
									</p>
								</div>
								<div class="cem-account-mini-stat">
									<p class="cem-account-mini-stat-label">Total cours</p>
									<p class="cem-account-mini-stat-value">
										{selectedAccount.appointment?.totalCount || 0}
									</p>
								</div>
								<div class="cem-account-mini-stat">
									<p class="cem-account-mini-stat-label">Total réglé</p>
									<p class="cem-account-mini-stat-value">
										{formatPrice(selectedAccount.appointment?.paidTotal || 0, 'eur')}
									</p>
								</div>
							</div>
							{#if selectedAccount.appointment?.nextDate}
								<p class="mt-2 text-[0.66rem] text-sky-800">
									Prochain cours : {formatDateShort(selectedAccount.appointment.nextDate)} ·
									{selectedAccount.appointment.nextCourse || 'Cours'}
								</p>
							{/if}
							{#if selectedAccount.appointment?.lastDate}
								<p class="mt-1 text-[0.66rem] text-black-500">
									Dernier cours : {formatDateShort(selectedAccount.appointment.lastDate)} ·
									{selectedAccount.appointment.lastCourse || 'Cours'}
								</p>
							{/if}
							{#if Number(selectedAccount.appointment?.pendingPayment || 0) > 0}
								<p class="mt-1 text-[0.64rem] text-amber-700">
									{formatPrice(selectedAccount.appointment.pendingPayment, 'eur')} en attente de paiement
								</p>
							{/if}
							{#if !selectedAccount.appointment}
								<p class="mt-2 rounded-xl border border-dashed border-black/10 px-3 py-3 text-[0.66rem] leading-4 text-black-500">
									Aucun cours enregistré pour ce compte.
								</p>
							{/if}
						</section>
					{/if}

					<section class="border-t border-black/10 pt-4">
						<div class="flex items-center justify-between gap-2">
							<h3 class="text-xs font-semibold text-black-900">Rôles attribuables</h3>
							{#if !canManageRoles || (selectedAccount.recordId && !canEditRolesFor(selectedAccount))}
								<span class="text-[0.62rem] text-black-400">Lecture seule</span>
							{/if}
						</div>
						{#if canManageRoles && !selectedAccount.recordId}
							<p class="mt-1 text-[0.66rem] leading-4 text-amber-700">
								Ce compte est en attente de synchronisation. Rechargez la page pour pouvoir le
								modifier.
							</p>
						{/if}
						{#if !canManageRoles}
							<p class="mt-1 text-[0.66rem] leading-4 text-black-500">
								La transmission des rôles n’est pas activée pour votre compte.
							</p>
						{:else if selectedAccount.recordId && selectedIsSelf}
							<p class="mt-1 text-[0.66rem] leading-4 text-black-500">
								Vous ne pouvez pas modifier vos propres rôles.
							</p>
						{:else if selectedAccount.recordId && (selectedAccount.roles || []).includes('admin') && !allowedRoles.includes('admin')}
							<p class="mt-1 text-[0.66rem] leading-4 text-black-500">
								Seul un administrateur peut modifier les rôles d’un compte administrateur.
							</p>
						{/if}
						<div class="cem-role-attrib-grid mt-2">
							{#each MEMBER_ROLES as role}
								{@const active = rolesOf(selectedAccount).includes(role.id)}
								{@const editable =
									canEditRoleFor(selectedAccount, role.id) &&
									savingId !== selectedAccount.recordId}
								<label
									class="cem-role-attrib {active ? 'is-active' : ''} {editable
										? 'cursor-pointer'
										: 'cursor-default'}"
									data-tooltip={canManageRoles && !allowedRoles.includes(role.id)
										? `${roleTooltip(role)} — non transmissible par votre compte`
										: roleTooltip(role)}
								>
									<input
										type="checkbox"
										checked={active}
										disabled={!editable}
										onchange={(event) =>
											toggleRole(selectedAccount, role.id, event.currentTarget.checked)}
									/>
									<span>{role.shortLabel}</span>
								</label>
							{/each}
						</div>
						{#if canManageRoles && selectedAccount.recordId && canEditRolesFor(selectedAccount)}
							<p class="mt-2 text-[0.62rem] leading-4 text-black-400">
								Vous pouvez attribuer ou retirer les rôles autorisés pour votre compte. Chaque
								changement est appliqué immédiatement et inscrit au journal d’audit.
							</p>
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
								{#if selectedAccount.staff && canResetStaffFor(selectedAccount)}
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
								{#if !deleteConfirmOpen}
									<button
										type="button"
										class="cem-admin-btn is-danger w-full justify-center"
										disabled={deletingAccount || selectedIsSelf}
										title={selectedIsSelf
											? 'Impossible de supprimer votre propre compte depuis la liste des comptes.'
											: ''}
										onclick={() => {
											deleteConfirmOpen = true;
										}}
									>
										<Icon name="trash" size={14} /> Supprimer le compte
									</button>
								{:else}
									<div class="rounded-xl border border-red-200 bg-red-50/70 p-3">
										<p class="text-[0.68rem] leading-5 text-red-800">
											Supprimer définitivement <strong>{selectedAccount.email}</strong> ? Le
											profil, les réalisations et les messages seront effacés ; les rendez-vous
											et commandes payées seront anonymisés pour conserver uniquement les
											données comptables.
										</p>
										<div class="mt-2 flex flex-wrap justify-end gap-2">
											<button
												type="button"
												class="cem-admin-btn !px-2.5 !py-1.5"
												disabled={deletingAccount}
												onclick={() => (deleteConfirmOpen = false)}
											>
												Annuler
											</button>
											<button
												type="button"
												class="cem-admin-btn is-danger !px-2.5 !py-1.5"
												disabled={deletingAccount}
												onclick={() => deleteAccount(selectedAccount)}
											>
												{deletingAccount ? 'Suppression…' : 'Confirmer la suppression'}
											</button>
										</div>
									</div>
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
					<div class="flex items-center gap-3 rounded-xl border border-black/10 bg-black-50/40 p-3 sm:col-span-2">
						{#if createForm.avatar}
							<img src={createForm.avatar} alt="" class="cem-account-avatar cem-account-avatar-lg" />
						{:else}
							<span class="cem-account-avatar cem-account-avatar-lg">
								{initialsFrom(createForm.first_name, createForm.last_name, createForm.username, createForm.email)}
							</span>
						{/if}
						<div class="flex flex-1 flex-wrap items-center gap-2">
							<button
								type="button"
								class="cem-admin-btn"
								disabled={createAvatarUploading}
								onclick={() => createFileInput?.click()}
							>
								<Icon name="upload" size={14} />
								{createAvatarUploading ? 'Envoi…' : 'Choisir une image de profil'}
							</button>
							{#if createForm.avatar}
								<button
									type="button"
									class="cem-admin-btn"
									onclick={() => (createForm = { ...createForm, avatar: '' })}
								>
									Retirer
								</button>
							{/if}
						</div>
						<input
							bind:this={createFileInput}
							type="file"
							accept="image/*"
							class="hidden"
							onchange={onCreateAvatarSelected}
						/>
					</div>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Nom d’utilisateur</span>
						<input
							type="text"
							autocomplete="username"
							placeholder="ex. camille.mosaique"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={createForm.username}
						/>
					</label>
					<label class="block">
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
							Les rôles staff ouvrent l’administration. Client et Élève sont cumulables et
							correspondent à l’activité du compte (commande boutique, cours suivi).
						</p>
						{#if canManageRoles && allowedRoles.length}
							<div class="cem-role-attrib-grid mt-2">
								{#each MEMBER_ROLES.filter((role) => allowedRoles.includes(role.id)) as role}
									{@const active = createForm.roles.includes(role.id)}
									<label
										class="cem-role-attrib {active ? 'is-active' : ''} cursor-pointer"
										data-tooltip={roleTooltip(role)}
									>
										<input
											type="checkbox"
											checked={active}
											onchange={() => toggleCreateRole(role.id)}
										/>
										<span>{role.shortLabel}</span>
									</label>
								{/each}
							</div>
						{:else}
							<p class="mt-2 rounded-xl border border-dashed border-black/10 px-3 py-2 text-[0.68rem] leading-4 text-black-500">
								L’attribution des rôles à la création est réservée aux administrateurs et aux
								membres autorisés à transmettre leurs rôles. Le compte sera créé sans rôle.
							</p>
						{/if}
					</div>
					<div class="rounded-xl border border-black/10 bg-black-50/40 p-3 sm:col-span-2">
						<label class="flex cursor-pointer items-start gap-2.5">
							<input
								type="checkbox"
								class="mt-0.5 h-4 w-4 accent-blue-600"
								bind:checked={sendWelcome}
							/>
							<span class="min-w-0">
								<span class="block text-xs font-medium text-black-900">
									Envoyer un e-mail de bienvenue avec les identifiants de connexion
								</span>
								<span class="mt-0.5 block text-[0.68rem] leading-5 text-black-500">
									Le nouveau compte pourra se connecter avec son adresse e-mail et définir son
									mot de passe plus tard. Le message est modifiable avant l’envoi, immédiat ou
									différé.
								</span>
							</span>
						</label>
						{#if sendWelcome}
							<div class="mt-3 grid gap-3 border-t border-black/10 pt-3">
								<label class="block">
									<span class="mb-1 block text-xs font-medium text-black-700">Objet de l’e-mail</span>
									<input
										type="text"
										class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
										bind:value={welcomeSubject}
									/>
								</label>
								<label class="block">
									<span class="mb-1 block text-xs font-medium text-black-700">Message</span>
									<textarea
										rows="8"
										class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-blue-500"
										bind:value={welcomeMessage}
									></textarea>
									<span class="mt-1 block text-[0.66rem] leading-4 text-black-500">
										Variables disponibles : &#123;&#123;prenom&#125;&#125;,
										&#123;&#123;nom&#125;&#125;, &#123;&#123;email&#125;&#125;,
										&#123;&#123;lien_connexion&#125;&#125;. Le bouton de connexion est ajouté
										automatiquement sous le message.
									</span>
								</label>
								<div class="flex flex-wrap items-center gap-2">
									<label class="inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-1.5 text-[0.7rem] font-medium text-black-700">
										<input
											type="radio"
											value="now"
											class="accent-blue-600"
											bind:group={welcomeScheduleMode}
										/>
										Envoyer maintenant
									</label>
									<label class="inline-flex cursor-pointer items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-1.5 text-[0.7rem] font-medium text-black-700">
										<input
											type="radio"
											value="later"
											class="accent-blue-600"
											bind:group={welcomeScheduleMode}
										/>
										Programmer l’envoi
									</label>
								</div>
								{#if welcomeScheduleMode === 'later'}
									<label class="block max-w-xs">
										<span class="mb-1 block text-xs font-medium text-black-700">
											Date et heure d’envoi
										</span>
										<input
											type="datetime-local"
											class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
											bind:value={welcomeSendAt}
										/>
										<span class="mt-1 block text-[0.66rem] leading-4 text-black-500">
											L’envoi différé est traité automatiquement chaque minute.
										</span>
									</label>
								{/if}
								<p class="text-[0.66rem] leading-4 text-black-500">
									Le lien de connexion inclus dans l’e-mail est généré au moment de l’envoi et
									reste valable 30 minutes.
								</p>
							</div>
						{/if}
					</div>
				</div>
				<p class="mt-3 text-[0.68rem] leading-5 text-black-500">
					Le compte est créé immédiatement. Vous pourrez ensuite compléter sa fiche et son adresse.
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

{#if orderEditing}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-lg rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						Boutique — commande
					</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						Suivi {orderEditing.reference}
					</h2>
				</div>
				<button
					type="button"
					class="rounded-full p-2 text-black-500 hover:bg-black/5"
					aria-label="Fermer"
					onclick={() => (orderEditing = null)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="p-5" onsubmit={saveOrder}>
				<div class="grid gap-4">
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">
							Statut de préparation / livraison
						</span>
						<select
							class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={orderEditing.fulfillment_status}
						>
							{#each ORDER_FULFILLMENT_OPTIONS as [value, label]}
								<option {value}>{label}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Numéro de suivi</span>
						<input
							type="text"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Ex. 6A123456789"
							bind:value={orderEditing.tracking_number}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">
							Lien de suivi (transporteur)
						</span>
						<input
							type="url"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="https://…"
							bind:value={orderEditing.tracking_url}
						/>
					</label>
				</div>
				<div class="mt-5 flex justify-end gap-2">
					<button type="button" class="cem-admin-btn" onclick={() => (orderEditing = null)}>
						Annuler
					</button>
					<button type="submit" class="cem-admin-btn is-primary" disabled={orderSaving}>
						{orderSaving ? 'Enregistrement…' : 'Enregistrer le suivi'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
