<script>
	import { invalidateAll, goto } from '$app/navigation';
	import { browser } from '$app/environment';
	import { COURSES, SLOTS, STATUS_LABELS, SLOT_LABELS } from '$lib/config.js';
	import { formatDateShort, isoDate } from '$lib/utils.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import MediaManager from '$lib/components/admin/MediaManager.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { live } from '$lib/live/live.svelte.js';

	let { data } = $props();
	let seenAppointmentsVersion = live.appointmentsVersion;

	// Les rendez-vous se mettent à jour en direct (nouvelle demande, modification
	// depuis un autre onglet) sans recharger la page.
	$effect(() => {
		if (!browser) return;
		if (live.appointmentsVersion !== seenAppointmentsVersion) {
			seenAppointmentsVersion = live.appointmentsVersion;
			invalidateAll().catch(() => {});
		}
	});

	let section = $state('appointments');
	let search = $state('');
	let statusFilter = $state('all');
	let periodFilter = $state('upcoming');
	let modalOpen = $state(false);
	let saving = $state(false);
	let deletingId = $state('');
	let form = $state({
		id: null,
		reference: '',
		name: '',
		firstname: '',
		email: '',
		phone: '',
		course: COURSES[0],
		date: '',
		slot: 'matin',
		participants: 1,
		status: 'confirmed',
		message: '',
		admin_notes: ''
	});

	const today = isoDate(new Date());
	const tomorrow = (() => {
		const d = new Date();
		d.setDate(d.getDate() + 1);
		return isoDate(d);
	})();

	const appointments = $derived(
		[...(data.appointments || [])].sort((a, b) => {
			const da = `${isoDate(a.date)} ${a.slot || ''}`;
			const db = `${isoDate(b.date)} ${b.slot || ''}`;
			return da.localeCompare(db);
		})
	);

	const stats = $derived.by(() => {
		const list = appointments;
		return {
			total: list.length,
			today: list.filter((item) => isoDate(item.date) === today && item.status !== 'cancelled').length,
			pending: list.filter((item) => item.status === 'pending').length,
			confirmed: list.filter((item) => item.status === 'confirmed' && isoDate(item.date) >= today).length,
			upcoming: list.filter(
				(item) => isoDate(item.date) >= today && (item.status === 'pending' || item.status === 'confirmed')
			).length
		};
	});

	const filtered = $derived.by(() => {
		const query = search.trim().toLowerCase();
		return appointments.filter((item) => {
			if (statusFilter !== 'all' && item.status !== statusFilter) return false;
			const day = isoDate(item.date);
			if (periodFilter === 'upcoming' && day < today) return false;
			if (periodFilter === 'today' && day !== today) return false;
			if (periodFilter === 'past' && day >= today) return false;
			if (!query) return true;
			const haystack = [
				item.reference,
				item.name,
				item.firstname,
				item.email,
				item.phone,
				item.course,
				item.message,
				item.admin_notes
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase();
			return haystack.includes(query);
		});
	});

	const statusStyles = {
		pending: 'bg-amber-50 text-amber-800 border-amber-200',
		confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
		cancelled: 'bg-red-50 text-red-700 border-red-200',
		completed: 'bg-gray-100 text-gray-700 border-gray-200'
	};

	function openNew(date = '') {
		form = {
			id: null,
			reference: '',
			name: '',
			firstname: '',
			email: '',
			phone: '',
			course: COURSES[0],
			date: date || tomorrow,
			slot: 'matin',
			participants: 1,
			status: 'confirmed',
			message: '',
			admin_notes: ''
		};
		modalOpen = true;
	}

	function openEdit(item) {
		form = {
			id: item.id,
			reference: item.reference || '',
			name: item.name || '',
			firstname: item.firstname || '',
			email: item.email || '',
			phone: item.phone || '',
			course: item.course || COURSES[0],
			date: isoDate(item.date),
			slot: item.slot || 'matin',
			participants: Number(item.participants || 1),
			status: item.status || 'pending',
			message: item.message || '',
			admin_notes: item.admin_notes || ''
		};
		modalOpen = true;
	}

	async function save(event) {
		event.preventDefault();
		saving = true;
		try {
			const payload = {
				name: form.name,
				firstname: form.firstname,
				email: form.email,
				phone: form.phone,
				course: form.course,
				date: form.date,
				slot: form.slot,
				participants: Number(form.participants),
				status: form.status,
				message: form.message,
				admin_notes: form.admin_notes
			};
			const res = await fetch(
				form.id ? `/api/admin/appointments/${form.id}` : '/api/admin/appointments',
				{
					method: form.id ? 'PATCH' : 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(payload)
				}
			);
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Enregistrement impossible.');
			modalOpen = false;
			notify.success(form.id ? 'Rendez-vous mis à jour.' : 'Rendez-vous créé.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			saving = false;
		}
	}

	async function changeStatus(item, status) {
		try {
			const res = await fetch(`/api/admin/appointments/${item.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ status })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Modification impossible.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		}
	}

	async function remove(item) {
		if (!confirm(`Supprimer le rendez-vous de ${item.firstname} ${item.name} ?`)) return;
		deletingId = item.id;
		try {
			const res = await fetch(`/api/admin/appointments/${item.id}`, { method: 'DELETE' });
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Suppression impossible.');
			notify.success('Rendez-vous supprimé.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			deletingId = '';
		}
	}

	async function logout() {
		await fetch('/api/auth/logout', { method: 'POST' });
		await goto('/auth/login');
	}

	function slotLabel(slot) {
		return SLOT_LABELS[slot] || slot || '—';
	}
</script>

<svelte:head>
	<title>{section === 'media' ? 'Images' : 'Rendez-vous'} — Administration Couleurs En Mosaïque</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<div class="min-h-screen bg-paper font-[Poppins,sans-serif] text-black-900">
	<header class="sticky top-0 z-30 border-b border-black/10 bg-white/90 backdrop-blur">
		<div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
			<div class="flex items-center gap-3">
				<div>
					<p class="text-[0.6rem] font-semibold uppercase tracking-[0.18em] text-black-500">
						Couleurs En Mosaïque
					</p>
					<h1 class="!m-0 text-lg font-semibold" style="font-size:1.05rem;line-height:1.2">
						{section === 'appointments' ? 'Gestion des rendez-vous' : 'Gestion des images'}
					</h1>
				</div>
			</div>
			<nav class="flex items-center gap-1 rounded-full bg-black-50 p-1 ring-1 ring-black/10" aria-label="Sections de l’administration">
				<button
					type="button"
					class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition {section === 'appointments'
						? 'bg-white text-black-950 shadow-sm ring-1 ring-black/10'
						: 'bg-transparent text-black-600 hover:bg-white/70 hover:text-black-900'}"
					aria-current={section === 'appointments' ? 'page' : undefined}
					onclick={() => (section = 'appointments')}
				>
					<Icon name="calendar" size={14} /> Rendez-vous
				</button>
				<button
					type="button"
					class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition {section === 'media'
						? 'bg-white text-black-950 shadow-sm ring-1 ring-black/10'
						: 'bg-transparent text-black-600 hover:bg-white/70 hover:text-black-900'}"
					aria-current={section === 'media' ? 'page' : undefined}
					onclick={() => (section = 'media')}
				>
					<Icon name="image" size={14} /> Images
				</button>
			</nav>
			<div class="flex flex-wrap items-center gap-2 text-xs">
				<a
					href="/"
					class="rounded-full bg-white px-3.5 py-2 font-medium text-gray-800 no-underline ring-1 ring-black/10 transition hover:bg-gray-50"
				>
					Voir le site
				</a>
				{#if data.user}
					<span class="hidden text-black-500 sm:inline">{data.user.email}</span>
				{/if}
				<button
					type="button"
					class="rounded-full bg-gray-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-red-700"
					style="background-color:#111827;color:#fff"
					onclick={logout}
				>
					Déconnexion
				</button>
			</div>
		</div>
	</header>

	<main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
		{#if section === 'media'}
			<MediaManager />
		{:else}
		<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
			<div class="rounded-2xl border border-black/10 bg-white p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">À venir</p>
				<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
					{stats.upcoming}
				</p>
				<p class="mt-1 text-xs text-black-500">rendez-vous à venir (en attente ou confirmés)</p>
			</div>
			<div class="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-amber-800">À confirmer</p>
				<p class="mt-2 text-2xl font-semibold text-amber-900" style="font-size:1.6rem;line-height:1.2">
					{stats.pending}
				</p>
				<p class="mt-1 text-xs text-amber-800/80">demandes reçues via le site</p>
			</div>
			<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">Confirmés</p>
				<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">
					{stats.confirmed}
				</p>
				<p class="mt-1 text-xs text-emerald-800/80">rendez-vous confirmés à venir</p>
			</div>
			<div class="rounded-2xl border border-black/10 bg-white p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Aujourd’hui</p>
				<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
					{stats.today}
				</p>
				<p class="mt-1 text-xs text-black-500">{stats.total} rendez-vous au total</p>
			</div>
		</div>

		<div class="mt-6 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
			<div class="flex flex-1 flex-wrap items-center gap-2">
				<div class="relative min-w-[200px] flex-1">
					<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
						<Icon name="search" size={15} />
					</span>
					<input
						type="search"
						placeholder="Rechercher (nom, e-mail, référence…)"
						class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
						bind:value={search}
					/>
				</div>
				<select
					class="rounded-full border border-black/10 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
					bind:value={statusFilter}
				>
					<option value="all">Tous les statuts</option>
					<option value="pending">En attente</option>
					<option value="confirmed">Confirmé</option>
					<option value="completed">Terminé</option>
					<option value="cancelled">Annulé</option>
				</select>
				<select
					class="rounded-full border border-black/10 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
					bind:value={periodFilter}
				>
					<option value="upcoming">À venir</option>
					<option value="today">Aujourd’hui</option>
					<option value="past">Passés</option>
					<option value="all">Toutes les dates</option>
				</select>
			</div>
			<button
				type="button"
				class="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700"
				style="background-color:#2563eb;color:#fff"
				onclick={() => openNew()}
			>
				<Icon name="plus" size={14} /> Nouveau rendez-vous
			</button>
		</div>

		<div class="mt-4">
			{#if filtered.length === 0}
				<div class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
					<p class="text-sm font-medium text-black-700">Aucun rendez-vous à afficher.</p>
					<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
						Les demandes « Réserver un cours » envoyées depuis le formulaire de contact ou la page
						Réservation apparaissent ici automatiquement.
					</p>
					<button
						type="button"
						class="mt-4 rounded-full bg-gray-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-600"
						style="background-color:#111827;color:#fff"
						onclick={() => openNew()}
					>
						+ Ajouter un rendez-vous
					</button>
				</div>
			{:else}
				<!-- Tableau desktop -->
				<div class="hidden overflow-hidden rounded-2xl border border-black/10 bg-white lg:block">
					<table class="w-full border-collapse text-left text-xs">
						<thead class="bg-black-50 text-[0.65rem] uppercase tracking-[0.12em] text-black-500">
							<tr>
								<th class="px-4 py-3 font-semibold">Date & créneau</th>
								<th class="px-4 py-3 font-semibold">Participant</th>
								<th class="px-4 py-3 font-semibold">Cours</th>
								<th class="px-4 py-3 font-semibold">Statut</th>
								<th class="px-4 py-3 font-semibold">Message</th>
								<th class="px-4 py-3 text-right font-semibold">Actions</th>
							</tr>
						</thead>
						<tbody>
							{#each filtered as item (item.id)}
								<tr class="border-t border-black/5 align-top hover:bg-black-50/50">
									<td class="whitespace-nowrap px-4 py-3.5">
										<p class="font-medium text-black-900">{formatDateShort(item.date)}</p>
										<p class="mt-0.5 text-black-500">{slotLabel(item.slot)}</p>
										{#if item.reference}
											<p class="mt-1 text-[0.65rem] text-black-400">{item.reference}</p>
										{/if}
									</td>
									<td class="px-4 py-3.5">
										<p class="font-medium text-black-900">{item.firstname} {item.name}</p>
										<p class="mt-0.5 text-black-600">
											<a href={`mailto:${item.email}`} class="text-black-600 hover:underline">{item.email}</a>
										</p>
										<p class="text-black-500">
											<a href={`tel:${item.phone}`} class="text-black-500 hover:underline">{item.phone}</a>
										</p>
									</td>
									<td class="px-4 py-3.5">
										<p class="text-black-800">{item.course || 'Cours'}</p>
										<p class="mt-0.5 text-black-500">
											{item.participants || 1} personne{(item.participants || 1) > 1 ? 's' : ''}
										</p>
									</td>
									<td class="px-4 py-3.5">
										<select
											class="rounded-full border px-2.5 py-1.5 text-[0.7rem] font-medium {statusStyles[item.status] || statusStyles.pending}"
											value={item.status}
											onchange={(event) => changeStatus(item, event.currentTarget.value)}
										>
											<option value="pending">En attente</option>
											<option value="confirmed">Confirmé</option>
											<option value="completed">Terminé</option>
											<option value="cancelled">Annulé</option>
										</select>
										{#if item.admin_notes}
											<p class="mt-1.5 max-w-[180px] whitespace-pre-line text-[0.65rem] leading-4 text-black-500">
												Note : {item.admin_notes}
											</p>
										{/if}
									</td>
									<td class="max-w-[230px] px-4 py-3.5">
										<p class="line-clamp-3 whitespace-pre-line text-[0.72rem] leading-5 text-black-600">
											{item.message || '—'}
										</p>
									</td>
									<td class="whitespace-nowrap px-4 py-3.5 text-right">
										<div class="inline-flex items-center gap-1">
											{#if item.status === 'pending'}
												<button
													type="button"
													title="Confirmer"
													class="rounded-full bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100"
													onclick={() => changeStatus(item, 'confirmed')}
												>
													<Icon name="check" size={14} />
												</button>
											{/if}
											<button
												type="button"
												title="Modifier"
												class="rounded-full bg-gray-100 p-2 text-gray-700 hover:bg-gray-200"
												onclick={() => openEdit(item)}
											>
												<Icon name="edit" size={14} />
											</button>
											<button
												type="button"
												title="Supprimer"
												class="rounded-full bg-red-50 p-2 text-red-700 hover:bg-red-100 disabled:opacity-40"
												disabled={deletingId === item.id}
												onclick={() => remove(item)}
											>
												<Icon name="trash" size={14} />
											</button>
										</div>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>

				<!-- Cartes mobile / tablette -->
				<div class="grid gap-3 lg:hidden">
					{#each filtered as item (item.id)}
						<article class="rounded-2xl border border-black/10 bg-white p-4">
							<div class="flex items-start justify-between gap-3">
								<div>
									<p class="text-sm font-semibold text-black-950">{item.firstname} {item.name}</p>
									<p class="mt-0.5 text-xs text-black-500">
										{formatDateShort(item.date)} · {slotLabel(item.slot)}
									</p>
								</div>
								<span class="rounded-full border px-2.5 py-1 text-[0.65rem] font-medium {statusStyles[item.status] || statusStyles.pending}">
									{STATUS_LABELS[item.status] || item.status}
								</span>
							</div>
							<div class="mt-3 grid gap-1 text-xs text-black-600">
								<p><span class="text-black-400">E-mail :</span> {item.email}</p>
								<p><span class="text-black-400">Téléphone :</span> {item.phone}</p>
								<p>
									<span class="text-black-400">Cours :</span>
									{item.course || 'Cours'} — {item.participants || 1} pers.
								</p>
								{#if item.reference}
									<p><span class="text-black-400">Réf. :</span> {item.reference}</p>
								{/if}
							</div>
							{#if item.message}
								<p class="mt-3 whitespace-pre-line rounded-xl bg-black-50 p-3 text-xs leading-5 text-black-600">
									{item.message}
								</p>
							{/if}
							{#if item.admin_notes}
								<p class="mt-2 whitespace-pre-line rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
									Note : {item.admin_notes}
								</p>
							{/if}
							<div class="mt-4 flex flex-wrap items-center gap-2">
								{#if item.status === 'pending'}
									<button
										type="button"
										class="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
										onclick={() => changeStatus(item, 'confirmed')}
									>
										Confirmer
									</button>
								{/if}
								{#if item.status === 'confirmed'}
									<button
										type="button"
										class="rounded-full bg-gray-800 px-3 py-1.5 text-xs font-medium text-white"
										onclick={() => changeStatus(item, 'completed')}
									>
										Marquer terminé
									</button>
								{/if}
								<button
									type="button"
									class="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-800"
									onclick={() => openEdit(item)}
								>
									Modifier
								</button>
								<button
									type="button"
									class="rounded-full bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700"
									onclick={() => remove(item)}
								>
									Supprimer
								</button>
							</div>
						</article>
					{/each}
				</div>
			{/if}
		</div>
		{/if}
	</main>
</div>

{#if modalOpen}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						Gestion des rendez-vous
					</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						{form.id ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous'}
					</h2>
				</div>
				<button
					type="button"
					class="rounded-full p-2 text-black-500 hover:bg-black/5"
					onclick={() => (modalOpen = false)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>

			<form class="max-h-[75vh] overflow-y-auto p-5" onsubmit={save}>
				<div class="grid gap-4 sm:grid-cols-2">
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Nom *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.name}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Prénom *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.firstname}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">E-mail *</span>
						<input
							type="email"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.email}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Téléphone *</span>
						<input
							type="tel"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.phone}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Cours</span>
						<select
							class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.course}
						>
							{#each COURSES as item}
								<option value={item}>{item}</option>
							{/each}
							{#if !COURSES.includes(form.course)}
								<option value={form.course}>{form.course}</option>
							{/if}
						</select>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Nombre de personnes</span>
						<input
							type="number"
							min="1"
							max="50"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.participants}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Date *</span>
						<input
							type="date"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.date}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Créneau *</span>
						<select
							class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.slot}
						>
							{#each SLOTS as item}
								<option value={item.value}>{item.label}</option>
							{/each}
						</select>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Statut</span>
						<select
							class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.status}
						>
							<option value="pending">En attente</option>
							<option value="confirmed">Confirmé</option>
							<option value="completed">Terminé</option>
							<option value="cancelled">Annulé</option>
						</select>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Message du participant</span>
						<textarea
							rows="3"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.message}
						></textarea>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Notes internes</span>
						<textarea
							rows="3"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Notes visibles uniquement dans l’administration"
							bind:value={form.admin_notes}
						></textarea>
					</label>
				</div>

				<div class="mt-5 flex justify-end gap-2">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						onclick={() => (modalOpen = false)}
					>
						Annuler
					</button>
					<button
						type="submit"
						disabled={saving}
						class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
					>
						{saving ? 'Enregistrement…' : form.id ? 'Enregistrer' : 'Créer le rendez-vous'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
