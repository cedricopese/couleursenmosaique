<script>
	import Icon from '$lib/components/ui/AdminIcon.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { formatCatalogPrice, normalizeCatalog, slugifyCatalogId } from '$lib/catalog.js';

	let { catalog = null, onupdate = null } = $props();

	function priceToInput(cents) {
		const amount = Math.max(0, Math.round(Number(cents) || 0)) / 100;
		return amount.toFixed(2).replace('.', ',');
	}

	function parsePriceInput(value) {
		const normalized = String(value ?? '').trim().replace(',', '.');
		if (!normalized) return null;
		const amount = Number(normalized);
		if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) return null;
		return Math.round(amount * 100);
	}

	function cloneCatalog(source) {
		const clean = normalizeCatalog(source);
		return {
			slots: clean.slots.map((slot) => ({ ...slot, priceInput: priceToInput(slot.price_cents) })),
			slot_sets: clean.slot_sets.map((set) => ({ ...set, slot_ids: [...set.slot_ids] })),
			courses: clean.courses.map((course) => ({
				...course,
				priceInput: priceToInput(course.price_cents),
				slot_set_ids: [...course.slot_set_ids]
			}))
		};
	}

	let slots = $state([]);
	let slotSets = $state([]);
	let courses = $state([]);
	let saving = $state(false);

	function load(source) {
		const clean = cloneCatalog(source);
		slots = clean.slots;
		slotSets = clean.slot_sets;
		courses = clean.courses;
	}

	load(catalog);

	let loadedCatalog = null;
	$effect(() => {
		if (catalog === loadedCatalog) return;
		loadedCatalog = catalog;
		load(catalog);
	});

	function nextId(base, used) {
		const root = slugifyCatalogId(base, 'element');
		let candidate = root;
		let counter = 2;
		while (used.has(candidate)) {
			candidate = `${root}-${counter}`;
			counter += 1;
		}
		return candidate;
	}

	function addSlot() {
		const used = new Set(slots.map((slot) => slot.id));
		slots = [
			...slots,
			{ id: nextId('creneau', used), label: '', priceInput: priceToInput(0), active: true }
		];
	}

	function removeSlot(slotId) {
		const slot = slots.find((item) => item.id === slotId);
		if (!confirm(`Supprimer le créneau « ${slot?.label || slotId} » ? Il sera retiré des jeux de créneaux.`)) {
			return;
		}
		slots = slots.filter((item) => item.id !== slotId);
		slotSets = slotSets.map((set) => ({
			...set,
			slot_ids: set.slot_ids.filter((id) => id !== slotId)
		}));
	}

	function toggleSlotInSet(setId, slotId, checked) {
		slotSets = slotSets.map((set) => {
			if (set.id !== setId) return set;
			const ids = new Set(set.slot_ids);
			if (checked) ids.add(slotId);
			else ids.delete(slotId);
			return {
				...set,
				slot_ids: slots.map((slot) => slot.id).filter((id) => ids.has(id))
			};
		});
	}

	function addSlotSet() {
		const used = new Set(slotSets.map((set) => set.id));
		slotSets = [
			...slotSets,
			{ id: nextId('jeu', used), label: '', slot_ids: slots.filter((slot) => slot.active).map((slot) => slot.id) }
		];
	}

	function removeSlotSet(setId) {
		const set = slotSets.find((item) => item.id === setId);
		if (!confirm(`Supprimer le jeu de créneaux « ${set?.label || setId} » ? Il sera détaché des cours.`)) {
			return;
		}
		slotSets = slotSets.filter((item) => item.id !== setId);
		courses = courses.map((course) => ({
			...course,
			slot_set_ids: course.slot_set_ids.filter((id) => id !== setId)
		}));
	}

	function toggleSetInCourse(courseId, setId, checked) {
		courses = courses.map((course) => {
			if (course.id !== courseId) return course;
			const ids = new Set(course.slot_set_ids);
			if (checked) ids.add(setId);
			else ids.delete(setId);
			return {
				...course,
				slot_set_ids: slotSets.map((set) => set.id).filter((id) => ids.has(id))
			};
		});
	}

	function addCourse() {
		const used = new Set(courses.map((course) => course.id));
		courses = [
			...courses,
			{
				id: nextId('cours', used),
				label: '',
				priceInput: priceToInput(2800),
				slot_set_ids: [],
				active: true
			}
		];
	}

	function removeCourse(courseId) {
		const course = courses.find((item) => item.id === courseId);
		if (!confirm(`Supprimer le cours « ${course?.label || courseId} » ?`)) return;
		courses = courses.filter((item) => item.id !== courseId);
	}

	function previewSlotsForCourse(course) {
		const setIds = new Set(course.slot_set_ids || []);
		let allowed = null;
		if (setIds.size) {
			const ids = new Set();
			for (const set of slotSets) {
				if (!setIds.has(set.id)) continue;
				for (const slotId of set.slot_ids || []) ids.add(slotId);
			}
			if (ids.size) allowed = ids;
		}
		return slots.filter(
			(slot) => slot.active !== false && (!allowed || allowed.has(slot.id))
		);
	}

	function courseSlotTotalLabel(course, slot) {
		const base = parsePriceInput(course.priceInput);
		const surcharge = parsePriceInput(slot.priceInput);
		if (base === null || surcharge === null) return '—';
		return formatCatalogPrice(base + surcharge);
	}

	async function save(event) {
		event.preventDefault();
		const parsedSlots = [];
		for (const slot of slots) {
			const priceCents = parsePriceInput(slot.priceInput);
			if (priceCents === null) {
				notify.error(`Supplément invalide pour le créneau « ${slot.label || slot.id} ».`);
				return;
			}
			parsedSlots.push({
				id: slot.id,
				label: slot.label,
				price_cents: priceCents,
				active: slot.active
			});
		}
		const parsedCourses = [];
		for (const course of courses) {
			const priceCents = parsePriceInput(course.priceInput);
			if (priceCents === null || priceCents < 100) {
				notify.error(`Le prix du cours « ${course.label || course.id} » doit être d’au moins 1 €.`);
				return;
			}
			parsedCourses.push({
				id: course.id,
				label: course.label,
				price_cents: priceCents,
				slot_set_ids: course.slot_set_ids,
				active: course.active
			});
		}

		saving = true;
		try {
			const res = await fetch('/api/admin/catalog', {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					catalog: {
						slots: parsedSlots,
						slot_sets: slotSets,
						courses: parsedCourses
					}
				})
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Enregistrement impossible.');
			load(result.catalog);
			onupdate?.(result.catalog);
			const stripeSync = result?.stripeSync;
			if (stripeSync && stripeSync.synced === false && stripeSync.reason !== 'not_configured') {
				const firstError =
					stripeSync.results?.find((item) => !item.ok)?.error ||
					'vérifiez la connexion Stripe dans l’onglet Paiement.';
				notify.warning(`Cours et créneaux enregistrés, mais synchronisation Stripe incomplète : ${firstError}`);
			} else {
				notify.success('Cours, prix et créneaux enregistrés.');
			}
		} catch (error) {
			notify.error(error.message);
		} finally {
			saving = false;
		}
	}
</script>

<form class="grid gap-4" onsubmit={save}>
	<div class="rounded-2xl border border-black/10 bg-white p-5">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
			Réservations
		</p>
		<h2 class="!m-0 mt-1 text-xl font-semibold text-black-950" style="font-size:1.3rem;line-height:1.25">
			Cours, créneaux et jeux de créneaux
		</h2>
		<p class="mt-2 text-xs leading-5 text-black-600">
			Ces éléments alimentent le formulaire de contact, le formulaire de réservation, l’espace
			client, les e-mails, l’administration et les règles de l’assistant IA. Les modifications
			sont appliquées immédiatement après l’enregistrement.
		</p>
		<p class="mt-2 text-xs leading-5 text-black-500">
			Chaque cours a son propre prix par personne. Le supplément d’un créneau s’ajoute à ce prix
			(par exemple un cours à 28 € avec un supplément de 6 € le samedi matin donne 34 € par
			personne). Un produit Stripe au tarif de base du cours est créé ou mis à jour
			automatiquement pour chaque cours, ainsi qu’un produit « Supplément créneau » pour chaque
			créneau dont le supplément est supérieur à 0.
		</p>
	</div>

	<div class="grid gap-4 lg:grid-cols-2">
		<section class="rounded-2xl border border-black/10 bg-white p-5">
			<header class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						Horaires
					</p>
					<h3 class="!m-0 mt-0.5 text-base font-semibold text-black-950">Créneaux</h3>
				</div>
				<button
					type="button"
					class="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-black-700 transition hover:bg-black-50"
					onclick={addSlot}
				>
					<Icon name="plus" size={14} /> Ajouter un créneau
				</button>
			</header>
			<div class="mt-4 grid gap-2.5">
				{#each slots as slot (slot.id)}
					<div class="flex flex-wrap items-center gap-2 rounded-xl border border-black/10 bg-black-50/40 px-3 py-2">
						<input
							type="text"
							class="min-w-[200px] flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Libellé du créneau (ex. Mercredi matin 9h30 – 12h)"
							aria-label="Libellé du créneau"
							bind:value={slot.label}
						/>
						<label class="flex items-center gap-1.5 text-xs font-medium text-black-700">
							<span>Supplément (€)</span>
							<input
								type="text"
								inputmode="decimal"
								class="w-20 rounded-lg border border-black/10 bg-white px-2 py-2 text-sm outline-none focus:border-blue-500"
								placeholder="0,00"
								title="Montant ajouté au prix du cours pour ce créneau"
								aria-label="Supplément du créneau en euros"
								bind:value={slot.priceInput}
							/>
						</label>
						<label class="flex items-center gap-1.5 text-xs font-medium text-black-700">
							<input type="checkbox" class="h-4 w-4 accent-emerald-600" bind:checked={slot.active} />
							Actif
						</label>
						<button
							type="button"
							class="rounded-lg bg-red-50 p-2 text-red-700 transition hover:bg-red-100"
							title="Supprimer le créneau"
							aria-label="Supprimer le créneau"
							onclick={() => removeSlot(slot.id)}
						>
							<Icon name="trash" size={14} />
						</button>
					</div>
				{/each}
			</div>
		</section>

		<section class="rounded-2xl border border-black/10 bg-white p-5">
			<header class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						Groupes
					</p>
					<h3 class="!m-0 mt-0.5 text-base font-semibold text-black-950">
						Jeux de créneaux
					</h3>
				</div>
				<button
					type="button"
					class="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-black-700 transition hover:bg-black-50"
					onclick={addSlotSet}
				>
					<Icon name="plus" size={14} /> Ajouter un jeu
				</button>
			</header>
			<div class="mt-4 grid gap-3">
				{#each slotSets as set (set.id)}
					<div class="rounded-xl border border-black/10 bg-black-50/40 p-3">
						<div class="flex items-center gap-2">
							<input
								type="text"
								class="min-w-0 flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
								placeholder="Nom du jeu (ex. Mercredis et samedis)"
								aria-label="Nom du jeu de créneaux"
								bind:value={set.label}
							/>
							<button
								type="button"
								class="rounded-lg bg-red-50 p-2 text-red-700 transition hover:bg-red-100"
								title="Supprimer le jeu de créneaux"
								aria-label="Supprimer le jeu de créneaux"
								onclick={() => removeSlotSet(set.id)}
							>
								<Icon name="trash" size={14} />
							</button>
						</div>
						<div class="mt-2.5 flex flex-wrap gap-1.5">
							{#each slots as slot (slot.id)}
								<label
									class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] font-medium transition {set.slot_ids.includes(
										slot.id
									)
										? 'border-blue-300 bg-blue-50 text-blue-800'
										: 'border-black/10 bg-white text-black-500'}"
								>
									<input
										type="checkbox"
										class="h-3.5 w-3.5 accent-blue-600"
										checked={set.slot_ids.includes(slot.id)}
										onchange={(event) =>
											toggleSlotInSet(set.id, slot.id, event.currentTarget.checked)}
									/>
									{slot.label || '(sans libellé)'}{slot.active === false ? ' · inactif' : ''}
								</label>
							{/each}
						</div>
					</div>
				{:else}
					<p class="rounded-xl border border-dashed border-black/15 p-4 text-xs text-black-500">
						Aucun jeu de créneaux. Sans jeu associé, un cours propose tous les créneaux actifs.
					</p>
				{/each}
			</div>
		</section>
	</div>

	<section class="rounded-2xl border border-black/10 bg-white p-5">
		<header class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
					Offre
				</p>
				<h3 class="!m-0 mt-0.5 text-base font-semibold text-black-950">Cours</h3>
			</div>
			<button
				type="button"
				class="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-black-700 transition hover:bg-black-50"
				onclick={addCourse}
			>
				<Icon name="plus" size={14} /> Ajouter un cours
			</button>
		</header>
		<p class="mt-2 text-[0.7rem] leading-5 text-black-500">
			Un cours propose les créneaux issus des jeux cochés. Si aucun jeu n’est coché, tous les
			créneaux actifs sont proposés.
		</p>
		<div class="mt-4 grid gap-3">
			{#each courses as course (course.id)}
				<div class="rounded-xl border border-black/10 bg-black-50/40 p-3">
					<div class="flex flex-wrap items-center gap-2">
						<input
							type="text"
							class="min-w-[220px] flex-1 rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Libellé du cours"
							aria-label="Libellé du cours"
							bind:value={course.label}
						/>
						<label class="flex items-center gap-1.5 text-xs font-medium text-black-700">
							<span>Prix (€)</span>
							<input
								type="text"
								inputmode="decimal"
								class="w-20 rounded-lg border border-black/10 bg-white px-2 py-2 text-sm outline-none focus:border-blue-500"
								placeholder="28,00"
								title="Prix de base du cours par personne"
								aria-label="Prix du cours en euros"
								bind:value={course.priceInput}
							/>
						</label>
						<label class="flex items-center gap-1.5 text-xs font-medium text-black-700">
							<input type="checkbox" class="h-4 w-4 accent-emerald-600" bind:checked={course.active} />
							Actif
						</label>
						<button
							type="button"
							class="rounded-lg bg-red-50 p-2 text-red-700 transition hover:bg-red-100"
							title="Supprimer le cours"
							aria-label="Supprimer le cours"
							onclick={() => removeCourse(course.id)}
						>
							<Icon name="trash" size={14} />
						</button>
					</div>
					<div class="mt-2.5 flex flex-wrap items-center gap-1.5">
						<span class="mr-1 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-black-500">
							Jeux de créneaux
						</span>
						{#each slotSets as set (set.id)}
							<label
								class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.7rem] font-medium transition {course.slot_set_ids.includes(
									set.id
								)
									? 'border-emerald-300 bg-emerald-50 text-emerald-800'
									: 'border-black/10 bg-white text-black-500'}"
							>
								<input
									type="checkbox"
									class="h-3.5 w-3.5 accent-emerald-600"
									checked={course.slot_set_ids.includes(set.id)}
									onchange={(event) =>
										toggleSetInCourse(course.id, set.id, event.currentTarget.checked)}
								/>
								{set.label || '(sans libellé)'}
							</label>
						{:else}
							<span class="text-[0.7rem] text-black-400">Aucun jeu de créneaux disponible</span>
						{/each}
					</div>
					<div class="mt-2 flex flex-wrap items-center gap-1.5">
						<span class="mr-1 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-black-500">
							Prix par créneau
						</span>
						{#each previewSlotsForCourse(course) as slot (slot.id)}
							<span class="inline-flex items-center rounded-full border border-black/10 bg-white px-2.5 py-1 text-[0.7rem] font-medium text-black-700">
								{slot.label || slot.id} : {courseSlotTotalLabel(course, slot)}
							</span>
						{:else}
							<span class="text-[0.7rem] text-black-400">Aucun créneau actif</span>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	</section>

	<div class="flex flex-wrap items-center justify-end gap-2">
		<button
			type="submit"
			disabled={saving}
			class="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
			style="background-color:#2563eb;color:#fff"
		>
			<Icon name="save" size={14} />
			{saving ? 'Enregistrement…' : 'Enregistrer les cours et créneaux'}
		</button>
	</div>
</form>
