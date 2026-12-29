<script>
	import Icon from '$lib/components/ui/AdminIcon.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';
	import {
		AI_EDITOR_SKILLS,
		AI_WEEKDAYS,
		DEFAULT_AI_SETTINGS,
		defaultDaysForSlot,
		formatClosuresText,
		sanitizeAiSettings
	} from '$lib/ai-settings.js';
	import { normalizeCatalog } from '$lib/catalog.js';

	let { ai = null, configured = false, catalog = null, onupdate = null } = $props();

	const initial = sanitizeAiSettings(ai || DEFAULT_AI_SETTINGS);
	const catalogSlots = $derived(normalizeCatalog(catalog).slots);

	function withCatalogSlots(source) {
		const next = {};
		for (const slot of catalogSlots) {
			next[slot.id] = Array.isArray(source?.[slot.id])
				? [...source[slot.id]]
				: defaultDaysForSlot(slot.id);
		}
		return next;
	}

	let enabled = $state(initial.enabled);
	let autoConfirm = $state(initial.auto_confirm);
	let autoReschedule = $state(initial.auto_reschedule);
	let baseUrl = $state(initial.base_url);
	let model = $state(initial.model);
	let days = $state(withCatalogSlots(initial.slot_days));
	let minLeadDays = $state(initial.min_lead_days);
	let maxLeadDays = $state(initial.max_lead_days);
	let capacity = $state(initial.capacity);
	let closuresText = $state(formatClosuresText(initial.closures));
	let refusalReasonsText = $state(initial.refusal_reasons.join('\n'));
	let instructions = $state(initial.instructions);
	let replyInstructions = $state(initial.reply_instructions);
	let replyKnowledge = $state(initial.reply_knowledge || '');
	let editorEnabled = $state(initial.editor_enabled !== false);
	let editorSkills = $state({ ...(initial.editor_skills || {}) });
	let editorInstructions = $state(initial.editor_instructions || '');
	let editorCustomSkills = $state(initial.editor_custom_skills || '');
	let clearingEditorHistory = $state(false);
	let saving = $state(false);

	function toggleEditorSkill(key, checked) {
		editorSkills = { ...editorSkills, [key]: checked };
	}

	async function clearEditorHistory() {
		if (clearingEditorHistory) return;
		if (
			!confirm(
				'Vider tout l’historique de l’assistant IA de l’éditeur (conversation et journal des modifications passées) ? L’assistant repartira sans contexte. Cette action est irréversible.'
			)
		) {
			return;
		}
		clearingEditorHistory = true;
		try {
			const res = await fetch('/api/edit/ai', { method: 'DELETE' });
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Effacement impossible.');
			notify.success('Historique de l’assistant de l’éditeur vidé.');
		} catch (error) {
			notify.error(error.message || 'Effacement impossible.');
		} finally {
			clearingEditorHistory = false;
		}
	}

	$effect(() => {
		const next = withCatalogSlots(days);
		if (JSON.stringify(next) !== JSON.stringify(days)) days = next;
	});

	function toggleDay(key, value) {
		const current = days[key] || [];
		const next = current.includes(value)
			? current.filter((day) => day !== value)
			: [...current, value].sort((a, b) => a - b);
		days = { ...days, [key]: next };
	}

	async function save(event) {
		event.preventDefault();
		saving = true;
		try {
			const res = await fetch('/api/admin/ai', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					enabled,
					auto_confirm: autoConfirm,
					auto_reschedule: autoReschedule,
					base_url: baseUrl,
					model,
					slot_days: days,
					min_lead_days: Number(minLeadDays),
					max_lead_days: Number(maxLeadDays),
					capacity: Number(capacity),
					closures: closuresText,
					refusal_reasons: refusalReasonsText,
					instructions,
					reply_instructions: replyInstructions,
					reply_knowledge: replyKnowledge,
					editor_enabled: editorEnabled,
					editor_skills: editorSkills,
					editor_instructions: editorInstructions,
					editor_custom_skills: editorCustomSkills
				})
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Enregistrement impossible.');
			if (result?.ai) {
				const clean = sanitizeAiSettings(result.ai);
				enabled = clean.enabled;
				autoConfirm = clean.auto_confirm;
				autoReschedule = clean.auto_reschedule;
				baseUrl = clean.base_url;
				model = clean.model;
				days = withCatalogSlots(clean.slot_days);
				minLeadDays = clean.min_lead_days;
				maxLeadDays = clean.max_lead_days;
				capacity = clean.capacity;
				closuresText = formatClosuresText(clean.closures);
				refusalReasonsText = clean.refusal_reasons.join('\n');
				instructions = clean.instructions;
				replyInstructions = clean.reply_instructions;
				replyKnowledge = clean.reply_knowledge || '';
				editorEnabled = clean.editor_enabled !== false;
				editorSkills = { ...(clean.editor_skills || {}) };
				editorInstructions = clean.editor_instructions || '';
				editorCustomSkills = clean.editor_custom_skills || '';
			}
			onupdate?.({
				ai: result?.ai ? sanitizeAiSettings(result.ai) : null,
				configured: Boolean(result?.configured ?? configured)
			});
			notify.success('Réglages IA enregistrés.');
		} catch (error) {
			notify.error(error.message);
		} finally {
			saving = false;
		}
	}
</script>

<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
	<form class="rounded-2xl border border-black/10 bg-white p-5" onsubmit={save}>
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
			Assistant IA
		</p>
		<h2 class="!m-0 mt-1 text-xl font-semibold text-black-950" style="font-size:1.3rem;line-height:1.25">
			Réglages de l’IA et des réservations
		</h2>

		<div
			class="mt-4 rounded-xl border px-4 py-3 text-xs leading-5 {configured
				? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
				: 'border-amber-200 bg-amber-50/70 text-amber-900'}"
		>
			<p class="font-semibold">
				{configured
					? 'Clé API IA détectée : les demandes sont analysées par le modèle configuré.'
					: 'Mode démonstration : aucune clé API IA configurée.'}
			</p>
			<p class="mt-1">
				{#if configured}
					Les analyses utilisent le modèle et l’URL configurés ci-dessous. En cas d’erreur de l’API,
					la demande reste en attente et l’erreur est signalée dans l’onglet Rendez-vous.
				{:else}
					Sans clé <code class="rounded bg-white/70 px-1 py-0.5">OPENAI_API_KEY</code> dans le fichier
					<code class="rounded bg-white/70 px-1 py-0.5">.env</code> du serveur, l’assistant applique
					uniquement les règles locales ci-dessous (dates, délais, fermetures, capacité). Ajoutez la clé
					puis redémarrez l’application pour activer l’IA.
				{/if}
			</p>
		</div>

		<div class="mt-5 grid gap-3 sm:grid-cols-2">
			<label class="flex items-center gap-2 rounded-xl border border-black/10 bg-black-50/40 px-3 py-2.5 text-xs font-medium text-black-800 sm:col-span-2">
				<input type="checkbox" class="h-4 w-4 accent-blue-600" bind:checked={enabled} />
				<span>Activer l’analyse automatique des nouvelles demandes de réservation</span>
			</label>
			<label class="flex items-center gap-2 rounded-xl border border-black/10 bg-emerald-50/50 px-3 py-2.5 text-xs font-medium text-black-800">
				<input type="checkbox" class="h-4 w-4 accent-emerald-600" bind:checked={autoConfirm} />
				<span>Confirmer automatiquement et envoyer le lien de paiement</span>
			</label>
			<label class="flex items-center gap-2 rounded-xl border border-black/10 bg-amber-50/50 px-3 py-2.5 text-xs font-medium text-black-800">
				<input type="checkbox" class="h-4 w-4 accent-amber-600" bind:checked={autoReschedule} />
				<span>Envoyer automatiquement l’invitation à choisir une autre date</span>
			</label>
			<p class="rounded-xl border border-red-200 bg-red-50/60 px-3 py-2.5 text-[0.7rem] leading-5 text-red-800 sm:col-span-2">
				<strong>Les refus ne sont jamais envoyés automatiquement.</strong> L’IA propose le refus avec un
				motif ; vous le validez ou le refusez dans l’onglet Rendez-vous.
			</p>
		</div>

		<div class="mt-6 grid gap-4 sm:grid-cols-2">
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">Modèle IA</span>
				<input
					type="text"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					placeholder="gpt-4.1-mini"
					bind:value={model}
				/>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">URL de base de l’API</span>
				<input
					type="url"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					placeholder="https://api.openai.com/v1"
					bind:value={baseUrl}
				/>
			</label>
		</div>

		<div class="mt-6 border-t border-black/10 pt-5">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
				Jours d’ouverture par créneau
			</p>
			<p class="mt-1 text-[0.68rem] leading-4 text-black-500">
				Les créneaux disponibles proviennent de l’onglet « Cours & créneaux ».
			</p>
			<div class="mt-3 grid gap-2.5">
				{#each catalogSlots as slot (slot.id)}
					<div class="flex flex-wrap items-center gap-2 rounded-xl border border-black/10 bg-black-50/40 px-3 py-2.5">
						<span class="min-w-[210px] text-xs font-medium text-black-800">
							{slot.label}{slot.active === false ? ' (inactif)' : ''}
						</span>
						<div class="flex flex-wrap items-center gap-1.5">
							{#each AI_WEEKDAYS as day (day.value)}
								<label
									class="inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[0.7rem] font-medium transition {days[
										slot.id
									]?.includes(day.value)
										? 'border-blue-300 bg-blue-50 text-blue-800'
										: 'border-black/10 bg-white text-black-500'}"
								>
									<input
										type="checkbox"
										class="h-3.5 w-3.5 accent-blue-600"
										checked={days[slot.id]?.includes(day.value)}
										onchange={() => toggleDay(slot.id, day.value)}
									/>
									{day.label}
								</label>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</div>

		<div class="mt-6 grid gap-4 sm:grid-cols-3">
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">Délai minimum (jours)</span>
				<input
					type="number"
					min="0"
					max="60"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					bind:value={minLeadDays}
				/>
				<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
					1 = à partir de demain.
				</span>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">Délai maximum (jours)</span>
				<input
					type="number"
					min="0"
					max="730"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					bind:value={maxLeadDays}
				/>
				<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">0 = sans limite.</span>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">Capacité par créneau</span>
				<input
					type="number"
					min="0"
					max="50"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					bind:value={capacity}
				/>
				<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
					0 = utiliser la capacité du réglage Réservation.
				</span>
			</label>
		</div>

		<div class="mt-5 grid gap-4">
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">Dates de fermeture</span>
				<textarea
					rows="4"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					placeholder={'2026-12-24 au 2027-01-04 — Vacances de Noël\n2027-05-01'}
					bind:value={closuresText}
				></textarea>
				<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
					Une période par ligne : <code>AAAA-MM-JJ</code> ou
					<code>AAAA-MM-JJ au AAAA-MM-JJ — libellé</code>.
				</span>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">Motifs de refus (un par ligne)</span>
				<textarea
					rows="4"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					bind:value={refusalReasonsText}
				></textarea>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">
					Consignes pour les réservations
				</span>
				<textarea
					rows="4"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					placeholder="Ex : Accepter les groupes uniquement le samedi après-midi. Refuser les demandes de stage pendant les vacances de Noël."
					bind:value={instructions}
				></textarea>
				<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
					Utilisées par l’IA pour nuancer ses décisions (en plus des règles ci-dessus).
				</span>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">
					Consignes pour les réponses aux messages
				</span>
				<textarea
					rows="4"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					placeholder="Ex : Toujours proposer de réserver via le formulaire en ligne. Ne pas communiquer de disponibilités précises."
					bind:value={replyInstructions}
				></textarea>
				<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
					Règles de comportement et de ton pour les brouillons de réponse aux messages.
				</span>
			</label>
			<label class="block">
				<span class="mb-1 block text-xs font-medium text-black-700">
					Informations complémentaires pour les brouillons
				</span>
				<textarea
					rows="6"
					class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
					placeholder={'Ex : L’atelier dispose de deux places de parking privées.\nLes bons cadeaux sont valables 12 mois.\nPour les groupes de plus de 5 personnes, proposer de contacter l’atelier par téléphone.'}
					bind:value={replyKnowledge}
				></textarea>
				<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
					Informations factuelles ajoutées au prompt de génération des brouillons (en plus des pages du site, de la fiche demande, du rendez-vous lié et de l’historique).
				</span>
			</label>
		</div>

		<div class="mt-6 border-t border-black/10 pt-5">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
				Assistant IA de l’éditeur
			</p>
			<p class="mt-1 text-[0.68rem] leading-4 text-black-500">
				Réglages de l’assistant conversationnel affiché tout en bas du panneau de l’éditeur
				(bouton « Éditer le site »). Les compétences cochées contrôlent réellement ce que l’IA
				est autorisée à modifier.
			</p>
			<label class="mt-3 flex items-center gap-2 rounded-xl border border-black/10 bg-blue-50/40 px-3 py-2.5 text-xs font-medium text-black-800">
				<input type="checkbox" class="h-4 w-4 accent-blue-600" bind:checked={editorEnabled} />
				<span>Activer l’assistant IA dans l’éditeur</span>
			</label>

			<div class="mt-4 grid gap-2 sm:grid-cols-2">
				{#each AI_EDITOR_SKILLS as skill (skill.key)}
					<label class="flex cursor-pointer items-start gap-2 rounded-xl border border-black/10 bg-black-50/30 px-3 py-2.5 text-black-800 transition hover:bg-black-50/60">
						<input
							type="checkbox"
							class="mt-0.5 h-4 w-4 flex-none accent-blue-600"
							checked={editorSkills[skill.key] !== false}
							onchange={(event) => toggleEditorSkill(skill.key, event.currentTarget.checked)}
						/>
						<span class="min-w-0">
							<span class="block text-xs font-medium">{skill.label}</span>
							<span class="mt-0.5 block text-[0.66rem] leading-4 text-black-500">
								{skill.description}
							</span>
						</span>
					</label>
				{/each}
			</div>

			<div class="mt-4 grid gap-4">
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">
						Skills personnalisées (une par ligne)
					</span>
					<textarea
						rows="5"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						placeholder={'Ex : Toujours proposer des textes courts et chaleureux.\nNe jamais modifier les mentions légales sans validation.\nPour les boutons, privilégier « Réserver mon cours ».'}
						bind:value={editorCustomSkills}
					></textarea>
					<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
						Chaque ligne est ajoutée aux compétences de l’assistant de l’éditeur, en plus des
						règles de sécurité et des compétences cochées ci-dessus.
					</span>
				</label>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">
						Consignes pour l’assistant de l’éditeur
					</span>
					<textarea
						rows="4"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						placeholder="Ex : Utiliser un ton sobre et précis. Poser une question avant toute suppression de contenu."
						bind:value={editorInstructions}
					></textarea>
					<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
						Rôle, ton et règles de comportement de l’assistant pendant la conversation d’édition.
					</span>
				</label>
			</div>

			<div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/50 px-3 py-2.5">
				<div class="min-w-0">
					<p class="text-xs font-medium text-red-900">Historique persistant de l’assistant</p>
					<p class="mt-0.5 text-[0.68rem] leading-4 text-red-800/80">
						Efface la conversation et le journal des modifications passées (l’assistant
						repart sans contexte). Le bouton « Effacer » de l’éditeur ne vide que
						l’affichage local.
					</p>
				</div>
				<button
					type="button"
					disabled={clearingEditorHistory}
					class="flex-none rounded-full border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-60"
					onclick={clearEditorHistory}
				>
					{clearingEditorHistory ? 'Effacement…' : 'Vider tout l’historique'}
				</button>
			</div>
		</div>

		<div class="mt-5 flex flex-wrap items-center justify-end gap-2">
			<button
				type="submit"
				disabled={saving}
				class="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
				style="background-color:#2563eb;color:#fff"
			>
				<Icon name="save" size={14} />
				{saving ? 'Enregistrement…' : 'Enregistrer les réglages IA'}
			</button>
		</div>
	</form>

	<aside class="grid content-start gap-4">
		<div class="rounded-2xl border border-black/10 bg-white p-5">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
				Fonctionnement
			</p>
			<ol class="mt-3 grid gap-2 text-xs leading-5 text-black-600">
				<li>1. Une nouvelle demande de réservation arrive avec le statut « En attente ».</li>
				<li>
					2. L’IA vérifie les règles (jours ouvrés, dates de fermeture, délais, capacité restante du
					créneau) et les consignes.
				</li>
				<li>
					3. <strong>Confirmer</strong> : la demande passe en « En attente de paiement » et le lien de
					paiement est envoyé automatiquement.
				</li>
				<li>
					4. <strong>Autre date</strong> : la demande passe en « Autre date à choisir » et la personne
					reçoit un e-mail l’invitant à réserver une autre date.
				</li>
				<li>
					5. <strong>Refuser</strong> : le refus reste « à valider » dans l’onglet Rendez-vous. Vous
					pouvez valider le refus (l’e-mail est alors envoyé) ou confirmer la demande.
				</li>
			</ol>
		</div>
		{#if !configured}
			<div class="rounded-2xl border border-black/10 bg-white p-5 text-xs leading-5 text-black-600">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
					Activer l’IA plus tard
				</p>
				<p class="mt-2">
					Ajoutez dans le fichier <code>.env</code> du serveur :
				</p>
				<pre class="mt-2 overflow-x-auto rounded-xl bg-black-50 p-3 text-[0.7rem] leading-5 text-black-800">OPENAI_API_KEY=sk-...</pre>
				<p class="mt-2">
					Puis redémarrez l’application (par exemple <code>touch tmp/restart.txt</code>). Aucun autre
					réglage n’est nécessaire : le modèle et l’URL ci-contre sont utilisés.
				</p>
			</div>
		{/if}
	</aside>
</div>
