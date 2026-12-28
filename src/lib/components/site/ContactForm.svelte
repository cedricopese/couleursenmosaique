<script>
	import { onMount } from 'svelte';
	import { page as pageState } from '$app/state';
	import { env } from '$env/dynamic/public';
	import { live } from '$lib/live/live.svelte.js';
	import { formatPrice, isoDate } from '$lib/utils.js';
	import {
		DEFAULT_CATALOG,
		getActiveCourses,
		getActiveCoursePriceRange,
		getCourse,
		getSlotById,
		getSlotsForCourse,
		getStartingCoursePriceCents,
		normalizeCatalog
	} from '$lib/catalog.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import DatePicker from './DatePicker.svelte';
	import SelectDropdown from './SelectDropdown.svelte';
	import TurnstileWidget from './TurnstileWidget.svelte';
	import Checkbox from './Checkbox.svelte';

	let { showBooking = true } = $props();

	const turnstileSiteKey = String(env.PUBLIC_TURNSTILE_SITE_KEY || '').trim();

	let formToken = $state('');
	let turnstileToken = $state('');
	let turnstileReset = $state(0);

	async function loadFormToken() {
		try {
			const res = await fetch('/api/public/contact-token', { cache: 'no-store' });
			const data = await res.json().catch(() => null);
			if (res.ok && data?.token) formToken = data.token;
		} catch {
			// le serveur refusera l'envoi sans jeton valide
		}
	}

	onMount(() => {
		void loadFormToken();
	});

	function subjectFromUrl() {
		const motif = String(pageState.url?.searchParams?.get('motif') || '').trim().toLowerCase();
		if (motif === 'reservation' || motif === 'reserver' || motif === 'cours') {
			return 'Réserver un cours';
		}
		if (motif === 'autre') return 'Autre';
		return "Demande d'informations";
	}

	let name = $state('');
	let firstname = $state('');
	let email = $state('');
	let phone = $state('');
	let subject = $state(subjectFromUrl());
	let message = $state('');
	let date = $state('');
	let slot = $state('');
	let course = $state('');
	let participants = $state(1);
	let gift = $state(false);
	let recipientName = $state('');
	let recipientFirstname = $state('');
	let recipientEmail = $state('');
	let recipientPhone = $state('');
	let notifyRecipient = $state(false);
	let recipientNotifyDate = $state(isoDate(new Date()));
	let website = $state('');
	let sending = $state(false);
	let feedback = $state('');
	let feedbackType = $state('');
	let errors = $state({});

	const today = isoDate(new Date());
	const paymentConfig = $derived(live.site?.payment || pageState.data?.site?.payment || {});
	const maxParticipants = $derived(
		Math.max(
			1,
			Number(
				live.site?.reservation?.max_participants ??
					pageState.data?.site?.reservation?.max_participants ??
					5
			) || 5
		)
	);
	const catalog = $derived(
		normalizeCatalog(live.site?.catalog || pageState.data?.site?.catalog || DEFAULT_CATALOG)
	);
	const activeCourses = $derived(getActiveCourses(catalog));
	const availableSlots = $derived(getSlotsForCourse(catalog, course));
	const currency = $derived(paymentConfig.currency || 'eur');
	const selectedCourse = $derived(course ? getCourse(catalog, course) : null);
	const coursePriceRange = $derived(getActiveCoursePriceRange(catalog));
	const basePriceCents = $derived.by(() => {
		const price = Math.round(Number(selectedCourse?.price_cents));
		if (selectedCourse && Number.isFinite(price) && price > 0) return price;
		return getStartingCoursePriceCents(catalog, paymentConfig.price_cents);
	});
	const priceIsStarting = $derived(!selectedCourse && coursePriceRange.varies);
	const slotSurchargeCents = $derived.by(() => {
		if (gift || !slot) return 0;
		const selectedSlot = getSlotById(catalog, slot);
		const price = Math.round(Number(selectedSlot?.price_cents));
		return selectedSlot && Number.isFinite(price) && price >= 0 ? price : 0;
	});
	const unitPriceCents = $derived(basePriceCents + slotSurchargeCents);
	const totalPriceCents = $derived(unitPriceCents * Math.max(1, Number(participants) || 1));
	const slotOptions = $derived(
		availableSlots.map((item) => ({
			value: item.id,
			label:
				Number(item.price_cents) > 0
					? `${item.label} (+${formatPrice(item.price_cents, currency)})`
					: item.label
		}))
	);
	const submitLabel = $derived.by(() => {
		if (sending) return 'Envoi…';
		if (subject === 'Réserver un cours') return 'Réserver mon cours';
		if (subject === "Demande d'informations") return 'Demander des informations';
		return 'Envoyer mon message';
	});

	const isBooking = $derived(showBooking && subject === 'Réserver un cours');

	$effect(() => {
		if (!isBooking) return;
		if (course && !activeCourses.some((item) => item.label === course)) course = '';
		if (slot && !availableSlots.some((item) => item.id === slot)) slot = '';
	});

	const minDate = (() => {
		const d = new Date();
		d.setDate(d.getDate() + 1);
		return d.toISOString().slice(0, 10);
	})();

	function validate() {
		const next = {};
		if (!name.trim()) next.name = true;
		if (!firstname.trim()) next.firstname = true;
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) next.email = true;
		if (!phone.trim()) next.phone = true;
		if (!message.trim()) next.message = true;
		if (isBooking) {
			if (!course) next.course = true;
			const p = Number(participants);
			if (!Number.isFinite(p) || p < 1 || p > maxParticipants) next.participants = true;
			if (gift) {
				if (!recipientName.trim()) next.recipientName = true;
				if (!recipientFirstname.trim()) next.recipientFirstname = true;
				if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipientEmail.trim())) {
					next.recipientEmail = true;
				}
				if (!recipientPhone.trim()) next.recipientPhone = true;
				if (notifyRecipient && (!recipientNotifyDate || recipientNotifyDate < today)) {
					next.recipientNotifyDate = true;
				}
			} else {
				if (!date) next.date = true;
				if (!slot) next.slot = true;
			}
		}
		errors = next;
		return Object.keys(next).length === 0;
	}

	async function submit(event) {
		event.preventDefault();
		feedback = '';
		feedbackType = '';
		if (!validate()) {
			feedback = 'Merci de remplir correctement tous les champs obligatoires.';
			feedbackType = 'error';
			return;
		}
		if (website) return;
		if (turnstileSiteKey && !turnstileToken) {
			feedbackType = 'error';
			feedback = 'Merci de valider la vérification anti-spam.';
			return;
		}

		sending = true;
		try {
			const res = await fetch('/api/public/contact', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					name: name.trim(),
					firstname: firstname.trim(),
					email: email.trim(),
					phone: phone.trim(),
					subject,
					message: message.trim(),
					date: isBooking && !gift ? date : '',
					slot: isBooking && !gift ? slot : '',
					course: isBooking ? course : '',
					participants: isBooking ? Number(participants) : 1,
					gift: isBooking ? gift : false,
					recipient_name: isBooking && gift ? recipientName.trim() : '',
					recipient_firstname: isBooking && gift ? recipientFirstname.trim() : '',
					recipient_email: isBooking && gift ? recipientEmail.trim() : '',
					recipient_phone: isBooking && gift ? recipientPhone.trim() : '',
					notify_recipient: isBooking && gift ? notifyRecipient : false,
					recipient_notify_date:
						isBooking && gift && notifyRecipient ? recipientNotifyDate : '',
					source: isBooking ? 'contact_booking' : 'contact',
					formToken,
					turnstileToken,
					website
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) {
				throw new Error(data?.message || "Une erreur est survenue lors de l'envoi du message.");
			}
			feedbackType = 'sent';
			if (data?.reference) {
				feedback = gift
					? `Votre demande de bon cadeau est enregistrée sous la référence ${data.reference}. Nous vous confirmerons la demande par e-mail ; vous recevrez alors le lien de paiement pour valider le cadeau.`
					: `Votre demande de rendez-vous est enregistrée sous la référence ${data.reference}. Nous vous confirmerons le créneau rapidement. Si elle est confirmée, vous recevrez un lien de paiement pour valider votre réservation.`;
			} else {
				feedback = 'Votre message a bien été envoyé. Nous vous répondrons dans les plus brefs délais.';
			}
			name = '';
			firstname = '';
			email = '';
			phone = '';
			subject = "Demande d'informations";
			message = '';
			date = '';
			slot = '';
			course = '';
			participants = 1;
			gift = false;
			recipientName = '';
			recipientFirstname = '';
			recipientEmail = '';
			recipientPhone = '';
			notifyRecipient = false;
			recipientNotifyDate = today;
			errors = {};
		} catch (error) {
			feedbackType = 'error';
			feedback = error.message || "Une erreur est survenue lors de l'envoi du message.";
		} finally {
			sending = false;
			if (turnstileSiteKey) {
				turnstileToken = '';
				turnstileReset += 1;
			}
		}
	}
</script>

<form class="wpcf7-form init" class:is-booking={isBooking} method="post" novalidate onsubmit={submit}>
	<div class="contact-form-group" class:has-booking={isBooking}>
		<p class="cem-field-nom">
			<label>
				<span class="wpcf7-form-control-wrap" data-name="your-name">
					<input
						type="text"
						name="your-name"
						placeholder="Nom"
						autocomplete="name"
						class:wpcf7-not-valid={errors.name}
						bind:value={name}
					/>
				</span>
			</label>
		</p>
		<p class="cem-field-prenom">
			<label>
				<span class="wpcf7-form-control-wrap" data-name="your-firstname">
					<input
						type="text"
						name="your-firstname"
						placeholder="Prénom"
						autocomplete="given-name"
						class:wpcf7-not-valid={errors.firstname}
						bind:value={firstname}
					/>
				</span>
			</label>
		</p>
		<p class="cem-field-email">
			<label>
				<span class="wpcf7-form-control-wrap" data-name="your-email">
					<input
						type="email"
						name="your-email"
						placeholder="Adresse e-mail"
						autocomplete="email"
						class:wpcf7-not-valid={errors.email}
						bind:value={email}
					/>
				</span>
			</label>
		</p>
		<p class="cem-field-telephone">
			<label>
				<span class="wpcf7-form-control-wrap" data-name="your-phone">
					<input
						type="tel"
						name="your-phone"
						placeholder="Téléphone"
						autocomplete="tel"
						class:wpcf7-not-valid={errors.phone}
						bind:value={phone}
					/>
				</span>
			</label>
		</p>
		{#snippet subjectField(fieldId = 'contact-subject')}
			<label class="form-label" for={fieldId}>Objet</label>
			<SelectDropdown
				id={fieldId}
				name="your-subject"
				bind:value={subject}
				options={[
					{ value: "Demande d'informations", label: "Demande d'informations" },
					{ value: 'Réserver un cours', label: 'Réserver un cours' },
					{ value: 'Autre', label: 'Autre' }
				]}
				ariaLabel="Objet"
			/>
		{/snippet}

		{#if isBooking}
			<div class="contact-booking-fields" class:is-gift={gift}>
				<div class="cem-booking-cell cem-booking-subject">{@render subjectField()}</div>
				<div class="cem-booking-cell cem-booking-course">
					<label class="form-label" for="contact-course">Type de cours</label>
					<SelectDropdown
						id="contact-course"
						name="course"
						bind:value={course}
						options={activeCourses.map((item) => ({ value: item.label, label: item.label }))}
						placeholder="Choisir un cours"
						invalid={errors.course}
						ariaLabel="Type de cours"
					/>
				</div>
				<div class="cem-booking-cell cem-booking-people">
					<label class="form-label" for="contact-participants">Nombre de personnes</label>
					<SelectDropdown
						id="contact-participants"
						name="participants"
						bind:value={participants}
						options={Array.from({ length: maxParticipants }, (_, index) => index + 1).map(
							(count) => ({
								value: count,
								label: `${count} ${count > 1 ? 'personnes' : 'personne'}`
							})
						)}
						invalid={errors.participants}
						ariaLabel="Nombre de personnes"
					/>
				</div>
				{#if !gift}
					<div class="cem-booking-cell cem-booking-date">
						<label class="form-label" for="contact-date">Date souhaitée</label>
						<DatePicker
							id="contact-date"
							bind:value={date}
							min={minDate}
							invalid={errors.date}
							ariaLabel="Date souhaitée"
						/>
					</div>
					<div class="cem-booking-cell cem-booking-slot">
						<label class="form-label" for="contact-slot">Créneau</label>
						<SelectDropdown
							id="contact-slot"
							name="slot"
							bind:value={slot}
							options={slotOptions}
							placeholder="Choisir un créneau"
							invalid={errors.slot}
							ariaLabel="Créneau"
						/>
					</div>
				{/if}
			</div>
			<div class="cem-gift-section">
				<div class="cem-gift-toggle">
					<Checkbox id="contact-gift" bind:checked={gift} label="C’est un cadeau" />
				</div>
				{#if gift}
					<div class="cem-gift-fields">
						<div>
							<label class="form-label" for="contact-recipient-name">Nom du destinataire *</label>
							<input
								id="contact-recipient-name"
								type="text"
								placeholder="Nom"
								autocomplete="off"
								class:wpcf7-not-valid={errors.recipientName}
								bind:value={recipientName}
							/>
						</div>
						<div>
							<label class="form-label" for="contact-recipient-firstname">Prénom du destinataire *</label>
							<input
								id="contact-recipient-firstname"
								type="text"
								placeholder="Prénom"
								autocomplete="off"
								class:wpcf7-not-valid={errors.recipientFirstname}
								bind:value={recipientFirstname}
							/>
						</div>
						<div>
							<label class="form-label" for="contact-recipient-email">E-mail du destinataire *</label>
							<input
								id="contact-recipient-email"
								type="email"
								placeholder="Adresse e-mail"
								autocomplete="off"
								class:wpcf7-not-valid={errors.recipientEmail}
								bind:value={recipientEmail}
							/>
						</div>
						<div>
							<label class="form-label" for="contact-recipient-phone">Téléphone du destinataire *</label>
							<input
								id="contact-recipient-phone"
								type="tel"
								placeholder="Téléphone"
								autocomplete="off"
								class:wpcf7-not-valid={errors.recipientPhone}
								bind:value={recipientPhone}
							/>
						</div>
					</div>
					<div class="cem-gift-notify">
						<div class="cem-gift-notify-check">
							<Checkbox
								id="contact-notify"
								bind:checked={notifyRecipient}
								label="Informer le destinataire par e-mail"
							/>
						</div>
						<div
							class="cem-gift-notify-date"
							class:is-hidden={!notifyRecipient}
							aria-hidden={!notifyRecipient}
						>
							<label class="form-label" for="contact-notify-date">Date d’envoi de l’information</label>
							<DatePicker
								id="contact-notify-date"
								name="recipient_notify_date"
								bind:value={recipientNotifyDate}
								min={today}
								invalid={errors.recipientNotifyDate}
								ariaLabel="Date d’envoi de l’information"
							/>
						</div>
					</div>
					<p class="form-help cem-gift-info">La date et le créneau seront convenus directement avec la personne à qui vous offrez le cours. Le lien de paiement vous sera envoyé après confirmation de votre demande.</p>
				{/if}
			</div>
		{:else}
			<div id="contact-objet" class="cem-subject-row">
				<div class="cem-booking-cell">{@render subjectField()}</div>
			</div>
		{/if}

		<div id="contact-message">
			<p>
				<label>
					<span class="wpcf7-form-control-wrap" data-name="your-message">
						<textarea
							name="your-message"
							rows="10"
							placeholder="Rédigez votre message"
							class:wpcf7-not-valid={errors.message}
							bind:value={message}
						></textarea>
					</span>
				</label>
			</p>
		</div>
		<div id="contact-envoyer">
			{#if isBooking}
				<p class="cem-price-summary">
					Prix : {priceIsStarting ? 'à partir de ' : ''}{formatPrice(basePriceCents, currency)}
					par personne
					{#if slotSurchargeCents > 0}
						+ supplément créneau {formatPrice(slotSurchargeCents, currency)}
					{/if}
					— Total à régler après confirmation :
					<strong>{priceIsStarting ? 'à partir de ' : ''}{formatPrice(totalPriceCents, currency)}</strong>
				</p>
			{/if}
			{#if turnstileSiteKey}
				<div class="cem-turnstile-row">
					{#key turnstileReset}
						<TurnstileWidget
							siteKey={turnstileSiteKey}
							onToken={(token) => (turnstileToken = token)}
						/>
					{/key}
				</div>
			{/if}
			<p class="cem-form-submit-row">
				<button
					class="wpcf7-form-control wpcf7-submit has-spinner cem-btn-with-icon"
					type="submit"
					disabled={sending}
				>
					<Icon
						name={isBooking ? (gift ? 'heart' : 'calendar-check') : 'send-arrow'}
						size={18}
						stroke={1.7}
					/>
					<span>{isBooking && gift && !sending ? 'Offrir ce cours' : submitLabel}</span>
				</button>
			</p>
		</div>
	</div>
	<input
		type="text"
		name="website"
		tabindex="-1"
		autocomplete="off"
		aria-hidden="true"
		style="position:absolute;left:-9999px;opacity:0;height:0;width:0"
		bind:value={website}
	/>
	<div
		class="wpcf7-response-output {feedbackType === 'sent'
			? 'wpcf7-display-sent'
			: feedbackType === 'error'
				? 'wpcf7-display-error'
				: ''}"
		aria-live="polite"
		aria-hidden={feedback ? 'false' : 'true'}
	>
		{feedback}
	</div>
</form>
