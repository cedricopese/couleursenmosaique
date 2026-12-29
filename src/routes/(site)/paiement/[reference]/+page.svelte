<script>
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { page as pageState } from '$app/state';
	import gsap from 'gsap';
	import { computePageEntrySchedule } from '$lib/edit/editor.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import { collectContentItems } from '$lib/navigation/content-items.js';
	import { formatDate, formatDateShort, formatPrice, isoDate } from '$lib/utils.js';
	import { STATUS_LABELS } from '$lib/config.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import AnimatedH1 from '$lib/components/site/AnimatedH1.svelte';
	import CartLine from '$lib/components/site/CartLine.svelte';
	import { clearCartForOrder } from '$lib/shop/cart.svelte.js';

	let { data } = $props();

	const order = $derived(data.order || null);
	const isOrder = $derived(Boolean(order));
	const appointment = $derived(data.appointment || {});
	const orderItems = $derived(Array.isArray(order?.items) ? order.items : []);
	const orderQuantity = $derived(
		orderItems.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0)
	);
	const isGift = $derived(!isOrder && Boolean(appointment.gift));
	const titleTheme = $derived(live.site?.theme || pageState.data?.site?.theme || {});
	const amountLabel = $derived(
		formatPrice(
			isOrder ? order.amount_cents : appointment.amount_cents,
			isOrder ? order.currency : appointment.currency
		)
	);
	const unitPriceLabel = $derived(
		isOrder ? '' : formatPrice(appointment.unit_price_cents, appointment.currency)
	);
	const basePriceLabel = $derived(
		isOrder ? '' : formatPrice(appointment.base_price_cents, appointment.currency)
	);
	const slotSurchargeLabel = $derived(
		isOrder ? '' : formatPrice(appointment.slot_surcharge_cents, appointment.currency)
	);
	const hasPriceBreakdown = $derived(
		!isOrder && Number(appointment.slot_surcharge_cents) > 0 && Number(appointment.base_price_cents) > 0
	);
	const recipientName = $derived(
		`${appointment.recipient_firstname || ''} ${appointment.recipient_name || ''}`.trim()
	);
	const deadlineLabel = $derived(
		/^\d{4}-\d{2}-\d{2}$/.test(String(appointment.refund_deadline || '').slice(0, 10))
			? formatDate(appointment.refund_deadline)
			: ''
	);
	const refundText = $derived.by(() => {
		if (deadlineLabel) {
			return `Remboursement jusqu’au ${deadlineLabel} inclus. Passé cette date, aucun remboursement ne sera possible.`;
		}
		if (isGift) {
			return `Remboursement jusqu’à ${data.payment.gift_refund_days} jours après le paiement. Passé ce délai, aucun remboursement ne sera possible.`;
		}
		return `Remboursement jusqu’à ${data.payment.refund_days} jours avant le cours. Passé ce délai, aucun remboursement ne sera possible.`;
	});

	let paying = $state(false);
	let payError = $state('');
	let enterTween = null;

	onMount(() => {
		if (!browser) return;
		if (isOrder && (data.justPaid || order?.status === 'paid')) {
			clearCartForOrder(order?.reference || '');
		}
		const html = document.documentElement;
		html.dataset.cemBooted = '1';
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce) {
			html.classList.remove('cem-intro-pending', 'cem-intro-running');
			return;
		}
		const theme = live.site?.theme || pageState.data?.site?.theme || {};
		const schedule = computePageEntrySchedule(theme, { navigation: true });
		const main = document.querySelector('.cem-site main');
		const items = main ? collectContentItems(main) : [];
		if (!schedule || !items.length) {
			html.classList.remove('cem-intro-pending', 'cem-intro-running');
			return;
		}
		html.classList.add('cem-intro-running');
		gsap.killTweensOf(items);
		gsap.set(items, { y: 26, opacity: 0 });
		const baseDuration = Math.max(
			0.05,
			schedule.contentDuration ?? schedule.dynamic.duration / 1000
		);
		const baseStagger = Math.max(0, schedule.contentStagger ?? schedule.dynamic.stagger / 1000);
		const timeline = gsap.timeline({
			delay: schedule.contentDelay,
			onStart: () => {
				window.dispatchEvent(new CustomEvent('cem:page-h1-animate'));
			},
			onComplete: () => {
				html.classList.remove('cem-intro-pending', 'cem-intro-running');
			}
		});
		let position = 0;
		for (const el of items) {
			timeline.to(
				el,
				{
					y: 0,
					opacity: 1,
					duration: baseDuration,
					ease: schedule.dynamic.gsapEase,
					clearProps: 'transform,opacity'
				},
				position
			);
			position += baseStagger;
		}
		enterTween = timeline;
		requestAnimationFrame(() => {
			window.dispatchEvent(new CustomEvent('cem:page-enter', { detail: { schedule } }));
			html.classList.remove('cem-intro-pending');
		});
	});

	onDestroy(() => {
		enterTween?.kill();
		enterTween = null;
		if (browser) {
			document.documentElement.classList.remove('cem-intro-pending', 'cem-intro-running');
		}
	});

	async function pay() {
		if (paying) return;
		payError = '';
		paying = true;
		try {
			const endpoint = isOrder ? '/api/shop/pay' : '/api/payment/checkout';
			const res = await fetch(endpoint, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					reference: isOrder ? order.reference : appointment.reference,
					token: data.token
				})
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Impossible de démarrer le paiement.');
			if (payload?.alreadyPaid) {
				window.location.reload();
				return;
			}
			if (!payload?.url) throw new Error('Lien de paiement indisponible.');
			window.location.assign(payload.url);
		} catch (error) {
			payError = error.message || 'Impossible de démarrer le paiement.';
			paying = false;
		}
	}

	const badgeClass = $derived.by(() => {
		if (isOrder) {
			if (order.status === 'paid') return 'is-paid';
			if (order.status === 'cancelled') return 'is-cancelled';
			if (order.status === 'refunded') return 'is-neutral';
			return 'is-waiting';
		}
		if (appointment.payment_status === 'paid' && appointment.status === 'confirmed') return 'is-paid';
		if (appointment.status === 'cancelled') return 'is-cancelled';
		if (appointment.status === 'reschedule') return 'is-neutral';
		if (appointment.status === 'awaiting_payment') return 'is-waiting';
		return 'is-neutral';
	});
	const badgeLabel = $derived.by(() => {
		if (isOrder) {
			if (order.status === 'paid') return 'Paiement reçu — commande confirmée';
			if (order.status === 'cancelled') return 'Commande annulée';
			if (order.status === 'refunded') return 'Commande remboursée';
			return 'Paiement en attente';
		}
		if (appointment.payment_status === 'paid' && appointment.status === 'confirmed') {
			return 'Paiement reçu — réservation confirmée';
		}
		if (appointment.status === 'awaiting_payment') return 'Paiement en attente';
		return STATUS_LABELS[appointment.status] || appointment.status || 'En attente';
	});
</script>

<svelte:head>
	<title>Paiement — Couleurs En Mosaïque</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<section class="cem-payment-page">
	<AnimatedH1
		class="cem-payment-title cem-payment-anim"
		value={isOrder ? 'Votre commande' : isGift ? 'Votre bon cadeau' : 'Votre réservation'}
		theme={titleTheme}
	/>
	<div class="cem-payment-secured cem-payment-anim">
		<Icon name="shield" size={14} /> Paiement sécurisé par Stripe
	</div>

	{#if data.canceled && (isOrder ? order.status !== 'paid' : appointment.payment_status !== 'paid')}
		<div class="cem-payment-alert is-neutral cem-payment-anim">
			Le paiement a été interrompu. Vous pouvez réessayer quand vous le souhaitez.
		</div>
	{/if}
	{#if isOrder}
		{#if data.justPaid || order.status === 'paid'}
			<div class="cem-payment-alert is-success cem-payment-anim">
				<Icon name="check-circle" size={18} />
				<span>
					Merci, votre paiement a bien été reçu. Votre commande est maintenant confirmée.
				</span>
			</div>
		{:else if order.status === 'cancelled'}
			<div class="cem-payment-alert is-danger cem-payment-anim">
				Cette commande a été annulée. Contactez l’atelier si vous pensez qu’il s’agit d’une erreur.
			</div>
		{:else if order.status === 'refunded'}
			<div class="cem-payment-alert is-neutral cem-payment-anim">
				Cette commande a été remboursée.
			</div>
		{/if}
	{:else if data.justPaid || (appointment.payment_status === 'paid' && appointment.status === 'confirmed')}
		<div class="cem-payment-alert is-success cem-payment-anim">
			<Icon name="check-circle" size={18} />
			<span>
				Merci, votre paiement a bien été reçu. Votre {isGift ? 'bon cadeau' : 'réservation'} est
				maintenant confirmé{isGift ? '' : 'e'}.
			</span>
		</div>
	{:else if appointment.status === 'pending'}
		<div class="cem-payment-alert is-neutral cem-payment-anim">
			Votre demande a bien été reçue. Elle doit d’abord être confirmée par l’atelier : après
			confirmation, vous serez contacté pour les modalités de paiement.
		</div>
	{:else if appointment.status === 'cancelled'}
		<div class="cem-payment-alert is-danger cem-payment-anim">
			Cette réservation a été annulée. Contactez l’atelier si vous pensez qu’il s’agit d’une erreur.
		</div>
	{:else if appointment.status === 'reschedule'}
		<div class="cem-payment-alert is-neutral cem-payment-anim">
			Cette demande de réservation a été annulée : merci de choisir une autre date ou un autre créneau
			depuis la page de réservation.
		</div>
	{:else if appointment.status === 'completed'}
		<div class="cem-payment-alert is-neutral cem-payment-anim">Cette réservation est terminée.</div>
	{/if}

	<div class="cem-payment-meta" class:has-order={isOrder}>
		<div class="cem-payment-status-line cem-payment-anim">
			<span class="cem-payment-badge {badgeClass}">{badgeLabel}</span>
		</div>
		<div class="cem-payment-reference cem-payment-anim">
			Référence <span>{isOrder ? order.reference : appointment.reference}</span>
		</div>
	</div>

	{#if isOrder}
		<header class="cem-payment-order-header cem-payment-anim">
			{#if order.email || order.customer_name}
				<p class="cem-payment-order-info">
					<span class="cem-payment-order-label">Client</span>
					<span class="cem-payment-order-value">
						{order.customer_name || '—'}
						{#if order.email}
							<span class="cem-payment-order-email">{order.email}</span>
						{/if}
					</span>
				</p>
			{/if}
			{#if order.created}
				<p class="cem-payment-order-info">
					<span class="cem-payment-order-label">Commande passée le</span>
					<span class="cem-payment-order-value">{formatDate(order.created)}</span>
				</p>
			{/if}
			{#if order.status === 'paid' && order.paid_at}
				<p class="cem-payment-order-info">
					<span class="cem-payment-order-label">Payé le</span>
					<span class="cem-payment-order-value">{formatDate(order.paid_at)}</span>
				</p>
			{/if}
		</header>

		<div class="cem-cart-lines cem-payment-order-lines">
			{#each orderItems as item (item.product_id || item.title)}
				<CartLine {item} readonly />
			{/each}
		</div>
	{:else}
		<dl class="cem-payment-details">
		<div class="cem-payment-detail cem-payment-anim">
			<dt>Prestation</dt>
			<dd>{isGift ? 'Bon cadeau — cours de mosaïque' : 'Cours de mosaïque'}</dd>
		</div>
		<div class="cem-payment-detail cem-payment-anim">
			<dt>Cours choisi</dt>
			<dd>{appointment.course || '—'}</dd>
		</div>
		<div class="cem-payment-detail cem-payment-anim">
			<dt>Participants</dt>
			<dd>
				{appointment.participants}
				{appointment.participants > 1 ? 'personnes' : 'personne'}
			</dd>
		</div>
		{#if isGift}
			<div class="cem-payment-detail cem-payment-anim">
				<dt>Destinataire</dt>
				<dd>
					{recipientName || '—'}
					{#if appointment.recipient_email}
						<span class="cem-payment-sub">{appointment.recipient_email}</span>
					{/if}
					{#if appointment.recipient_phone}
						<span class="cem-payment-sub">{appointment.recipient_phone}</span>
					{/if}
				</dd>
			</div>
			<div class="cem-payment-detail cem-payment-anim">
				<dt>Information du destinataire</dt>
				<dd>
					{#if appointment.notify_recipient}
						Oui — {appointment.recipient_notify_date
							? `envoi prévu le ${formatDate(appointment.recipient_notify_date)}`
							: 'dès confirmation du paiement'}
					{:else}
						Non
					{/if}
				</dd>
			</div>
		{:else}
			<div class="cem-payment-detail cem-payment-anim">
				<dt>Date</dt>
				<dd>{formatDateShort(appointment.date) || 'À convenir'}</dd>
			</div>
			<div class="cem-payment-detail cem-payment-anim">
				<dt>Créneau</dt>
				<dd>{appointment.slot_label || appointment.slot || '—'}</dd>
			</div>
		{/if}
		<div class="cem-payment-detail cem-payment-anim">
			<dt>Participant</dt>
			<dd>{appointment.firstname} {appointment.name}</dd>
		</div>
		{#if appointment.payment_status === 'paid' && appointment.paid_at}
			<div class="cem-payment-detail cem-payment-anim">
				<dt>Payé le</dt>
				<dd>{formatDate(appointment.paid_at)}</dd>
			</div>
		{/if}
		</dl>
	{/if}

	<div class="cem-payment-total-card cem-payment-anim">
		<div class="cem-payment-total-row">
			<span class="cem-payment-total-label">Total</span>
			<div class="cem-payment-total-price">
				<strong>{amountLabel}</strong>
				<div class="cem-payment-total-detail">
					{#if isOrder}
						{orderQuantity} article{orderQuantity > 1 ? 's' : ''}
					{:else if hasPriceBreakdown}
						{basePriceLabel} + supplément créneau {slotSurchargeLabel} = {unitPriceLabel} × {appointment.participants}
					{:else}
						{unitPriceLabel} × {appointment.participants}
					{/if}
				</div>
			</div>
		</div>
	</div>

	{#if isOrder}
		<div class="cem-payment-info cem-payment-refund cem-payment-anim">
			Pour toute question concernant votre commande, contactez l’atelier au
			<span class="cem-nowrap">06 52 24 15 73</span>.
		</div>
	{:else}
		<div class="cem-payment-info cem-payment-refund cem-payment-anim">
			{refundText}
		</div>
	{/if}

	{#if data.canPay}
		<div class="cem-payment-info cem-payment-note cem-payment-anim">
			Vous serez redirigé vers la page de paiement sécurisée Stripe.
			{#if isOrder}
				Votre commande sera définitivement confirmée dès réception du paiement.
			{:else}
				Votre réservation sera définitivement confirmée dès réception du paiement.
			{/if}
		</div>
		{#if payError}
			<div class="cem-payment-alert is-danger cem-payment-anim">{payError}</div>
		{/if}
		<div class="cem-payment-actions">
			<button
				type="button"
				class="wpcf7-submit cem-btn-with-icon cem-payment-pay cem-payment-anim"
				onclick={pay}
				disabled={paying}
			>
				<Icon name="wallet" size={18} stroke={1.7} />
				<span>{paying ? 'Redirection vers Stripe…' : `Payer ${amountLabel}`}</span>
			</button>
		</div>
	{:else if (isOrder ? order.status === 'pending' : appointment.status === 'awaiting_payment') && !data.stripeReady}
		<div class="cem-payment-info cem-payment-note cem-payment-anim">
			Le paiement en ligne n’est pas disponible pour le moment. Contactez l’atelier au
			<span class="cem-nowrap">06 52 24 15 73</span>.
		</div>
	{/if}
</section>
