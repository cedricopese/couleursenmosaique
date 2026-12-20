<script>
	import { SLOTS, COURSES } from '$lib/config.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import DatePicker from './DatePicker.svelte';

	let name = $state('');
	let firstname = $state('');
	let email = $state('');
	let phone = $state('');
	let course = $state('');
	let date = $state('');
	let slot = $state('');
	let participants = $state(1);
	let message = $state('');
	let website = $state('');
	let sending = $state(false);
	let feedback = $state('');
	let feedbackType = $state('');
	let reference = $state('');
	let errors = $state({});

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
		if (!date) next.date = true;
		if (!slot) next.slot = true;
		const p = Number(participants);
		if (!Number.isFinite(p) || p < 1 || p > 5) next.participants = true;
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
					date,
					slot,
					course,
					participants: Number(participants),
					source: 'reservation',
					website
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || "La réservation n'a pas pu être enregistrée.");
			reference = data?.reference || '';
			feedbackType = 'sent';
			feedback = `Votre demande de rendez-vous est enregistrée sous la référence ${reference}. Nous vous confirmerons le créneau par e-mail ou par téléphone.`;
			name = '';
			firstname = '';
			email = '';
			phone = '';
			date = '';
			slot = '';
			course = '';
			participants = 1;
			message = '';
			errors = {};
		} catch (error) {
			feedbackType = 'error';
			feedback = error.message || "La réservation n'a pas pu être enregistrée.";
		} finally {
			sending = false;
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
			<select
				id="reservation-course"
				class:wpcf7-not-valid={errors.course}
				class:cem-field-empty={!course}
				bind:value={course}
			>
				<option value="" disabled>Choisir un cours</option>
				{#each COURSES as item}
					<option value={item}>{item}</option>
				{/each}
			</select>
		</div>
		<div class="cem-people-field cem-booking-cell">
			<label class="form-label" for="reservation-participants">Nombre de personnes *</label>
			<div class="cem-people-slider">
				<input
					id="reservation-participants"
					type="range"
					min="1"
					max="5"
					step="1"
					aria-label="Nombre de personnes (max 5)"
					class:wpcf7-not-valid={errors.participants}
					style={`--cem-range-fill:${((Number(participants) || 1) - 1) * 25}%`}
					bind:value={participants}
				/>
				<span class="cem-people-value" aria-live="polite">{participants}</span>
			</div>
		</div>
	</div>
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
		<p>
			<label>
				<span class="form-label">Créneau *</span>
				<select
					class:wpcf7-not-valid={errors.slot}
					class:cem-field-empty={!slot}
					bind:value={slot}
				>
					<option value="" disabled>Choisir un créneau</option>
					{#each SLOTS as item}
						<option value={item.value}>{item.label}</option>
					{/each}
				</select>
			</label>
		</p>
	</div>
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
	<div class="wp-block-buttons" style="margin-top:16px">
		<div class="wp-block-button">
			<button type="submit" class="wpcf7-submit cem-btn-with-icon" disabled={sending}>
				<Icon name="calendar-check" size={18} stroke={1.7} />
				<span>{sending ? 'Envoi…' : 'Réserver mon cours'}</span>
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
