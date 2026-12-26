<script>
	import { invalidateAll } from '$app/navigation';
	import {
		DEFAULT_CATALOG,
		appointmentSlotId,
		getActiveCourses,
		getSlotLabel,
		getSlotsForCourse,
		normalizeCatalog
	} from '$lib/catalog.js';
	import { isoDate } from '$lib/utils.js';
	import { notify } from '$lib/ui/toast.svelte.js';

	let { appointment, maxParticipants = 5, catalog = DEFAULT_CATALOG } = $props();

	const normalizedCatalog = $derived(normalizeCatalog(catalog));
	const activeCourses = $derived(getActiveCourses(normalizedCatalog));
	const appointmentCourse = $derived(String(appointment.course || '').trim());
	const currentSlotId = $derived(appointmentSlotId(appointment));

	const minDate = (() => {
		const d = new Date();
		d.setDate(d.getDate() + 1);
		return isoDate(d);
	})();

	const initialCatalog = normalizeCatalog(catalog);
	const initialCourse = String(appointment.course || '').trim();
	let date = $state(isoDate(appointment.date));
	let course = $state(initialCourse || getActiveCourses(initialCatalog)[0]?.label || '');
	let slot = $state(
		appointmentSlotId(appointment) ||
			getSlotsForCourse(initialCatalog, initialCourse)[0]?.id ||
			''
	);
	let participants = $state(Number(appointment.participants || 1));
	let saving = $state(false);
	let error = $state('');
	let success = $state('');

	$effect(() => {
		// Resynchronise le formulaire si les données du rendez-vous changent après
		// une modification ou un rechargement temps réel.
		date = isoDate(appointment.date);
		slot =
			appointmentSlotId(appointment) ||
			getSlotsForCourse(normalizedCatalog, appointment.course)[0]?.id ||
			'';
		course = String(appointment.course || '').trim() || activeCourses[0]?.label || '';
		participants = Number(appointment.participants || 1);
	});

	async function save(event) {
		event.preventDefault();
		error = '';
		success = '';
		saving = true;
		try {
			const res = await fetch(`/api/client/appointments/${appointment.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					date,
					slot,
					course,
					participants: Number(participants)
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Modification impossible.');
			success = data?.changed
				? 'Votre rendez-vous a été modifié.'
				: 'Aucune modification à enregistrer.';
			notify.success(success);
			await invalidateAll();
		} catch (err) {
			error = err.message || 'Modification impossible.';
			notify.error(error);
		} finally {
			saving = false;
		}
	}

	const participantOptions = $derived(
		Array.from({ length: Math.max(1, maxParticipants) }, (_, i) => i + 1)
	);
	const courseOptions = $derived.by(() => {
		const labels = activeCourses.map((item) => item.label);
		return course && !labels.includes(course) ? [...labels, course] : labels;
	});
	const slotOptions = $derived.by(() => {
		const list = getSlotsForCourse(normalizedCatalog, course);
		if (
			slot &&
			slot === currentSlotId &&
			course === appointmentCourse &&
			!list.some((item) => item.id === slot)
		) {
			return [...list, { id: slot, label: getSlotLabel(normalizedCatalog, slot) }];
		}
		return list;
	});

	$effect(() => {
		const ids = slotOptions.map((item) => item.id);
		if (slot && ids.length && !ids.includes(slot)) slot = ids[0];
	});
</script>

<form class="rounded-2xl border border-black/10 bg-white p-5" onsubmit={save}>
	<header class="cem-admin-card-head">
		<p class="cem-admin-eyebrow">Rendez-vous confirmé</p>
		<h3>{appointment.course || 'Cours de mosaïque'}</h3>
	</header>

	<dl class="cem-admin-info-list">
		<div>
			<dt>Référence</dt>
			<dd>{appointment.reference || '—'}</dd>
		</div>
		<div>
			<dt>Date et créneau</dt>
			<dd>
				{isoDate(appointment.date) || '—'} · {getSlotLabel(normalizedCatalog, currentSlotId) || currentSlotId || '—'}
			</dd>
		</div>
	</dl>

	<div class="mt-4 grid gap-3 border-t border-black/10 pt-4 sm:grid-cols-2 lg:grid-cols-4">
		<label class="cem-admin-field">
			<span>Date souhaitée</span>
			<input type="date" required min={minDate} bind:value={date} />
		</label>
		<label class="cem-admin-field">
			<span>Créneau</span>
			<select bind:value={slot}>
				{#each slotOptions as item (item.id)}
					<option value={item.id}>{item.label}</option>
				{/each}
			</select>
		</label>
		<label class="cem-admin-field">
			<span>Cours</span>
			<select bind:value={course}>
				{#each courseOptions as item (item)}
					<option value={item}>{item}</option>
				{/each}
			</select>
		</label>
		<label class="cem-admin-field">
			<span>Nombre de personnes</span>
			<select bind:value={participants}>
				{#each participantOptions as count (count)}
					<option value={count}>{count} {count > 1 ? 'personnes' : 'personne'}</option>
				{/each}
			</select>
		</label>
	</div>

	{#if error}
		<p class="cem-admin-reply-error mt-3">{error}</p>
	{/if}
	{#if success}
		<p class="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
			{success}
		</p>
	{/if}

	<div class="cem-admin-detail-actions">
		<button type="submit" class="cem-admin-btn is-primary" disabled={saving}>
			{saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
		</button>
	</div>
</form>
