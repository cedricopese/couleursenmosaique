<script>
	import { formatPrice, isoDate } from '$lib/utils.js';
	import { STATUS_LABELS, PAYMENT_STATUS_LABELS } from '$lib/config.js';

	let {
		appointments = [],
		messages = [],
		creations = [],
		members = [],
		products = [],
		orders = [],
		galleries = [],
		threads = [],
		mails = []
	} = $props();

	const today = isoDate(new Date());

	const stats = $derived.by(() => {
		const list = appointments || [];
		const confirmedStatuses = ['confirmed', 'completed'];
		const confirmed = list.filter((item) => confirmedStatuses.includes(item.status));
		const upcoming = list.filter(
			(item) =>
				['pending', 'awaiting_payment', 'confirmed'].includes(item.status) &&
				(item.gift || !item.date || isoDate(item.date) >= today)
		);
		const paidAppointments = list.filter(
			(item) => item.payment_status === 'paid' && Number(item.amount_cents) > 0
		);
		const appointmentRevenue = paidAppointments.reduce(
			(sum, item) => sum + Number(item.amount_cents || 0),
			0
		);
		const pendingRevenue = list
			.filter((item) => item.status === 'awaiting_payment' && item.payment_status !== 'paid')
			.reduce((sum, item) => sum + Number(item.amount_cents || 0), 0);
		const paidOrders = (orders || []).filter((order) => order.status === 'paid');
		const shopRevenue = paidOrders.reduce(
			(sum, order) => sum + Number(order.amount_cents || 0),
			0
		);
		const pendingOrders = (orders || []).filter((order) => order.status === 'pending');
		const activeProducts = (products || []).filter((product) => product.active !== false);

		const statusCounts = {};
		for (const item of list) {
			const key = item.status || 'pending';
			statusCounts[key] = (statusCounts[key] || 0) + 1;
		}
		const paymentCounts = {};
		for (const item of list) {
			const key = item.payment_status || (item.status === 'confirmed' ? 'not_required' : 'unpaid');
			paymentCounts[key] = (paymentCounts[key] || 0) + 1;
		}
		const aiCounts = {};
		for (const item of list) {
			if (!item.ai_outcome) continue;
			aiCounts[item.ai_outcome] = (aiCounts[item.ai_outcome] || 0) + 1;
		}

		const courseMap = new Map();
		for (const item of list) {
			const label = String(item.course || 'Sans cours').trim() || 'Sans cours';
			const entry = courseMap.get(label) || { label, total: 0, confirmed: 0, participants: 0, revenue: 0 };
			entry.total += 1;
			if (confirmedStatuses.includes(item.status)) entry.confirmed += 1;
			entry.participants += Math.max(1, Number(item.participants) || 1);
			if (item.payment_status === 'paid') entry.revenue += Number(item.amount_cents || 0);
			courseMap.set(label, entry);
		}
		const courses = Array.from(courseMap.values()).sort(
			(a, b) => b.total - a.total || a.label.localeCompare(b.label, 'fr')
		);

		const months = [];
		const now = new Date();
		for (let offset = 5; offset >= 0; offset -= 1) {
			const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
			const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
			months.push({
				key,
				label: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(d).replace('.', ''),
				appointments: 0,
				revenue: 0
			});
		}
		const monthByKey = new Map(months.map((month) => [month.key, month]));
		for (const item of list) {
			const key = String(item.date || item.created || '').slice(0, 7);
			const month = monthByKey.get(key);
			if (month) month.appointments += 1;
		}
		for (const item of paidAppointments) {
			const key = String(item.paid_at || item.date || item.created || '').slice(0, 7);
			const month = monthByKey.get(key);
			if (month) month.revenue += Number(item.amount_cents || 0);
		}
		for (const order of paidOrders) {
			const key = String(order.paid_at || order.created || '').slice(0, 7);
			const month = monthByKey.get(key);
			if (month) month.revenue += Number(order.amount_cents || 0);
		}
		const maxAppointments = Math.max(1, ...months.map((month) => month.appointments));
		const maxRevenue = Math.max(1, ...months.map((month) => month.revenue));

		const messageStatusCounts = {};
		for (const message of messages || []) {
			const key = message.status || 'new';
			messageStatusCounts[key] = (messageStatusCounts[key] || 0) + 1;
		}

		return {
			totalAppointments: list.length,
			confirmed: confirmed.length,
			upcoming: upcoming.length,
			pending: list.filter((item) => item.status === 'pending').length,
			awaitingPayment: list.filter((item) => item.status === 'awaiting_payment').length,
			appointmentRevenue,
			pendingRevenue,
			shopRevenue,
			totalRevenue: appointmentRevenue + shopRevenue,
			paidOrders: paidOrders.length,
			pendingOrders: pendingOrders.length,
			activeProducts: activeProducts.length,
			statusCounts,
			paymentCounts,
			aiCounts,
			courses,
			months,
			maxAppointments,
			maxRevenue,
			messageStatusCounts,
			newMessages: messageStatusCounts.new || 0,
			members: (members || []).length,
			creations: (creations || []).length,
			galleries: (galleries || []).length,
			threads: (threads || []).length,
			inboundMails: (mails || []).filter((mail) => mail.direction === 'in').length,
			outboundMails: (mails || []).filter((mail) => mail.direction === 'out').length
		};
	});

	const statusOrder = ['pending', 'awaiting_payment', 'confirmed', 'reschedule', 'completed', 'cancelled'];
	const paymentOrder = ['unpaid', 'paid', 'refunded', 'not_required'];
	const aiLabels = {
		auto_confirmed: 'Confirmée auto',
		reschedule_sent: 'Autre date envoyée',
		refusal_pending: 'Refus à valider',
		refused: 'Refus validé',
		proposed: 'Proposition à valider',
		error: 'Erreur IA'
	};
	const messageLabels = {
		new: 'Non lus',
		read: 'Lus',
		replied: 'Répondus',
		archived: 'Archivés'
	};

	function percent(value, total) {
		if (!total) return 0;
		return Math.max(4, Math.min(100, Math.round((value / total) * 100)));
	}
</script>

<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Membres</p>
		<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{stats.members}</p>
		<p class="mt-1 text-xs text-black-500">au moins un rendez-vous confirmé</p>
	</div>
	<div class="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-sky-800">Rendez-vous à venir</p>
		<p class="mt-2 text-2xl font-semibold text-sky-900" style="font-size:1.6rem;line-height:1.2">{stats.upcoming}</p>
		<p class="mt-1 text-xs text-sky-800/80">{stats.confirmed} confirmés · {stats.pending} en attente</p>
	</div>
	<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">Chiffre d’affaires</p>
		<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">{formatPrice(stats.totalRevenue, 'eur')}</p>
		<p class="mt-1 text-xs text-emerald-800/80">cours {formatPrice(stats.appointmentRevenue, 'eur')} · boutique {formatPrice(stats.shopRevenue, 'eur')}</p>
	</div>
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Encaissements en attente</p>
		<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{formatPrice(stats.pendingRevenue, 'eur')}</p>
		<p class="mt-1 text-xs text-black-500">{stats.awaitingPayment} cours en attente de paiement</p>
	</div>
</div>

<div class="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Messages de contact</p>
		<p class="mt-2 text-xl font-semibold text-black-950">{stats.newMessages} non lus / {messages.length} au total</p>
		<p class="mt-1 text-xs text-black-500">{stats.threads} conversations · {stats.inboundMails} e-mails reçus · {stats.outboundMails} envoyés</p>
	</div>
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Boutique</p>
		<p class="mt-2 text-xl font-semibold text-black-950">{stats.paidOrders} commande{stats.paidOrders > 1 ? 's' : ''} payée{stats.paidOrders > 1 ? 's' : ''}</p>
		<p class="mt-1 text-xs text-black-500">{stats.activeProducts} produit{stats.activeProducts > 1 ? 's' : ''} actif{stats.activeProducts > 1 ? 's' : ''} · {stats.pendingOrders} en attente</p>
	</div>
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Réalisations & galeries</p>
		<p class="mt-2 text-xl font-semibold text-black-950">{stats.creations} réalisation{stats.creations > 1 ? 's' : ''}</p>
		<p class="mt-1 text-xs text-black-500">{stats.galleries} galerie{stats.galleries > 1 ? 's' : ''} de diaporama</p>
	</div>
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Total rendez-vous</p>
		<p class="mt-2 text-xl font-semibold text-black-950">{stats.totalAppointments} demandes</p>
		<p class="mt-1 text-xs text-black-500">{stats.confirmed} confirmés</p>
	</div>
</div>

<div class="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
	<section class="rounded-2xl border border-black/10 bg-white p-5">
		<header class="cem-admin-card-head">
			<p class="cem-admin-eyebrow">6 derniers mois</p>
			<h3>Activité mensuelle</h3>
		</header>
		<div class="grid gap-5 lg:grid-cols-2">
			<div>
				<p class="mb-2 text-xs font-semibold text-black-700">Rendez-vous</p>
				<div class="flex h-40 items-end gap-2">
					{#each stats.months as month (month.key)}
						<div class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
							<span class="text-[0.62rem] font-medium text-black-500">{month.appointments}</span>
							<div
								class="w-full rounded-t-lg bg-sky-400/80"
								style={`height:${percent(month.appointments, stats.maxAppointments)}%`}
								title={`${month.label} : ${month.appointments} rendez-vous`}
							></div>
							<span class="truncate text-[0.62rem] text-black-500">{month.label}</span>
						</div>
					{/each}
				</div>
			</div>
			<div>
				<p class="mb-2 text-xs font-semibold text-black-700">Chiffre d’affaires</p>
				<div class="flex h-40 items-end gap-2">
					{#each stats.months as month (month.key)}
						<div class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
							<span class="text-[0.55rem] font-medium text-black-500">
								{month.revenue > 0 ? formatPrice(month.revenue, 'eur') : '0 €'}
							</span>
							<div
								class="w-full rounded-t-lg bg-emerald-400/80"
								style={`height:${percent(month.revenue, stats.maxRevenue)}%`}
								title={`${month.label} : ${formatPrice(month.revenue, 'eur')}`}
							></div>
							<span class="truncate text-[0.62rem] text-black-500">{month.label}</span>
						</div>
					{/each}
				</div>
			</div>
		</div>
	</section>

	<section class="rounded-2xl border border-black/10 bg-white p-5">
		<header class="cem-admin-card-head">
			<p class="cem-admin-eyebrow">Répartition</p>
			<h3>Statuts et paiements</h3>
		</header>
		<div class="grid gap-3">
			<div>
				<p class="mb-1.5 text-[0.68rem] font-semibold text-black-600">Rendez-vous</p>
				<div class="flex flex-wrap gap-1.5">
					{#each statusOrder as key (key)}
						{#if stats.statusCounts[key]}
							<span class="cem-admin-pill border-black/10 bg-black-50 text-black-700">
								{STATUS_LABELS[key] || key} : {stats.statusCounts[key]}
							</span>
						{/if}
					{/each}
				</div>
			</div>
			<div>
				<p class="mb-1.5 text-[0.68rem] font-semibold text-black-600">Paiements cours</p>
				<div class="flex flex-wrap gap-1.5">
					{#each paymentOrder as key (key)}
						{#if stats.paymentCounts[key]}
							<span class="cem-admin-pill border-black/10 bg-black-50 text-black-700">
								{PAYMENT_STATUS_LABELS[key] || key} : {stats.paymentCounts[key]}
							</span>
						{/if}
					{/each}
				</div>
			</div>
			<div>
				<p class="mb-1.5 text-[0.68rem] font-semibold text-black-600">Assistant IA</p>
				<div class="flex flex-wrap gap-1.5">
					{#each Object.entries(stats.aiCounts) as [key, count] (key)}
						<span class="cem-admin-pill border-violet-200 bg-violet-50 text-violet-800">
							{aiLabels[key] || key} : {count}
						</span>
					{:else}
						<span class="text-[0.68rem] text-black-400">Aucune analyse IA enregistrée</span>
					{/each}
				</div>
			</div>
			<div>
				<p class="mb-1.5 text-[0.68rem] font-semibold text-black-600">Messages de contact</p>
				<div class="flex flex-wrap gap-1.5">
					{#each Object.entries(stats.messageStatusCounts) as [key, count] (key)}
						<span class="cem-admin-pill border-black/10 bg-black-50 text-black-700">
							{messageLabels[key] || key} : {count}
						</span>
					{:else}
						<span class="text-[0.68rem] text-black-400">Aucun message</span>
					{/each}
				</div>
			</div>
		</div>
	</section>
</div>

<div class="mt-4 overflow-hidden rounded-2xl border border-black/10 bg-white">
	<header class="cem-admin-card-head border-b border-black/10 px-5 pt-4">
		<p class="cem-admin-eyebrow">Catalogue</p>
		<h3>Rendez-vous par cours</h3>
	</header>
	{#if stats.courses.length === 0}
		<p class="px-5 py-8 text-center text-xs text-black-500">Aucun rendez-vous enregistré.</p>
	{:else}
		<div class="overflow-x-auto">
			<table class="w-full border-collapse text-left text-xs">
				<thead class="bg-black-50 text-[0.65rem] uppercase tracking-[0.12em] text-black-500">
					<tr>
						<th class="px-5 py-3 font-semibold">Cours</th>
						<th class="px-4 py-3 font-semibold">Demandes</th>
						<th class="px-4 py-3 font-semibold">Confirmés</th>
						<th class="px-4 py-3 font-semibold">Participants</th>
						<th class="px-4 py-3 font-semibold">Chiffre d’affaires</th>
					</tr>
				</thead>
				<tbody>
					{#each stats.courses as course (course.label)}
						<tr class="border-t border-black/5 hover:bg-black-50/50">
							<td class="px-5 py-3.5 font-medium text-black-900">{course.label}</td>
							<td class="px-4 py-3.5 text-black-600">{course.total}</td>
							<td class="px-4 py-3.5 text-black-600">{course.confirmed}</td>
							<td class="px-4 py-3.5 text-black-600">{course.participants}</td>
							<td class="px-4 py-3.5 font-medium text-black-900">{formatPrice(course.revenue, 'eur')}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
