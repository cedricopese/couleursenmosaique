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

	let name = $state('');
	let firstname = $state('');
	let email = $state('');
	let phone = $state('');
	let course = $state('');
	let date = $state('');
	let slot = $state('');
	let participants = $state(1);
	let gift = $state(false);
	let recipientName = $state('');
	let recipientFirstname = $state('');
	let recipientEmail = $state('');
	let recipientPhone = $state('');
	let notifyRecipient = $state(false);
	let recipientNotifyDate = $state(isoDate(new Date()));
	let message = $state('');
	let website = $state('');
	let sending = $state(false);
	let feedback = $state('');
	let feedbackType = $state('');
	let reference = $state('');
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
	const totalPriceCents = $derived(
		unitPriceCents * Math.max(1, Number(participants) || 1)
	);
	const slotOptions = $derived(
		availableSlots.map((item) => ({
			value: item.id,
			label:
				Number(item.price_cents) > 0
					? `${item.label} (+${formatPrice(item.price_cents, currency)})`
					: item.label
		}))
	);

	$effect(() => {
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
		if (!course) next.course = true;
		if (gift) {
			if (!recipientName.trim()) next.recipientName = true;
			if (!recipientFirstname.trim()) next.recipientFirstname = true;
			if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipientEmail.trim())) next.recipientEmail = true;
			if (!recipientPhone.trim()) next.recipientPhone = true;
			if (notifyRecipient && (!recipientNotifyDate || recipientNotifyDate < today)) {
				next.recipientNotifyDate = true;
			}
		} else {
			if (!date) next.date = true;
			if (!slot) next.slot = true;
		}
		const p = Number(participants);
		if (!Number.isFinite(p) || p < 1 || p > maxParticipants) next.participants = true;
		errors = next;
		return Object.keys(next).length === 0;
	}

	async function submit(event) {
		event.preventDefault();
		feedback = '';
		feedbackType = '';
		reference = '';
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
					subject: 'Réservation de cours',
					message: message.trim(),
					date: gift ? '' : date,
					slot: gift ? '' : slot,
					course,
					participants: Number(participants),
					gift,
					recipient_name: gift ? recipientName.trim() : '',
					recipient_firstname: gift ? recipientFirstname.trim() : '',
					recipient_email: gift ? recipientEmail.trim() : '',
					recipient_phone: gift ? recipientPhone.trim() : '',
					notify_recipient: gift ? notifyRecipient : false,
					recipient_notify_date: gift && notifyRecipient ? recipientNotifyDate : '',
					source: 'reservation',
					formToken,
					turnstileToken,
					website
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || "La réservation n'a pas pu être enregistrée.");
			reference = data?.reference || '';
			feedbackType = 'sent';
			feedback = gift
				? `Votre demande de bon cadeau est enregistrée sous la référence ${reference}. Nous vous confirmerons la demande par e-mail ; vous recevrez alors le lien de paiement pour valider le cadeau.`
				: `Votre demande de rendez-vous est enregistrée sous la référence ${reference}. Nous vous confirmerons le créneau par e-mail ou par téléphone. Si elle est confirmée, vous recevrez un lien de paiement pour valider votre réservation.`;
			name = '';
			firstname = '';
			email = '';
			phone = '';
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
			message = '';
			errors = {};
		} catch (error) {
			feedbackType = 'error';
			feedback = error.message || "La réservation n'a pas pu être enregistrée.";
		} finally {
			sending = false;
			if (turnstileSiteKey) {
				turnstileToken = '';
				turnstileReset += 1;
			}
		}
	}
</script>

<form class="reservation-form wpcf7-form" method="post" novalidate onsubmit={submit}>
	<div class="form-row two">
		<p>
			<label>
				<span class="form-label">Nom *</span>
				<input
					type="text"
					placeholder="Nom"
					autocomplete="name"
					class:wpcf7-not-valid={errors.name}
					bind:value={name}
				/>
			</label>
		</p>
		<p>
			<label>
				<span class="form-label">Prénom *</span>
				<input
					type="text"
					placeholder="Prénom"
					autocomplete="given-name"
					class:wpcf7-not-valid={errors.firstname}
					bind:value={firstname}
				/>
			</label>
		</p>
	</div>
	<div class="form-row two">
		<p>
			<label>
				<span class="form-label">Adresse e-mail *</span>
				<input
					type="email"
					placeholder="Adresse e-mail"
					autocomplete="email"
					class:wpcf7-not-valid={errors.email}
					bind:value={email}
				/>
			</label>
		</p>
		<p>
			<label>
				<span class="form-label">Téléphone *</span>
				<input
					type="tel"
					placeholder="Téléphone"
					autocomplete="tel"
					class:wpcf7-not-valid={errors.phone}
					bind:value={phone}
				/>
			</label>
		</p>
	</div>
	<div class="form-row two cem-booking-row">
		<div class="cem-booking-cell cem-booking-course">
			<label class="form-label" for="reservation-course">Type de cours *</label>
			<SelectDropdown
				id="reservation-course"
				bind:value={course}
				options={activeCourses.map((item) => ({ value: item.label, label: item.label }))}
				placeholder="Choisir un cours"
				invalid={errors.course}
				ariaLabel="Type de cours"
			/>
		</div>
		<div class="cem-booking-cell">
			<label class="form-label" for="reservation-participants">Nombre de personnes *</label>
			<SelectDropdown
				id="reservation-participants"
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
	</div>
	{#if !gift}
		<div class="form-row two">
			<div class="cem-booking-date">
				<label class="form-label" for="reservation-date">Date souhaitée *</label>
				<DatePicker
					id="reservation-date"
					bind:value={date}
					min={minDate}
					invalid={errors.date}
					ariaLabel="Date souhaitée"
				/>
			</div>
			<div class="cem-booking-cell">
				<label class="form-label" for="reservation-slot">Créneau *</label>
				<SelectDropdown
					id="reservation-slot"
					bind:value={slot}
					options={slotOptions}
					placeholder="Choisir un créneau"
					invalid={errors.slot}
					ariaLabel="Créneau"
				/>
			</div>
		</div>
	{/if}
	<div class="cem-gift-section">
		<div class="cem-gift-toggle">
			<Checkbox id="reservation-gift" bind:checked={gift} label="C’est un cadeau" />
		</div>
		{#if gift}
			<div class="cem-gift-fields">
				<div>
					<label class="form-label" for="reservation-recipient-name">Nom du destinataire *</label>
					<input
						id="reservation-recipient-name"
						type="text"
						placeholder="Nom"
						autocomplete="off"
						class:wpcf7-not-valid={errors.recipientName}
						bind:value={recipientName}
					/>
				</div>
				<div>
					<label class="form-label" for="reservation-recipient-firstname">Prénom du destinataire *</label>
					<input
						id="reservation-recipient-firstname"
						type="text"
						placeholder="Prénom"
						autocomplete="off"
						class:wpcf7-not-valid={errors.recipientFirstname}
						bind:value={recipientFirstname}
					/>
				</div>
				<div>
					<label class="form-label" for="reservation-recipient-email">E-mail du destinataire *</label>
					<input
						id="reservation-recipient-email"
						type="email"
						placeholder="Adresse e-mail"
						autocomplete="off"
						class:wpcf7-not-valid={errors.recipientEmail}
						bind:value={recipientEmail}
					/>
				</div>
				<div>
					<label class="form-label" for="reservation-recipient-phone">Téléphone du destinataire *</label>
					<input
						id="reservation-recipient-phone"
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
						id="reservation-notify"
						bind:checked={notifyRecipient}
						label="Informer le destinataire par e-mail"
					/>
				</div>
				<div
					class="cem-gift-notify-date"
					class:is-hidden={!notifyRecipient}
					aria-hidden={!notifyRecipient}
				>
					<label class="form-label" for="reservation-notify-date">Date d’envoi de l’information</label>
					<DatePicker
						id="reservation-notify-date"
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
	<p class="cem-price-summary">
		Prix : {priceIsStarting ? 'à partir de ' : ''}{formatPrice(basePriceCents, currency)} par
		personne
		{#if slotSurchargeCents > 0}
			+ supplément créneau {formatPrice(slotSurchargeCents, currency)}
		{/if}
		— Total à régler après confirmation :
		<strong>{priceIsStarting ? 'à partir de ' : ''}{formatPrice(totalPriceCents, currency)}</strong>
	</p>
	<p>
		<label>
			<span class="form-label">Message (facultatif)</span>
			<textarea rows="5" placeholder="Précisions sur votre demande" bind:value={message}></textarea>
		</label>
	</p>
	<input
		type="text"
		name="website"
		tabindex="-1"
		autocomplete="off"
		aria-hidden="true"
		style="position:absolute;left:-9999px;opacity:0;height:0;width:0"
		bind:value={website}
	/>
	{#if turnstileSiteKey}
		<div class="cem-turnstile-row">
			{#key turnstileReset}
				<TurnstileWidget siteKey={turnstileSiteKey} onToken={(token) => (turnstileToken = token)} />
			{/key}
		</div>
	{/if}
	<div class="wp-block-buttons">
		<div class="wp-block-button">
			<button type="submit" class="wpcf7-submit cem-btn-with-icon" disabled={sending}>
				<Icon name={gift ? 'heart' : 'calendar-check'} size={18} stroke={1.7} />
				<span>{sending ? 'Envoi…' : gift ? 'Offrir ce cours' : 'Réserver mon cours'}</span>
			</button>
		</div>
	</div>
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
