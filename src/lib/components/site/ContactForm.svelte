<script>
	import { SLOTS, COURSES } from '$lib/config.js';
	import Icon from '$lib/components/ui/Icon.svelte';

	let { showBooking = true } = $props();

	let name = $state('');
	let firstname = $state('');
	let email = $state('');
	let phone = $state('');
	let subject = $state('Réserver un cours');
	let message = $state('');
	let date = $state('');
	let slot = $state('matin');
	let course = $state('Cours adulte');
	let participants = $state(1);
	let website = $state('');
	let sending = $state(false);
	let feedback = $state('');
	let feedbackType = $state('');
	let errors = $state({});

	const isBooking = $derived(showBooking && subject === 'Réserver un cours');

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
			if (!date) next.date = true;
			if (!slot) next.slot = true;
			if (!course) next.course = true;
			const p = Number(participants);
			if (!Number.isFinite(p) || p < 1 || p > 5) next.participants = true;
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
					date: isBooking ? date : '',
					slot: isBooking ? slot : '',
					course: isBooking ? course : '',
					participants: isBooking ? Number(participants) : 1,
					source: isBooking ? 'contact_booking' : 'contact',
					website
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) {
				throw new Error(data?.message || "Une erreur est survenue lors de l'envoi du message.");
			}
			feedbackType = 'sent';
			if (data?.reference) {
				feedback = `Votre demande de rendez-vous est enregistrée sous la référence ${data.reference}. Nous vous confirmerons le créneau rapidement.`;
			} else {
				feedback = 'Votre message a bien été envoyé. Nous vous répondrons dans les plus brefs délais.';
			}
			name = '';
			firstname = '';
			email = '';
			phone = '';
			subject = 'Réserver un cours';
			message = '';
			date = '';
			slot = 'matin';
			course = 'Cours adulte';
			participants = 1;
			errors = {};
		} catch (error) {
			feedbackType = 'error';
			feedback = error.message || "Une erreur est survenue lors de l'envoi du message.";
		} finally {
			sending = false;
		}
	}
</script>

<form class="wpcf7-form init" method="post" novalidate onsubmit={submit}>
	<div class="contact-form-group" class:has-booking={isBooking}>
		<p>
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
		<p>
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
		<p>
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
		<p>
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
		<div id="contact-objet">
			<p>
				<span class="wpcf7-form-control-wrap" data-name="your-subject">
					<select name="your-subject" bind:value={subject}>
						<option value="Réserver un cours">Réserver un cours</option>
						<option value="Demande d'informations">Demande d'informations</option>
						<option value="Autre">Autre</option>
					</select>
				</span>
			</p>
		</div>

		{#if isBooking}
			<div class="contact-booking-fields">
				<p>
					<label>
						<span class="form-label">Date souhaitée</span>
						<input
							type="date"
							name="date"
							min={minDate}
							class:wpcf7-not-valid={errors.date}
							bind:value={date}
						/>
					</label>
				</p>
				<p>
					<label>
						<span class="form-label">Créneau</span>
						<select name="slot" class:wpcf7-not-valid={errors.slot} bind:value={slot}>
							{#each SLOTS as item}
								<option value={item.value}>{item.label}</option>
							{/each}
						</select>
					</label>
				</p>
				<p>
					<label>
						<span class="form-label">Cours</span>
						<select name="course" class:wpcf7-not-valid={errors.course} bind:value={course}>
							{#each COURSES as item}
								<option value={item}>{item}</option>
							{/each}
						</select>
					</label>
				</p>
				<div class="cem-people-field">
					<label class="form-label" for="contact-participants">Nombre de personnes (max 5)</label>
					<div class="cem-people-slider">
						<input
							id="contact-participants"
							type="range"
							name="participants"
							min="1"
							max="5"
							step="1"
							class:wpcf7-not-valid={errors.participants}
							style={`--cem-range-fill:${((Number(participants) || 1) - 1) * 25}%`}
							bind:value={participants}
						/>
						<span class="cem-people-value" aria-live="polite">{participants}</span>
					</div>
				</div>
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
			<p>
				<button
					class="wpcf7-form-control wpcf7-submit has-spinner cem-btn-with-icon"
					type="submit"
					disabled={sending}
				>
					<Icon name={isBooking ? 'calendar-check' : 'send-arrow'} size={18} stroke={1.7} />
					<span>{sending ? 'Envoi…' : 'Envoyer'}</span>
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
