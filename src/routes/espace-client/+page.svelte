<script>
	import { goto } from '$app/navigation';
	import { withBase } from '$lib/base.js';
	import { PAYMENT_STATUS_LABELS, STATUS_LABELS } from '$lib/config.js';
	import { getSlotLabel } from '$lib/catalog.js';
	import { formatDateShort, formatDateTime, formatPrice, isoDate } from '$lib/utils.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import AppointmentEditor from '$lib/components/client/AppointmentEditor.svelte';

	let { data } = $props();

	let section = $state('appointments');
	const today = isoDate(new Date());

	function setSection(next) {
		section = next;
	}

	function isUpcoming(item) {
		if (!['confirmed', 'awaiting_payment'].includes(item.status)) return false;
		if (item.gift) return true;
		return isoDate(item.date) >= today;
	}

	function paymentStatusOf(item) {
		return item.payment_status || (item.status === 'confirmed' ? 'not_required' : 'unpaid');
	}

	const upcomingConfirmed = $derived(
		(data.appointments || [])
			.filter(isUpcoming)
			.sort((a, b) => {
				const ka = a.gift ? '9999' : isoDate(a.date);
				const kb = b.gift ? '9999' : isoDate(b.date);
				return ka.localeCompare(kb);
			})
	);

	const history = $derived(
		(data.appointments || [])
			.filter((item) => !isUpcoming(item))
			.sort((a, b) => {
				const ka = a.gift ? a.created || '' : a.date || '';
				const kb = b.gift ? b.created || '' : b.date || '';
				return String(kb).localeCompare(String(ka));
			})
	);

	const creations = $derived([...(data.creations || [])]);

	const stats = $derived({
		upcoming: upcomingConfirmed.length,
		history: history.length,
		creations: creations.length
	});

	const sectionTitle = $derived(
		section === 'history'
			? 'Mes cours'
			: section === 'creations'
				? 'Mes réalisations'
				: section === 'account'
					? 'Mon compte'
					: 'Mes rendez-vous'
	);

	let accountMessage = $state('');
	let accountError = $state('');
	let exporting = $state(false);
	let deletingAccount = $state(false);
	let confirmDeleteOpen = $state(false);

	async function downloadData() {
		accountMessage = '';
		accountError = '';
		exporting = true;
		try {
			const res = await fetch('/api/client/account', { cache: 'no-store' });
			if (!res.ok) {
				const payload = await res.json().catch(() => null);
				throw new Error(payload?.message || 'Téléchargement impossible.');
			}
			const blob = await res.blob();
			const disposition = res.headers.get('content-disposition') || '';
			const match = /filename="([^"]+)"/i.exec(disposition);
			const filename = match?.[1] || `mes-donnees-${today}.json`;
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = filename;
			document.body.appendChild(link);
			link.click();
			link.remove();
			URL.revokeObjectURL(url);
			accountMessage = 'Vos données ont été préparées et téléchargées.';
		} catch (error) {
			accountError = error.message || 'Téléchargement impossible.';
		} finally {
			exporting = false;
		}
	}

	async function deleteAccount() {
		accountMessage = '';
		accountError = '';
		deletingAccount = true;
		try {
			const res = await fetch('/api/client/account', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ confirm: true })
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Suppression impossible.');
			await goto(withBase('/espace-client/connexion?compte=supprime'));
		} catch (error) {
			accountError = error.message || 'Suppression impossible.';
		} finally {
			deletingAccount = false;
		}
	}

	const statusStyles = {
		pending: 'border-amber-200 bg-amber-50 text-amber-800',
		awaiting_payment: 'border-sky-200 bg-sky-50 text-sky-800',
		confirmed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
		cancelled: 'border-red-200 bg-red-50 text-red-700',
		completed: 'border-gray-200 bg-gray-100 text-gray-700',
		reschedule: 'border-orange-200 bg-orange-50 text-orange-800'
	};

	async function logout() {
		await fetch('/api/client/logout', { method: 'POST' });
		await goto(withBase('/espace-client/connexion'));
	}
</script>

<svelte:head>
	<title>{sectionTitle} — Espace membre — Couleurs En Mosaïque</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<div class="cem-admin-root min-h-screen bg-paper font-[Poppins,sans-serif] text-black-900">
	<div class="cem-admin-shell">
		<aside class="cem-admin-sidebar">
			<a href="/" class="cem-admin-brand" title="Retour au site">
				<span class="cem-admin-logo">
					{data.identity?.logo_line1 || 'Couleurs'}<br />{data.identity?.logo_line2 || 'En Mosaïque'}
				</span>
				<span class="cem-admin-logo-sub">Espace membre</span>
			</a>
			<nav class="cem-admin-nav" aria-label="Sections de l’espace membre">
				<button
					type="button"
					class="cem-admin-nav-button {section === 'appointments' ? 'is-active' : ''}"
					aria-current={section === 'appointments' ? 'page' : undefined}
					onclick={() => setSection('appointments')}
				>
					<Icon name="calendar" size={16} /> Rendez-vous
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'history' ? 'is-active' : ''}"
					aria-current={section === 'history' ? 'page' : undefined}
					onclick={() => setSection('history')}
				>
					<Icon name="clock" size={16} /> Historique
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'creations' ? 'is-active' : ''}"
					aria-current={section === 'creations' ? 'page' : undefined}
					onclick={() => setSection('creations')}
				>
					<Icon name="mosaic" size={16} /> Réalisations
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'account' ? 'is-active' : ''}"
					aria-current={section === 'account' ? 'page' : undefined}
					onclick={() => setSection('account')}
				>
					<Icon name="user" size={16} /> Mon compte
				</button>
			</nav>
		</aside>

		<div class="cem-admin-main">
			<header class="cem-admin-topbar">
				<h1 class="cem-admin-page-title">{sectionTitle}</h1>
				<div class="cem-admin-topbar-actions">
					{#if data.client?.email}
						<span class="cem-admin-user">{data.client.email}</span>
					{/if}
					<a href="/" class="cem-admin-side-link">Voir le site</a>
					<button type="button" class="cem-admin-logout" onclick={logout}>Déconnexion</button>
				</div>
			</header>

			<main class="cem-admin-main-inner">
				{#if section === 'appointments'}
					<div class="grid gap-3 sm:grid-cols-3">
						<div class="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
							<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-sky-800">
								À venir
							</p>
							<p class="mt-2 text-2xl font-semibold text-sky-900" style="font-size:1.6rem;line-height:1.2">
								{stats.upcoming}
							</p>
							<p class="mt-1 text-xs text-sky-800/80">rendez-vous et bons cadeaux actifs</p>
						</div>
						<div class="rounded-2xl border border-black/10 bg-white p-4">
							<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
								Cours passés
							</p>
							<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
								{stats.history}
							</p>
							<p class="mt-1 text-xs text-black-500">historique de vos cours et bons cadeaux</p>
						</div>
						<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
							<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">
								Réalisations
							</p>
							<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">
								{stats.creations}
							</p>
							<p class="mt-1 text-xs text-emerald-800/80">créations publiées dans votre espace</p>
						</div>
					</div>

					<div class="mt-4 rounded-2xl border border-black/10 bg-white p-4 text-xs leading-5 text-black-600">
						Vous pouvez modifier la date, le créneau, le cours ou le nombre de personnes de vos
						rendez-vous confirmés à venir. Les modifications sont enregistrées immédiatement et
						confirmées par e-mail. Pour un bon cadeau, la date est convenue directement avec
						l’atelier.
					</div>

					{#if upcomingConfirmed.length === 0}
						<div class="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
							<p class="text-sm font-medium text-black-700">
								Aucun rendez-vous ou bon cadeau à venir pour le moment.
							</p>
							<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
								Vos prochaines réservations confirmées apparaîtront ici.
							</p>
						</div>
					{:else}
						<div class="mt-4 grid gap-4">
							{#each upcomingConfirmed as appointment (appointment.id)}
								{#if appointment.status === 'confirmed' && !appointment.gift}
									<AppointmentEditor
										{appointment}
										maxParticipants={data.maxParticipants}
										catalog={data.catalog}
									/>
								{:else}
									<article class="rounded-2xl border border-black/10 bg-white p-5">
										<header class="cem-admin-card-head">
											<p class="cem-admin-eyebrow">
												{appointment.gift ? 'Bon cadeau' : 'Demande confirmée'}
											</p>
											<h3>{appointment.course || 'Cours de mosaïque'}</h3>
										</header>
										<dl class="cem-admin-info-list">
											<div>
												<dt>Référence</dt>
												<dd>{appointment.reference || '—'}</dd>
											</div>
											<div>
												<dt>Participants</dt>
												<dd>
													{appointment.participants || 1}
													{Number(appointment.participants || 1) > 1 ? 'personnes' : 'personne'}
												</dd>
											</div>
											{#if appointment.gift}
												<div>
													<dt>Destinataire</dt>
													<dd>
														{appointment.recipient_firstname} {appointment.recipient_name}
													</dd>
												</div>
												{#if appointment.recipient_email}
													<div>
														<dt>E-mail</dt>
														<dd>{appointment.recipient_email}</dd>
													</div>
												{/if}
												<div>
													<dt>Information</dt>
													<dd>
														{#if appointment.notify_recipient}
															{#if appointment.recipient_notified_at}
																envoyée
															{:else if appointment.recipient_notify_date}
																prévue le {formatDateShort(appointment.recipient_notify_date)}
															{:else}
																après paiement
															{/if}
														{:else}
															non souhaitée
														{/if}
													</dd>
												</div>
											{:else if appointment.date}
												<div>
													<dt>Date</dt>
													<dd>{formatDateShort(appointment.date) || '—'}</dd>
												</div>
												<div>
													<dt>Créneau</dt>
													<dd>{getSlotLabel(data.catalog, appointment.slot) || '—'}</dd>
												</div>
											{/if}
											<div>
												<dt>Paiement</dt>
												<dd>
													{PAYMENT_STATUS_LABELS[paymentStatusOf(appointment)] ||
														paymentStatusOf(appointment) ||
														'—'}
													{#if appointment.amount_cents}
														· {formatPrice(appointment.amount_cents, appointment.currency || 'eur')}
													{/if}
												</dd>
											</div>
											{#if appointment.refund_deadline}
												<div>
													<dt>Remboursement</dt>
													<dd>
														Jusqu’au {formatDateShort(appointment.refund_deadline)}
													</dd>
												</div>
											{/if}
										</dl>
										{#if appointment.paymentUrl}
											<div class="cem-admin-detail-actions">
												<a href={appointment.paymentUrl} class="cem-admin-btn is-primary">
													Payer ma réservation
												</a>
											</div>
										{/if}
									</article>
								{/if}
							{/each}
						</div>
					{/if}
				{:else if section === 'history'}
					{#if history.length === 0}
						<div class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
							<p class="text-sm font-medium text-black-700">Aucun cours passé pour le moment.</p>
							<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
								Vos cours terminés et anciens rendez-vous apparaîtront ici.
							</p>
						</div>
					{:else}
						<div class="hidden overflow-hidden rounded-2xl border border-black/10 bg-white lg:block">
							<table class="w-full border-collapse text-left text-xs">
								<thead class="bg-black-50 text-[0.65rem] uppercase tracking-[0.12em] text-black-500">
									<tr>
										<th class="px-4 py-3 font-semibold">Date &amp; créneau</th>
										<th class="px-4 py-3 font-semibold">Cours</th>
										<th class="px-4 py-3 font-semibold">Participants</th>
										<th class="px-4 py-3 font-semibold">Statut</th>
										<th class="px-4 py-3 font-semibold">Référence</th>
									</tr>
								</thead>
								<tbody>
									{#each history as item (item.id)}
										<tr class="border-t border-black/5 align-top hover:bg-black-50/50">
											<td class="px-4 py-3.5">
												<p class="font-medium text-black-900">
													{item.gift ? 'Bon cadeau' : formatDateShort(item.date) || '—'}
												</p>
												{#if !item.gift && item.date}
													<p class="mt-1 text-[0.7rem] text-black-500">
														{getSlotLabel(data.catalog, item.slot) || '—'}
													</p>
												{/if}
											</td>
											<td class="px-4 py-3.5 text-black-700">{item.course || 'Cours'}</td>
											<td class="px-4 py-3.5 text-black-600">
												{item.participants || 1} personne{(item.participants || 1) > 1 ? 's' : ''}
											</td>
											<td class="px-4 py-3.5">
												<span class="cem-admin-pill {statusStyles[item.status] || statusStyles.pending}">
													{STATUS_LABELS[item.status] || item.status}
												</span>
											</td>
											<td class="px-4 py-3.5 text-black-500">{item.reference || '—'}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>

						<div class="grid gap-3 lg:hidden">
							{#each history as item (item.id)}
								<article class="rounded-2xl border border-black/10 bg-white p-4">
									<div class="flex items-start justify-between gap-2">
										<div>
											<p class="text-sm font-semibold text-black-950">
												{item.course || 'Cours'}
											</p>
											<p class="mt-1 text-xs text-black-500">
												{item.gift ? 'Bon cadeau' : formatDateShort(item.date) || '—'}
												{#if !item.gift && item.date}
													· {getSlotLabel(data.catalog, item.slot) || '—'}
												{/if}
											</p>
										</div>
										<span class="cem-admin-pill {statusStyles[item.status] || statusStyles.pending}">
											{STATUS_LABELS[item.status] || item.status}
										</span>
									</div>
									<p class="mt-2 text-xs text-black-600">
										{item.participants || 1} personne{(item.participants || 1) > 1 ? 's' : ''}
									</p>
									{#if item.reference}
										<p class="mt-1 text-[0.65rem] text-black-400">Réf. {item.reference}</p>
									{/if}
								</article>
							{/each}
						</div>
					{/if}
				{:else if section === 'creations'}
					{#if creations.length === 0}
						<div class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
							<p class="text-sm font-medium text-black-700">
								Aucune réalisation à afficher.
							</p>
							<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
								Vos créations publiées par l’atelier apparaîtront ici.
							</p>
						</div>
					{:else}
						<div class="hidden overflow-hidden rounded-2xl border border-black/10 bg-white lg:block">
							<table class="w-full border-collapse text-left text-xs">
								<thead class="bg-black-50 text-[0.65rem] uppercase tracking-[0.12em] text-black-500">
									<tr>
										<th class="px-4 py-3 font-semibold">Aperçu</th>
										<th class="px-4 py-3 font-semibold">Réalisation</th>
										<th class="px-4 py-3 font-semibold">Ajoutée le</th>
									</tr>
								</thead>
								<tbody>
									{#each creations as creation (creation.id)}
										<tr class="border-t border-black/5 align-top hover:bg-black-50/50">
											<td class="px-4 py-3.5">
												{#if creation.imageUrl}
													<img
														src={creation.imageUrl}
														alt={creation.title}
														class="h-14 w-20 rounded-lg border border-black/10 object-cover"
														loading="lazy"
													/>
												{:else}
													<div class="flex h-14 w-20 items-center justify-center rounded-lg bg-black-50 text-black-400">
														<Icon name="image" size={18} />
													</div>
												{/if}
											</td>
											<td class="max-w-[420px] px-4 py-3.5">
												<p class="font-medium text-black-900">{creation.title}</p>
												{#if creation.description}
													<p class="mt-1 whitespace-pre-line text-[0.72rem] leading-5 text-black-600">
														{creation.description}
													</p>
												{/if}
											</td>
											<td class="whitespace-nowrap px-4 py-3.5 text-black-500">
												{creation.created ? formatDateTime(creation.created) : '—'}
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>

						<div class="grid gap-3 lg:hidden">
							{#each creations as creation (creation.id)}
								<article class="overflow-hidden rounded-2xl border border-black/10 bg-white">
									{#if creation.imageUrl}
										<img
											src={creation.imageUrl}
											alt={creation.title}
											class="aspect-[4/3] w-full object-cover"
											loading="lazy"
										/>
									{/if}
									<div class="p-4">
										<p class="text-sm font-semibold text-black-950">{creation.title}</p>
										{#if creation.description}
											<p class="mt-1.5 whitespace-pre-line text-xs leading-5 text-black-600">
												{creation.description}
											</p>
										{/if}
										{#if creation.created}
											<p class="mt-2 text-[0.65rem] text-black-400">
												{formatDateTime(creation.created)}
											</p>
										{/if}
									</div>
								</article>
							{/each}
						</div>
					{/if}
				{:else if section === 'account'}
					{#if accountMessage}
						<p class="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
							{accountMessage}
						</p>
					{/if}
					{#if accountError}
						<p class="cem-admin-reply-error mb-4">{accountError}</p>
					{/if}
					<div class="grid gap-4 lg:grid-cols-2">
						<section class="rounded-2xl border border-black/10 bg-white p-5">
							<header class="cem-admin-card-head">
								<p class="cem-admin-eyebrow">Compte membre</p>
								<h3>Mes informations</h3>
							</header>
							<dl class="cem-admin-info-list">
								<div>
									<dt>Adresse e-mail</dt>
									<dd>{data.client?.email || '—'}</dd>
								</div>
								<div>
									<dt>Rendez-vous confirmés</dt>
									<dd>
										{(data.appointments || []).filter((item) => ['confirmed', 'completed'].includes(item.status)).length}
									</dd>
								</div>
								<div>
									<dt>Cours passés</dt>
									<dd>{stats.history}</dd>
								</div>
								<div>
									<dt>Réalisations</dt>
									<dd>{stats.creations}</dd>
								</div>
							</dl>
						</section>

						<section class="rounded-2xl border border-black/10 bg-white p-5">
							<header class="cem-admin-card-head">
								<p class="cem-admin-eyebrow">Données personnelles</p>
								<h3>Demander mes données</h3>
							</header>
							<p class="text-xs leading-5 text-black-600">
								Téléchargez un fichier JSON contenant vos rendez-vous, vos réalisations, vos
								messages et vos commandes enregistrés avec l’adresse {data.client?.email}.
							</p>
							<div class="cem-admin-detail-actions">
								<button type="button" class="cem-admin-btn is-primary" disabled={exporting} onclick={downloadData}>
									<Icon name="download" size={14} />
									{exporting ? 'Préparation…' : 'Demander mes données'}
								</button>
							</div>
						</section>

						<section class="rounded-2xl border border-red-200 bg-red-50/40 p-5 lg:col-span-2">
							<header class="cem-admin-card-head">
								<p class="cem-admin-eyebrow text-red-700">Suppression</p>
								<h3>Supprimer mon compte</h3>
							</header>
							<p class="text-xs leading-5 text-black-700">
								La suppression retire votre accès à l’espace membre, efface vos réalisations,
								messages et correspondances e-mail, et anonymise vos rendez-vous (nom, e-mail,
								téléphone et message) afin de conserver uniquement les données comptables
								anonymes. Cette action est définitive.
							</p>
							{#if !confirmDeleteOpen}
								<div class="cem-admin-detail-actions">
									<button
										type="button"
										class="cem-admin-btn is-danger"
										onclick={() => {
											confirmDeleteOpen = true;
											accountError = '';
										}}
									>
										<Icon name="trash" size={14} /> Supprimer mon compte
									</button>
								</div>
							{:else}
								<div class="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-white p-3">
									<p class="min-w-[220px] flex-1 text-xs font-medium text-red-800">
										Confirmez-vous la suppression définitive de votre compte ?
									</p>
									<button
										type="button"
										class="cem-admin-btn"
										disabled={deletingAccount}
										onclick={() => (confirmDeleteOpen = false)}
									>
										Annuler
									</button>
									<button
										type="button"
										class="cem-admin-btn is-danger"
										disabled={deletingAccount}
										onclick={deleteAccount}
									>
										{deletingAccount ? 'Suppression…' : 'Confirmer la suppression'}
									</button>
								</div>
							{/if}
						</section>
					</div>
				{/if}
			</main>
		</div>
	</div>
</div>
