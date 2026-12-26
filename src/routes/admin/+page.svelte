<script>
	import { invalidateAll, goto } from '$app/navigation';
	import { withBase } from '$lib/base.js';
	import { browser } from '$app/environment';
	import { page as pageState } from '$app/state';
	import { STATUS_LABELS, PAYMENT_STATUS_LABELS } from '$lib/config.js';
	import { formatDateShort, formatDateTime, formatPrice, isoDate } from '$lib/utils.js';
	import {
		DEFAULT_CATALOG,
		appointmentSlotId,
		getActiveCourses,
		getSlotById,
		getSlotLabel,
		getSlotsForCourse,
		normalizeCatalog
	} from '$lib/catalog.js';
	import Icon from '$lib/components/ui/Icon.svelte';
	import MediaManager from '$lib/components/admin/MediaManager.svelte';
	import AiSettingsPanel from '$lib/components/admin/AiSettingsPanel.svelte';
	import CatalogSettings from '$lib/components/admin/CatalogSettings.svelte';
	import GalleryManager from '$lib/components/admin/GalleryManager.svelte';
	import ShopManager from '$lib/components/admin/ShopManager.svelte';
	import StatsPanel from '$lib/components/admin/StatsPanel.svelte';
	import SecuritySettings from '$lib/components/admin/SecuritySettings.svelte';
	import MemberRoleManager from '$lib/components/admin/MemberRoleManager.svelte';
	import AppointmentAiBlock from '$lib/components/admin/AppointmentAiBlock.svelte';
	import AdminMailbox from '$lib/components/admin/AdminMailbox.svelte';
	import AdminTabulator from '$lib/components/admin/AdminTabulator.svelte';
	import { stripQuotedReply } from '$lib/email-quote.js';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { live } from '$lib/live/live.svelte.js';

	let { data } = $props();
	let catalogOverride = $state(null);
	const catalog = $derived(
		normalizeCatalog(catalogOverride || live.site?.catalog || data.catalog || DEFAULT_CATALOG)
	);
	const initialCatalog = normalizeCatalog(data.catalog || DEFAULT_CATALOG);
	const initialCourseLabel = getActiveCourses(initialCatalog)[0]?.label || '';
	const initialSlotId =
		getSlotsForCourse(initialCatalog, initialCourseLabel)[0]?.id ||
		initialCatalog.slots[0]?.id ||
		'';
	let seenAppointmentsVersion = live.appointmentsVersion;
	let seenMessagesVersion = live.messagesVersion;

	function handleCatalogUpdate(next) {
		catalogOverride = normalizeCatalog(next);
	}

	// Les rendez-vous et demandes de contact se mettent à jour en direct (nouvelle
	// demande, modification depuis un autre onglet) sans recharger la page.
	$effect(() => {
		if (!browser) return;
		let changed = false;
		if (live.appointmentsVersion !== seenAppointmentsVersion) {
			seenAppointmentsVersion = live.appointmentsVersion;
			changed = true;
		}
		if (live.messagesVersion !== seenMessagesVersion) {
			seenMessagesVersion = live.messagesVersion;
			changed = true;
		}
		if (changed) invalidateAll().catch(() => {});
	});

	const ADMIN_SECTIONS = [
		'stats',
		'appointments',
		'messages',
		'catalog',
		'members',
		'accounts',
		'shop',
		'payment',
		'creations',
		'media',
		'security',
		'ai'
	];
	const allowedSections = $derived.by(() => {
		const list = Array.isArray(data.allowedSections) && data.allowedSections.length
			? data.allowedSections
			: ADMIN_SECTIONS;
		return ADMIN_SECTIONS.filter((item) => list.includes(item));
	});
	const requestedSection = String(pageState.url?.searchParams?.get('section') || '');
	const requestedMediaView = String(pageState.url?.searchParams?.get('view') || '');
	const initialAllowed =
		Array.isArray(data.allowedSections) && data.allowedSections.length
			? ADMIN_SECTIONS.filter((item) => data.allowedSections.includes(item))
			: ADMIN_SECTIONS;
	let section = $state(
		ADMIN_SECTIONS.includes(requestedSection) && initialAllowed.includes(requestedSection)
			? requestedSection
			: initialAllowed[0] || 'appointments'
	);
	let mediaView = $state(requestedMediaView === 'galleries' ? 'galleries' : 'images');
	let memberSearch = $state('');
	let search = $state('');
	let statusFilter = $state('all');
	let periodFilter = $state('upcoming');
	let modalOpen = $state(false);
	let saving = $state(false);
	let deletingId = $state('');

	let messageSearch = $state('');
	let messageStatusFilter = $state('all');
	let messageDeletingId = $state('');
	let expandedMessages = $state({});
	let expandedAppointments = $state({});

	let paymentRefundDays = $state(Number(data.payment?.refund_days ?? 7));
	let paymentGiftRefundDays = $state(Number(data.payment?.gift_refund_days ?? 14));
	let savingPayment = $state(false);
	let resendingPaymentId = $state('');

	let aiSettings = $state(data.ai || null);
	let aiConfigured = $state(Boolean(data.aiConfigured));
	let aiAnalyzingId = $state('');
	let aiValidatingId = $state('');
	let aiBatchRunning = $state(false);

	let appointmentsView = $state('mailbox');
	let appointmentsPage = $state(1);
	let appointmentsPageSize = $state(10);
	let appointmentBulkStatus = $state('awaiting_payment');
	let selectedAppointmentIds = $state([]);

	let messagesView = $state('mailbox');
	let messagesPage = $state(1);
	let messagesPageSize = $state(10);
	let messageBulkStatus = $state('read');
	let selectedMessageIds = $state([]);
	let bulkApplying = $state(false);
	let mailSyncRunning = $state(false);

	let detail = $state(null);
	let replySubject = $state('');
	let replyBody = $state('');
	let replyLoading = $state(false);
	let replySending = $state(false);
	let replyMode = $state('');
	let replyWarning = $state('');
	let replyError = $state('');
	let replyPromptInfo = $state('');
	let replyScheduledAt = $state('');
	let replyScheduling = $state(false);

	function defaultScheduleValue() {
		const date = new Date(Date.now() + 60 * 60 * 1000);
		date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0);
		const pad = (value) => String(value).padStart(2, '0');
		return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
	}

	function setSection(next) {
		detail = null;
		section = next;
	}

	function handleAiUpdate(payload) {
		if (payload?.ai) aiSettings = payload.ai;
		if (payload?.configured !== undefined) aiConfigured = Boolean(payload.configured);
	}

	function notifyAiResult(result) {
		const outcome = result?.outcome || '';
		if (result?.skipped) {
			const labels = {
				disabled: 'L’assistance IA est désactivée dans l’onglet IA.',
				not_pending: 'Cette demande n’est plus en attente.',
				already_processed: 'Cette demande a déjà été analysée.',
				processing: 'Cette demande est déjà en cours d’analyse.'
			};
			notify.info(labels[result.reason] || 'Analyse ignorée.');
			return;
		}
		if (outcome === 'auto_confirmed') {
			if (result.mailSent === false) {
				notify.warning(
					`Demande confirmée automatiquement, mais le lien de paiement n’a pas pu être envoyé${result.mailError ? ` : ${result.mailError}` : '.'}`
				);
			} else {
				notify.success('Demande confirmée automatiquement : lien de paiement envoyé.');
			}
			return;
		}
		if (outcome === 'reschedule_sent') {
			notify.success('Invitation à choisir une autre date envoyée.');
			return;
		}
		if (outcome === 'refusal_pending') {
			notify.info('Refus proposé par l’IA : à valider dans la fiche du rendez-vous.');
			return;
		}
		if (outcome === 'proposed') {
			notify.info('Analyse enregistrée : proposition à valider.');
			return;
		}
		if (outcome === 'error') {
			notify.error(`Analyse en erreur : ${result.error || result.reason || 'échec inconnu'}`);
			return;
		}
		if (result?.ok === false) {
			notify.error(result.error || result.reason || 'Analyse impossible.');
		}
	}

	async function analyzeAppointment(item) {
		aiAnalyzingId = item.id;
		try {
			const res = await fetch(`/api/admin/appointments/${item.id}/ai`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'analyze' })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Analyse impossible.');
			notifyAiResult(result);
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			aiAnalyzingId = '';
		}
	}

	async function validateAiRefusal(item) {
		aiValidatingId = item.id;
		try {
			const res = await fetch(`/api/admin/appointments/${item.id}/ai`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'validate_refusal' })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Validation impossible.');
			notify.success('Refus validé : l’e-mail a été envoyé au demandeur.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			aiValidatingId = '';
		}
	}

	async function validateAiReschedule(item) {
		aiValidatingId = item.id;
		try {
			const res = await fetch(`/api/admin/appointments/${item.id}/ai`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'validate_reschedule' })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Envoi impossible.');
			notify.success('Invitation à choisir une autre date envoyée.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			aiValidatingId = '';
		}
	}

	async function analyzePendingWithAi() {
		if (aiBatchRunning) return;
		aiBatchRunning = true;
		try {
			const res = await fetch('/api/admin/ai', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'analyze_pending' })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Analyse impossible.');
			const processed = Number(result?.processed) || 0;
			notify.success(
				processed
					? `${processed} demande${processed > 1 ? 's' : ''} analysée${processed > 1 ? 's' : ''} par l’IA.`
					: 'Aucune demande en attente à analyser.'
			);
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			aiBatchRunning = false;
		}
	}

	function toggleMessageExpanded(id) {
		expandedMessages = { ...expandedMessages, [id]: !expandedMessages[id] };
	}

	function toggleAppointmentExpanded(id) {
		expandedAppointments = { ...expandedAppointments, [id]: !expandedAppointments[id] };
	}

	let creationSearch = $state('');
	let creationModalOpen = $state(false);
	let creationSaving = $state(false);
	let creationDeletingId = $state('');
	let creationFileInput = $state(null);
	let creationForm = $state({
		id: null,
		email: '',
		title: '',
		description: '',
		previewUrl: ''
	});
	let form = $state({
		id: null,
		reference: '',
		name: '',
		firstname: '',
		email: '',
		phone: '',
		course: initialCourseLabel,
		date: '',
		slot: initialSlotId,
		participants: 1,
		status: 'confirmed',
		message: '',
		admin_notes: '',
		gift: false,
		recipient_name: '',
		recipient_firstname: '',
		recipient_email: '',
		recipient_phone: '',
		notify_recipient: false,
		recipient_notify_date: ''
	});

	const today = isoDate(new Date());
	const tomorrow = (() => {
		const d = new Date();
		d.setDate(d.getDate() + 1);
		return isoDate(d);
	})();

	const formCourseOptions = $derived.by(() => {
		const labels = getActiveCourses(catalog).map((item) => item.label);
		return form.course && !labels.includes(form.course) ? [...labels, form.course] : labels;
	});

	const formSlotOptions = $derived.by(() => {
		const list = getSlotsForCourse(catalog, form.course);
		if (form.slot && !list.some((item) => item.id === form.slot)) {
			return [...list, { id: form.slot, label: slotLabel(form.slot) }];
		}
		return list;
	});

	const appointments = $derived(
		[...(data.appointments || [])].sort((a, b) => {
			const da =
				a.gift && !a.date ? '9999-12-31' : `${isoDate(a.date)} ${appointmentSlotId(a)}`;
			const db =
				b.gift && !b.date ? '9999-12-31' : `${isoDate(b.date)} ${appointmentSlotId(b)}`;
			return da.localeCompare(db);
		})
	);

	const stats = $derived.by(() => {
		const list = appointments;
		const activeStatuses = ['pending', 'awaiting_payment', 'confirmed'];
		return {
			total: list.length,
			today: list.filter((item) => !item.gift && isoDate(item.date) === today && item.status !== 'cancelled').length,
			pending: list.filter((item) => item.status === 'pending').length,
			awaitingPayment: list.filter((item) => item.status === 'awaiting_payment').length,
			confirmed: list.filter(
				(item) => item.status === 'confirmed' && (item.gift || isoDate(item.date) >= today)
			).length,
			upcoming: list.filter(
				(item) =>
					activeStatuses.includes(item.status) && (item.gift || !item.date || isoDate(item.date) >= today)
			).length,
			gifts: list.filter(
				(item) => item.gift && activeStatuses.includes(item.status)
			).length,
			aiRefusals: list.filter(
				(item) => item.status === 'pending' && item.ai_outcome === 'refusal_pending'
			).length
		};
	});

	const filtered = $derived.by(() => {
		const query = search.trim().toLowerCase();
		return appointments.filter((item) => {
			if (statusFilter !== 'all' && item.status !== statusFilter) return false;
			const day = isoDate(item.date);
			if (periodFilter === 'upcoming' && !item.gift && day && day < today) return false;
			if (periodFilter === 'upcoming' && !item.gift && !day) return false;
			if (periodFilter === 'today' && day !== today) return false;
			if (periodFilter === 'past' && (item.gift || !day || day >= today)) return false;
			if (!query) return true;
			const haystack = [
				item.reference,
				item.name,
				item.firstname,
				item.email,
				item.phone,
				item.course,
				item.message,
				item.admin_notes,
				item.recipient_name,
				item.recipient_firstname,
				item.recipient_email,
				item.recipient_phone
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase();
			return haystack.includes(query);
		});
	});

	const statusStyles = {
		pending: 'bg-amber-50 text-amber-800 border-amber-200',
		awaiting_payment: 'bg-sky-50 text-sky-800 border-sky-200',
		confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
		cancelled: 'bg-red-50 text-red-700 border-red-200',
		completed: 'bg-gray-100 text-gray-700 border-gray-200',
		reschedule: 'bg-orange-50 text-orange-800 border-orange-200'
	};

	const members = $derived.by(() => {
		const map = new Map();
		const currentToday = today;
		for (const item of data.appointments || []) {
			const email = String(item.email || '').trim().toLowerCase();
			if (!email || email.endsWith('@anonyme.invalid')) continue;
			let entry = map.get(email);
			if (!entry) {
				entry = {
					email,
					firstname: '',
					name: '',
					phone: '',
					confirmedCount: 0,
					totalCount: 0,
					paidTotal: 0,
					pendingPayment: 0,
					lastDate: '',
					lastCourse: '',
					nextDate: '',
					nextCourse: '',
					latestCreated: '',
					lastReference: '',
					courses: new Set()
				};
				map.set(email, entry);
			}
			entry.totalCount += 1;
			const confirmed = ['confirmed', 'completed'].includes(item.status);
			if (confirmed) entry.confirmedCount += 1;
			const created = String(item.created || '');
			if (created >= entry.latestCreated) {
				entry.latestCreated = created;
				entry.firstname = item.firstname || entry.firstname || '';
				entry.name = item.name || entry.name || '';
				entry.phone = item.phone || entry.phone || '';
				entry.lastReference = item.reference || entry.lastReference || '';
			}
			if (item.payment_status === 'paid') {
				entry.paidTotal += Number(item.amount_cents || 0);
			} else if (item.status === 'awaiting_payment') {
				entry.pendingPayment += Number(item.amount_cents || 0);
			}
			if (item.course) entry.courses.add(item.course);
			const day = isoDate(item.date);
			if (confirmed && day) {
				if (!entry.lastDate || day > entry.lastDate) {
					entry.lastDate = day;
					entry.lastCourse = item.course || '';
				}
				if (day >= currentToday && (!entry.nextDate || day < entry.nextDate)) {
					entry.nextDate = day;
					entry.nextCourse = item.course || '';
				}
			}
		}
		return Array.from(map.values())
			.filter((entry) => entry.confirmedCount > 0)
			.map((entry) => ({ ...entry, courses: Array.from(entry.courses) }))
			.sort(
				(a, b) =>
					String(b.nextDate || b.lastDate || '').localeCompare(
						String(a.nextDate || a.lastDate || '')
					) || String(a.name || a.email).localeCompare(String(b.name || b.email), 'fr')
			);
	});

	const filteredMembers = $derived.by(() => {
		const query = memberSearch.trim().toLowerCase();
		if (!query) return members;
		return members.filter((member) =>
			[
				member.firstname,
				member.name,
				member.email,
				member.phone,
				member.lastReference,
				...(member.courses || [])
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	function appointmentPaymentStatus(item) {
		return item.payment_status || (item.status === 'confirmed' ? 'not_required' : 'unpaid');
	}

	function paymentStatusLabel(item) {
		return PAYMENT_STATUS_LABELS[appointmentPaymentStatus(item)] || appointmentPaymentStatus(item);
	}

	function paymentLink(item) {
		if (!item?.reference || !item?.payment_token) return '';
		return `/paiement/${encodeURIComponent(item.reference)}?token=${encodeURIComponent(item.payment_token)}`;
	}

	async function resendPaymentLink(item) {
		resendingPaymentId = item.id;
		try {
			const res = await fetch(`/api/admin/appointments/${item.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ resend_payment_link: true })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Envoi impossible.');
			if (result?.mailSent) {
				notify.success('Lien de paiement renvoyé par e-mail.');
			} else {
				notify.error(
					result?.mailError
						? `E-mail non envoyé : ${result.mailError}`
						: "L'e-mail n'a pas pu être envoyé (SMTP à vérifier)."
				);
			}
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			resendingPaymentId = '';
		}
	}

	const MESSAGE_STATUS_LABELS = {
		new: 'Nouveau',
		read: 'Lu',
		replied: 'Répondu',
		archived: 'Archivé'
	};
	const messageStatusStyles = {
		new: 'bg-amber-50 text-amber-800 border-amber-200',
		read: 'bg-sky-50 text-sky-800 border-sky-200',
		replied: 'bg-emerald-50 text-emerald-800 border-emerald-200',
		archived: 'bg-gray-100 text-gray-700 border-gray-200'
	};

	/* ------------------------------ Messagerie ------------------------------ */

	const mailThreads = $derived(data.mailThreads || []);
	const scheduledReplies = $derived(data.scheduledReplies || []);
	const mailMessages = $derived(data.mailMessages || []);
	const appointmentsById = $derived(new Map(appointments.map((item) => [item.id, item])));
	const contactMessagesById = $derived(
		new Map((data.messages || []).map((item) => [item.id, item]))
	);
	const mailMessagesByThread = $derived.by(() => {
		const map = new Map();
		for (const message of mailMessages) {
			const list = map.get(message.thread) || [];
			list.push(message);
			map.set(message.thread, list);
		}
		for (const list of map.values()) {
			list.sort((a, b) =>
				String(a.sent_at || a.received_at || a.created || '').localeCompare(
					String(b.sent_at || b.received_at || b.created || '')
				)
			);
		}
		return map;
	});

	function threadContact(thread) {
		return thread?.contact_message
			? contactMessagesById.get(thread.contact_message) || null
			: null;
	}

	function threadAppointment(thread) {
		return thread?.appointment ? appointmentsById.get(thread.appointment) || null : null;
	}

	function threadMessages(thread) {
		return thread ? mailMessagesByThread.get(thread.id) || [] : [];
	}

	function threadLatestMessage(thread) {
		const list = threadMessages(thread);
		return list[list.length - 1] || null;
	}

	function threadLatestInbound(thread) {
		const list = threadMessages(thread);
		return (
			[...list].reverse().find((message) => message.direction === 'in') ||
			list[list.length - 1] ||
			null
		);
	}

	function threadPerson(thread) {
		const contact = threadContact(thread);
		const appointment = threadAppointment(thread);
		const inbound = threadLatestInbound(thread);
		const participants = Array.isArray(thread?.participants) ? thread.participants : [];
		const fullName = String(inbound?.from_name || '').trim();
		const nameParts = fullName ? fullName.split(/\s+/) : [];
		const firstname =
			contact?.firstname ||
			appointment?.firstname ||
			(nameParts.length > 1 ? nameParts.slice(0, -1).join(' ') : fullName) ||
			'';
		const name =
			contact?.name ||
			appointment?.name ||
			(nameParts.length > 1 ? nameParts[nameParts.length - 1] : '') ||
			'';
		return {
			contact,
			appointment,
			inbound,
			firstname,
			name,
			fullName: `${firstname} ${name}`.trim() || fullName || participants[0] || '—',
			email:
				contact?.email ||
				appointment?.email ||
				inbound?.from_email ||
				participants[0] ||
				'',
			phone: contact?.phone || appointment?.phone || ''
		};
	}

	function threadDisplaySubject(thread) {
		return (
			String(thread?.subject || '').trim() ||
			threadAppointment(thread)?.course ||
			threadContact(thread)?.subject ||
			'(Sans objet)'
		);
	}

	function normalizeChatSubject(subject) {
		let text = String(subject ?? '').trim();
		let previous = null;
		while (previous !== text) {
			previous = text;
			text = text.replace(/^(re|ré|fw|fwd|tr)\s*:\s*/i, '').trim();
		}
		return text.replace(/\s+/g, ' ').toLowerCase();
	}

	function chatFirstName(fullName) {
		const value = String(fullName || '').trim();
		if (!value) return '—';
		if (value.includes('@')) return value.split('@')[0];
		return value.split(/\s+/)[0];
	}

	function chatAuthorFullName(message, thread = null) {
		if (message?.direction === 'out') return 'moi';
		const fromEmail = String(message?.from_email || '').toLowerCase();
		const person = thread ? threadPerson(thread) : null;
		let fullName = String(message?.from_name || '').trim();
		if (
			(!fullName || fullName.toLowerCase() === fromEmail) &&
			person?.email &&
			String(person.email).toLowerCase() === fromEmail
		) {
			fullName = person.fullName || fullName;
		}
		if (!fullName) fullName = message?.from_email || 'Expéditeur';
		return fullName;
	}

	function chatAuthorLabel(message, thread = null) {
		if (message?.direction === 'out') return 'moi';
		return chatFirstName(chatAuthorFullName(message, thread));
	}

	function chatSubjectChanged(messages, index) {
		if (!Array.isArray(messages) || index <= 0) return false;
		const current = normalizeChatSubject(messages[index]?.subject);
		const previous = normalizeChatSubject(messages[index - 1]?.subject);
		return Boolean(current) && current !== previous;
	}

	const messageStats = $derived.by(() => {
		const list = mailThreads;
		return {
			total: list.length,
			new: list.filter((item) => Number(item.unread_count || 0) > 0).length,
			treated: list.filter((item) => Number(item.unread_count || 0) === 0).length
		};
	});
	const filteredMessages = $derived.by(() => {
		const query = messageSearch.trim().toLowerCase();
		return [...mailThreads]
			.filter((thread) => {
				const unread = Number(thread.unread_count || 0) > 0;
				if (messageStatusFilter === 'unread' && !unread) return false;
				if (messageStatusFilter === 'read' && unread) return false;
				if (!query) return true;
				const person = threadPerson(thread);
				const haystack = [
					thread.subject,
					person.fullName,
					person.email,
					person.phone,
					thread.last_snippet,
					...(Array.isArray(thread.participants) ? thread.participants : []),
					...threadMessages(thread)
						.slice(-6)
						.flatMap((message) => [
							message.subject,
							message.from_name,
							message.from_email,
							message.to_emails,
							message.body_text
						])
				]
					.filter(Boolean)
					.join(' ')
					.toLowerCase();
				return haystack.includes(query);
			})
			.sort((a, b) =>
				String(b.last_message_at || '').localeCompare(String(a.last_message_at || ''))
			);
	});

	const AI_OUTCOME_LABELS = {
		auto_confirmed: 'Confirmée auto',
		reschedule_sent: 'Autre date proposée',
		refusal_pending: 'Refus à valider',
		refused: 'Refus validé',
		proposed: 'Proposition à valider',
		error: 'Erreur d’analyse'
	};

	function escapeHtml(value) {
		return String(value ?? '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	function escapeAttr(value) {
		return escapeHtml(value).replace(/\n/g, ' ');
	}

	function messageCellFormatter(cell) {
		const text = String(cell.getValue() ?? '').trim();
		if (!text) return '<span class="cem-tab-muted">—</span>';
		return `<div class="cem-tab-message" title="${escapeAttr(text)}">${escapeHtml(text)}</div>`;
	}

	function notesCellFormatter(cell) {
		const text = String(cell.getValue() ?? '').trim();
		if (!text) return '<span class="cem-tab-muted">—</span>';
		return `<div class="cem-tab-message cem-tab-muted" title="${escapeAttr(text)}">${escapeHtml(text)}</div>`;
	}

	function pillFormatter(labels, styles) {
		return (cell) => {
			const value = String(cell.getValue() ?? '');
			const label = labels[value] || value || '—';
			const cls = (styles && styles[value]) || '';
			return `<span class="cem-admin-pill ${cls}">${escapeHtml(label)}</span>`;
		};
	}

	const messagesById = $derived(
		new Map((data.messages || []).map((item) => [item.id, item]))
	);

	/* ----------------------------- Rendez-vous ----------------------------- */

	const appointmentMailboxRows = $derived(
		filtered.map((item) => ({
			id: item.id,
			sender: `${item.firstname || ''} ${item.name || ''}`.trim() || item.email || '—',
			category: item.course || '—',
			message:
				String(
					item.message || messagesById.get(item.contact_message)?.message || ''
				)
					.replace(/\s+/g, ' ')
					.trim() || '—',
			statusLabel: STATUS_LABELS[item.status] || item.status || '—',
			statusClass: statusStyles[item.status] || statusStyles.pending,
			dateLabel: item.created ? formatDateTime(item.created) : '—'
		}))
	);

	const appointmentTableRows = $derived(
		filtered.map((item) => {
			const gift = Boolean(item.gift);
			return {
				...item,
				date_iso: isoDate(item.date),
				date_display: formatDateShort(item.date) || (gift ? 'À convenir' : '—'),
				created_display: item.created ? formatDateTime(item.created) : '—',
				slot_display: gift ? '—' : slotLabel(item),
				status_label: STATUS_LABELS[item.status] || item.status || '—',
				payment_value: appointmentPaymentStatus(item),
				payment_label: paymentStatusLabel(item),
				amount_display: item.amount_cents
					? formatPrice(item.amount_cents, item.currency || 'eur')
					: '—',
				refund_display: item.refund_deadline ? formatDateShort(item.refund_deadline) : '—',
				gift_display: gift ? 'Oui' : 'Non',
				participants_display: `${item.participants || 1} pers.`,
				recipient_display: gift
					? `${item.recipient_firstname || ''} ${item.recipient_name || ''}`.trim() || '—'
					: '—',
				recipient_email_display: gift ? item.recipient_email || '—' : '—',
				recipient_phone_display: gift ? item.recipient_phone || '—' : '—',
				ai_label: AI_OUTCOME_LABELS[item.ai_outcome] || item.ai_outcome || '—',
				message_text:
					item.message || messagesById.get(item.contact_message)?.message || '',
				notes_text: item.admin_notes || ''
			};
		})
	);

	const APPOINTMENT_STATUS_FILTER = {
		'': 'Tous',
		pending: 'En attente',
		awaiting_payment: 'En attente de paiement',
		confirmed: 'Confirmé',
		reschedule: 'Autre date à choisir',
		completed: 'Terminé',
		cancelled: 'Annulé'
	};
	const PAYMENT_STATUS_FILTER = {
		'': 'Tous',
		unpaid: 'Paiement en attente',
		paid: 'Payé',
		refunded: 'Remboursé',
		not_required: 'Sans paiement'
	};
	const AI_OUTCOME_FILTER = {
		'': 'Tous',
		auto_confirmed: 'Confirmée auto',
		reschedule_sent: 'Autre date proposée',
		refusal_pending: 'Refus à valider',
		refused: 'Refus validé',
		proposed: 'Proposition à valider',
		error: 'Erreur d’analyse'
	};

	const appointmentTableColumns = [
		{
			title: 'N°',
			field: '_num',
			formatter: 'rownum',
			headerSort: false,
			headerFilter: false,
			hozAlign: 'right',
			width: 64,
			resizable: false
		},
		{
			title: '',
			field: '_select',
			headerSort: false,
			headerFilter: false,
			width: 44,
			minWidth: 44,
			resizable: false
		},
		{ title: 'Réf.', field: 'reference', headerFilter: 'input', headerFilterPlaceholder: 'Réf.', width: 150 },
		{
			title: 'Reçu le',
			field: 'created',
			formatter: (cell) => escapeHtml(cell.getData().created_display || '—'),
			headerFilter: 'input',
			headerFilterPlaceholder: 'AAAA-MM-JJ',
			width: 165
		},
		{
			title: 'Date',
			field: 'date_iso',
			formatter: (cell) => escapeHtml(cell.getData().date_display || '—'),
			headerFilter: 'input',
			headerFilterPlaceholder: 'AAAA-MM-JJ',
			width: 115
		},
		{
			title: 'Créneau',
			field: 'slot',
			formatter: (cell) => escapeHtml(cell.getData().slot_display || '—'),
			headerFilter: 'input',
			headerFilterPlaceholder: 'Créneau',
			width: 190
		},
		{ title: 'Nom', field: 'name', headerFilter: 'input', headerFilterPlaceholder: 'Nom', width: 120 },
		{
			title: 'Prénom',
			field: 'firstname',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Prénom',
			width: 120
		},
		{ title: 'E-mail', field: 'email', headerFilter: 'input', headerFilterPlaceholder: 'E-mail', width: 210 },
		{ title: 'Téléphone', field: 'phone', headerFilter: 'input', headerFilterPlaceholder: 'Téléphone', width: 130 },
		{ title: 'Cours', field: 'course', headerFilter: 'input', headerFilterPlaceholder: 'Cours', width: 190 },
		{
			title: 'Participants',
			field: 'participants_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Pers.',
			width: 110
		},
		{
			title: 'Cadeau',
			field: 'gift_display',
			headerFilter: 'list',
			headerFilterParams: { values: { '': 'Tous', Oui: 'Oui', Non: 'Non' } },
			width: 90
		},
		{
			title: 'Destinataire',
			field: 'recipient_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Destinataire',
			width: 150
		},
		{
			title: 'E-mail destinataire',
			field: 'recipient_email_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'E-mail',
			width: 200
		},
		{
			title: 'Tél. destinataire',
			field: 'recipient_phone_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Téléphone',
			width: 140
		},
		{
			title: 'Statut',
			field: 'status',
			formatter: pillFormatter(STATUS_LABELS, statusStyles),
			headerFilter: 'list',
			headerFilterParams: { values: APPOINTMENT_STATUS_FILTER },
			width: 175
		},
		{
			title: 'Paiement',
			field: 'payment_value',
			formatter: pillFormatter(PAYMENT_STATUS_LABELS, {}),
			headerFilter: 'list',
			headerFilterParams: { values: PAYMENT_STATUS_FILTER },
			width: 175
		},
		{
			title: 'Montant',
			field: 'amount_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Montant',
			width: 105
		},
		{
			title: 'Remb. jusqu’au',
			field: 'refund_deadline',
			formatter: (cell) => escapeHtml(cell.getData().refund_display || '—'),
			headerFilter: 'input',
			headerFilterPlaceholder: 'Date',
			width: 130
		},
		{
			title: 'Message',
			field: 'message_text',
			formatter: messageCellFormatter,
			headerFilter: 'input',
			headerFilterPlaceholder: 'Message…',
			width: 260,
			minWidth: 220
		},
		{
			title: 'Notes internes',
			field: 'notes_text',
			formatter: notesCellFormatter,
			headerFilter: 'input',
			headerFilterPlaceholder: 'Notes…',
			width: 230,
			minWidth: 200
		},
		{
			title: 'IA',
			field: 'ai_outcome',
			formatter: (cell) => {
				const value = String(cell.getValue() || '');
				if (!value) return '<span class="cem-tab-muted">—</span>';
				return `<span class="cem-admin-pill ${escapeAttr(statusStyles[value] || '')}">${escapeHtml(AI_OUTCOME_LABELS[value] || value)}</span>`;
			},
			headerFilter: 'list',
			headerFilterParams: { values: AI_OUTCOME_FILTER },
			width: 190
		}
	];

	/* ------------------------------ Messagerie ------------------------------ */

	function threadUnreadClass(thread) {
		return Number(thread?.unread_count || 0) > 0
			? 'bg-amber-50 text-amber-800 border-amber-200'
			: 'bg-gray-100 text-gray-700 border-gray-200';
	}

	const messageMailboxRows = $derived(
		filteredMessages.map((thread) => {
			const person = threadPerson(thread);
			const unread = Number(thread.unread_count || 0) > 0;
			return {
				id: thread.id,
				sender: person.fullName || '—',
				category: threadDisplaySubject(thread),
				message: String(thread.last_snippet || '').replace(/\s+/g, ' ').trim() || '—',
				statusLabel: unread ? 'Non lu' : 'Lu',
				statusClass: threadUnreadClass(thread),
				dateLabel: thread.last_message_at ? formatDateTime(thread.last_message_at) : '—'
			};
		})
	);

	const messageTableRows = $derived(
		filteredMessages.map((thread) => {
			const person = threadPerson(thread);
			const appointment = person.appointment;
			const unread = Number(thread.unread_count || 0) > 0;
			const messages = threadMessages(thread);
			return {
				...thread,
				subject_display: threadDisplaySubject(thread),
				person_display: person.fullName || '—',
				email_display: person.email || '—',
				participants_display:
					(Array.isArray(thread.participants) ? thread.participants : []).join(', ') ||
					person.email ||
					'—',
				last_snippet_text: thread.last_snippet || '',
				last_at_display: thread.last_message_at ? formatDateTime(thread.last_message_at) : '—',
				unread_key: unread ? 'unread' : 'read',
				unread_display: unread ? 'Non lu' : 'Lu',
				unread_count_value: Number(thread.unread_count || 0),
				message_count_value: Number(thread.message_count || messages.length || 0),
				appointment_ref: appointment?.reference || '—',
				linked_type: appointment ? 'Rendez-vous' : person.contact ? 'Formulaire' : 'E-mail direct'
			};
		})
	);

	const MESSAGE_STATUS_FILTER = {
		'': 'Tous',
		unread: 'Non lu',
		read: 'Lu'
	};

	const messageTableColumns = [
		{
			title: 'N°',
			field: '_num',
			formatter: 'rownum',
			headerSort: false,
			headerFilter: false,
			hozAlign: 'right',
			width: 64,
			resizable: false
		},
		{
			title: '',
			field: '_select',
			headerSort: false,
			headerFilter: false,
			width: 44,
			minWidth: 44,
			resizable: false
		},
		{
			title: 'Objet',
			field: 'subject_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Objet',
			width: 230
		},
		{
			title: 'Expéditeur / contact',
			field: 'person_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Nom',
			width: 160
		},
		{
			title: 'E-mail',
			field: 'email_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'E-mail',
			width: 210
		},
		{
			title: 'Participants',
			field: 'participants_display',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Participants',
			width: 230
		},
		{
			title: 'Dernier message',
			field: 'last_snippet_text',
			formatter: messageCellFormatter,
			headerFilter: 'input',
			headerFilterPlaceholder: 'Message…',
			width: 320,
			minWidth: 240
		},
		{
			title: 'Dernier message le',
			field: 'last_message_at',
			formatter: (cell) => escapeHtml(cell.getData().last_at_display || '—'),
			headerFilter: 'input',
			headerFilterPlaceholder: 'Date',
			width: 170
		},
		{
			title: 'Statut',
			field: 'unread_key',
			formatter: (cell) => {
				const value = String(cell.getValue() || '');
				const label = value === 'unread' ? 'Non lu' : 'Lu';
				const cls =
					value === 'unread'
						? 'bg-amber-50 text-amber-800 border-amber-200'
						: 'bg-gray-100 text-gray-700 border-gray-200';
				return `<span class="cem-admin-pill ${cls}">${escapeHtml(label)}</span>`;
			},
			headerFilter: 'list',
			headerFilterParams: { values: MESSAGE_STATUS_FILTER },
			width: 110
		},
		{
			title: 'Non lus',
			field: 'unread_count_value',
			headerFilter: 'input',
			headerFilterPlaceholder: '0',
			hozAlign: 'right',
			width: 90
		},
		{
			title: 'Messages',
			field: 'message_count_value',
			headerFilter: 'input',
			headerFilterPlaceholder: '0',
			hozAlign: 'right',
			width: 100
		},
		{
			title: 'Rendez-vous lié',
			field: 'appointment_ref',
			headerFilter: 'input',
			headerFilterPlaceholder: 'Réf.',
			width: 160
		},
		{
			title: 'Origine',
			field: 'linked_type',
			headerFilter: 'list',
			headerFilterParams: {
				values: {
					'': 'Toutes',
					'Rendez-vous': 'Rendez-vous',
					Formulaire: 'Formulaire',
					'E-mail direct': 'E-mail direct'
				}
			},
			width: 130
		}
	];

	/* --------------------------- Fiche détaillée --------------------------- */

	const detailAppointment = $derived(
		detail?.type === 'appointment'
			? appointments.find((item) => item.id === detail.id) || null
			: null
	);
	const detailThread = $derived(
		detail?.type === 'thread'
			? mailThreads.find((item) => item.id === detail.id) || null
			: null
	);
	const appointmentThread = $derived.by(() => {
		if (!detailAppointment) return null;
		return (
			mailThreads.find((thread) => thread.appointment === detailAppointment.id) ||
			(detailAppointment.contact_message
				? mailThreads.find(
					(thread) => thread.contact_message === detailAppointment.contact_message
				) || null
				: null)
		);
	});
	const detailActiveThread = $derived(detailThread || appointmentThread || null);
	const detailActiveMessages = $derived(
		detailActiveThread ? threadMessages(detailActiveThread) : []
	);
	const detailScheduledReplies = $derived(
		detailActiveThread
			? scheduledReplies.filter(
					(item) =>
						item.thread === detailActiveThread.id &&
						['pending', 'sending', 'error'].includes(item.status)
				)
			: []
	);
	const detailThreadPerson = $derived(detailThread ? threadPerson(detailThread) : null);
	const detailThreadAppointment = $derived(
		detailThread ? threadAppointment(detailThread) : null
	);
	const detailThreadContact = $derived(detailThread ? threadContact(detailThread) : null);
	const detailIncomingMessage = $derived.by(() => {
		if (detailAppointment) {
			const own = String(detailAppointment.message || '').trim();
			if (own) return own;
			const linked = detailAppointment.contact_message
				? messagesById.get(detailAppointment.contact_message)
				: null;
			return String(linked?.message || '');
		}
		return '';
	});
	const detailReplies = $derived.by(() => {
		const raw = detailAppointment?.replies;
		if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === 'object');
		if (typeof raw === 'string' && raw.trim()) {
			try {
				const parsed = JSON.parse(raw);
				if (Array.isArray(parsed)) return parsed.filter((item) => item && typeof item === 'object');
			} catch {
				return [];
			}
		}
		return [];
	});
	const detailTitle = $derived(
		detailAppointment
			? `Rendez-vous ${detailAppointment.reference || ''} — ${detailAppointment.firstname || ''} ${detailAppointment.name || ''}`.trim()
			: detailThread
				? threadDisplaySubject(detailThread)
				: 'Fiche'
	);

	function openAppointmentDetail(item) {
		if (!item?.id) return;
		detail = { type: 'appointment', id: item.id };
		replySubject = item.reference
			? `Re: Votre réservation ${item.reference}`
			: 'Re: Votre réservation';
		replyBody = '';
		replyMode = '';
		replyWarning = '';
		replyError = '';
		replyPromptInfo = '';
		replyScheduledAt = defaultScheduleValue();
	}

	function openAppointmentFromThread(appointment) {
		if (!appointment?.id) return;
		section = 'appointments';
		openAppointmentDetail(appointment);
	}

	async function openMessageDetail(item) {
		if (!item?.id) return;
		detail = { type: 'thread', id: item.id };
		const thread = mailThreads.find((entry) => entry.id === item.id) || item;
		const subject = threadDisplaySubject(thread);
		replySubject = /^re\s*:/i.test(subject) ? subject : `Re: ${subject}`;
		replyBody = '';
		replyMode = '';
		replyWarning = '';
		replyError = '';
		replyPromptInfo = '';
		replyScheduledAt = defaultScheduleValue();
		if (Number(thread.unread_count || 0) > 0) {
			try {
				const res = await fetch('/api/admin/mail', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ action: 'mark_read', threadId: thread.id, read: true })
				});
				if (res.ok) await invalidateAll();
			} catch {
				// le marquage lu n'est pas bloquant
			}
		}
	}

	function closeDetail() {
		detail = null;
	}

	function deleteAppointmentRow(row) {
		const item = appointments.find((entry) => entry.id === row?.id);
		if (item) remove(item);
	}

	async function deleteMessageRow(row) {
		if (!row?.id) return;
		if (!confirm('Supprimer définitivement ce fil de discussion ?')) return;
		try {
			const res = await fetch('/api/admin/mail', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'delete_thread', threadId: row.id })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Suppression impossible.');
			notify.success('Fil supprimé.');
			if (detail?.type === 'thread' && detail.id === row.id) detail = null;
			selectedMessageIds = selectedMessageIds.filter((id) => id !== row.id);
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		}
	}

	async function syncMailboxNow() {
		if (mailSyncRunning) return;
		mailSyncRunning = true;
		try {
			const res = await fetch('/api/admin/mail', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'sync' })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Synchronisation impossible.');
			if (result?.skipped === 'imap_not_configured') {
				notify.warning('La boîte IMAP n’est pas configurée.');
			} else {
				const created = (result?.results || []).reduce(
					(sum, item) => sum + Number(item.created || 0),
					0
				);
				notify.success(
					created
						? `${created} nouveau(x) message(s) synchronisé(s).`
						: 'Boîte mail à jour.'
				);
			}
			await invalidateAll();
		} catch (error) {
			notify.error(error.message || 'Synchronisation impossible.');
		} finally {
			mailSyncRunning = false;
		}
	}

	function switchAppointmentsView(view) {
		appointmentsView = view;
		selectedAppointmentIds = [];
		appointmentsPage = 1;
	}

	function switchMessagesView(view) {
		messagesView = view;
		selectedMessageIds = [];
		messagesPage = 1;
	}

	async function generateReplyDraft() {
		if (!detail || replyLoading) return;
		replyLoading = true;
		replyError = '';
		replyWarning = '';
		try {
			const promptInfo = replyPromptInfo.trim();
			const payload =
				detail.type === 'thread'
					? { action: 'draft', threadId: detail.id, promptInfo }
					: { action: 'draft', recordType: detail.type, recordId: detail.id, promptInfo };
			const res = await fetch('/api/admin/mail', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Génération impossible.');
			replySubject = result?.subject || replySubject;
			replyBody = result?.body || '';
			replyMode = result?.mode || '';
			replyWarning = result?.warning || '';
		} catch (error) {
			replyError = error.message || 'Génération impossible.';
		} finally {
			replyLoading = false;
		}
	}

	async function sendDetailReply() {
		if (!detail || replySending) return;
		replyError = '';
		if (!replySubject.trim() || !replyBody.trim()) {
			replyError = 'L’objet et le message sont obligatoires.';
			return;
		}
		replySending = true;
		try {
			const payload =
				detail.type === 'thread'
					? {
							action: 'send',
							threadId: detail.id,
							subject: replySubject,
							body: replyBody
						}
					: {
							action: 'send',
							recordType: detail.type,
							recordId: detail.id,
							subject: replySubject,
							body: replyBody
						};
			const res = await fetch('/api/admin/mail', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Envoi impossible.');
			notify.success('Réponse envoyée par e-mail.');
			replyBody = '';
			replyMode = '';
			replyWarning = '';
			replyPromptInfo = '';
			replyScheduledAt = defaultScheduleValue();
			await invalidateAll();
		} catch (error) {
			replyError = error.message || 'Envoi impossible.';
			notify.error(replyError);
		} finally {
			replySending = false;
		}
	}

	async function scheduleDetailReply() {
		if (!detail || replyScheduling) return;
		replyError = '';
		if (!replySubject.trim() || !replyBody.trim()) {
			replyError = 'L’objet et le message sont obligatoires.';
			return;
		}
		if (!replyScheduledAt) {
			replyError = 'Choisissez une date et une heure d’envoi.';
			return;
		}
		const when = new Date(replyScheduledAt);
		if (!Number.isFinite(when.getTime())) {
			replyError = 'Date et heure d’envoi invalides.';
			return;
		}
		if (when.getTime() <= Date.now() + 30000) {
			replyError = 'Choisissez une date et une heure futures.';
			return;
		}
		replyScheduling = true;
		try {
			const payload =
				detail.type === 'thread'
					? {
							action: 'schedule',
							threadId: detail.id,
							subject: replySubject,
							body: replyBody,
							sendAt: when.toISOString()
						}
					: {
							action: 'schedule',
							recordType: detail.type,
							recordId: detail.id,
							subject: replySubject,
							body: replyBody,
							sendAt: when.toISOString()
						};
			const res = await fetch('/api/admin/mail', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Programmation impossible.');
			notify.success(`Réponse programmée pour le ${formatDateTime(when.toISOString())}.`);
			replyBody = '';
			replyMode = '';
			replyWarning = '';
			replyPromptInfo = '';
			replyScheduledAt = defaultScheduleValue();
			await invalidateAll();
		} catch (error) {
			replyError = error.message || 'Programmation impossible.';
			notify.error(replyError);
		} finally {
			replyScheduling = false;
		}
	}

	async function cancelScheduledReply(item) {
		if (!item?.id) return;
		if (!confirm('Annuler cet envoi programmé ?')) return;
		try {
			const res = await fetch('/api/admin/mail', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'cancel_scheduled', id: item.id })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Annulation impossible.');
			notify.success('Envoi programmé annulé.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message || 'Annulation impossible.');
		}
	}

	async function copyReplyBody() {
		try {
			await navigator.clipboard.writeText(replyBody);
			notify.success('Brouillon copié.');
		} catch {
			notify.error('Copie impossible.');
		}
	}

	async function applyAppointmentBulkStatus() {
		if (bulkApplying || !selectedAppointmentIds.length) return;
		const ids = [...selectedAppointmentIds];
		const status = appointmentBulkStatus;
		if (
			!confirm(
				`Appliquer le statut « ${STATUS_LABELS[status] || status} » à ${ids.length} rendez-vous ?`
			)
		) {
			return;
		}
		bulkApplying = true;
		let done = 0;
		const failed = [];
		try {
			for (const id of ids) {
				try {
					const res = await fetch(`/api/admin/appointments/${id}`, {
						method: 'PATCH',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ status })
					});
					const result = await res.json().catch(() => null);
					if (!res.ok) throw new Error(result?.message || 'modification impossible');
					done += 1;
				} catch (error) {
					failed.push(error.message);
				}
			}
			if (failed.length) {
				notify.warning(
					`${done} rendez-vous modifié(s), ${failed.length} échec(s) : ${failed[0]}`
				);
			} else {
				notify.success(`${done} rendez-vous modifié(s).`);
			}
			selectedAppointmentIds = [];
			await invalidateAll();
		} finally {
			bulkApplying = false;
		}
	}

	async function deleteSelectedAppointments() {
		if (bulkApplying || !selectedAppointmentIds.length) return;
		const ids = [...selectedAppointmentIds];
		if (!confirm(`Supprimer définitivement ${ids.length} rendez-vous ?`)) return;
		bulkApplying = true;
		let done = 0;
		try {
			for (const id of ids) {
				try {
					const res = await fetch(`/api/admin/appointments/${id}`, { method: 'DELETE' });
					if (res.ok) done += 1;
				} catch {
					// ignoré, on continue
				}
			}
			notify.success(`${done} rendez-vous supprimé(s).`);
			selectedAppointmentIds = [];
			if (detail?.type === 'appointment' && ids.includes(detail.id)) detail = null;
			await invalidateAll();
		} finally {
			bulkApplying = false;
		}
	}

	async function applyMessageBulkStatus() {
		if (bulkApplying || !selectedMessageIds.length) return;
		const ids = [...selectedMessageIds];
		const status = messageBulkStatus;
		const label = status === 'unread' ? 'Non lu' : 'Lu';
		if (!confirm(`Marquer ${ids.length} fil(s) comme « ${label} » ?`)) {
			return;
		}
		bulkApplying = true;
		let done = 0;
		const failed = [];
		try {
			for (const id of ids) {
				try {
					const res = await fetch('/api/admin/mail', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({
							action: 'mark_read',
							threadId: id,
							read: status !== 'unread'
						})
					});
					const result = await res.json().catch(() => null);
					if (!res.ok) throw new Error(result?.message || 'modification impossible');
					done += 1;
				} catch (error) {
					failed.push(error.message);
				}
			}
			if (failed.length) {
				notify.warning(`${done} fil(s) modifié(s), ${failed.length} échec(s) : ${failed[0]}`);
			} else {
				notify.success(`${done} fil(s) modifié(s).`);
			}
			selectedMessageIds = [];
			await invalidateAll();
		} finally {
			bulkApplying = false;
		}
	}

	async function deleteSelectedMessages() {
		if (bulkApplying || !selectedMessageIds.length) return;
		const ids = [...selectedMessageIds];
		if (!confirm(`Supprimer définitivement ${ids.length} fil(s) de discussion ?`)) return;
		bulkApplying = true;
		let done = 0;
		try {
			for (const id of ids) {
				try {
					const res = await fetch('/api/admin/mail', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ action: 'delete_thread', threadId: id })
					});
					if (res.ok) done += 1;
				} catch {
					// ignoré, on continue
				}
			}
			notify.success(`${done} fil(s) supprimé(s).`);
			selectedMessageIds = [];
			if (detail?.type === 'thread' && ids.includes(detail.id)) detail = null;
			await invalidateAll();
		} finally {
			bulkApplying = false;
		}
	}

	const creations = $derived(
		[...(data.creations || [])].sort((a, b) =>
			String(b.created || '').localeCompare(String(a.created || ''))
		)
	);
	const filteredCreations = $derived.by(() => {
		const query = creationSearch.trim().toLowerCase();
		if (!query) return creations;
		return creations.filter((item) =>
			[item.email, item.title, item.description]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	function creationImageUrl(item) {
		if (!item?.image) return '';
		return `/pb/api/files/client_creations/${item.id}/${encodeURIComponent(item.image)}`;
	}

	function openNewCreation() {
		creationForm = { id: null, email: '', title: '', description: '', previewUrl: '' };
		if (creationFileInput) creationFileInput.value = '';
		creationModalOpen = true;
	}

	function openEditCreation(item) {
		creationForm = {
			id: item.id,
			email: item.email || '',
			title: item.title || '',
			description: item.description || '',
			previewUrl: creationImageUrl(item)
		};
		if (creationFileInput) creationFileInput.value = '';
		creationModalOpen = true;
	}

	function onCreationFile(event) {
		const file = event.currentTarget.files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = () => {
			creationForm.previewUrl = String(reader.result || '');
		};
		reader.readAsDataURL(file);
	}

	async function saveCreation(event) {
		event.preventDefault();
		creationSaving = true;
		try {
			const form = new FormData();
			form.append('email', creationForm.email);
			form.append('title', creationForm.title);
			form.append('description', creationForm.description);
			const file = creationFileInput?.files?.[0];
			if (file) form.append('image', file, file.name);
			const res = await fetch(
				creationForm.id ? `/api/admin/creations/${creationForm.id}` : '/api/admin/creations',
				{
					method: creationForm.id ? 'PATCH' : 'POST',
					body: form
				}
			);
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Enregistrement impossible.');
			creationModalOpen = false;
			notify.success(creationForm.id ? 'Réalisation mise à jour.' : 'Réalisation ajoutée.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			creationSaving = false;
		}
	}

	async function removeCreation(item) {
		if (!confirm(`Supprimer la réalisation « ${item.title} » ?`)) return;
		creationDeletingId = item.id;
		try {
			const res = await fetch(`/api/admin/creations/${item.id}`, { method: 'DELETE' });
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Suppression impossible.');
			notify.success('Réalisation supprimée.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			creationDeletingId = '';
		}
	}

	async function changeMessageStatus(item, status) {
		try {
			const res = await fetch(`/api/admin/messages/${item.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ status })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Modification impossible.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		}
	}

	async function removeMessage(item) {
		if (!confirm(`Supprimer le message de ${item.firstname || ''} ${item.name || ''} ?`)) return;
		messageDeletingId = item.id;
		try {
			const res = await fetch(`/api/admin/messages/${item.id}`, { method: 'DELETE' });
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Suppression impossible.');
			notify.success('Message supprimé.');
			if (detail?.type === 'message' && detail.id === item.id) detail = null;
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			messageDeletingId = '';
		}
	}

	function defaultCourseForCatalog() {
		return getActiveCourses(catalog)[0]?.label || '';
	}

	function defaultSlotForCourse(courseValue) {
		return (
			getSlotsForCourse(catalog, courseValue)[0]?.id ||
			normalizeCatalog(catalog).slots[0]?.id ||
			''
		);
	}

	function openNew(date = '') {
		const course = defaultCourseForCatalog();
		form = {
			id: null,
			reference: '',
			name: '',
			firstname: '',
			email: '',
			phone: '',
			course,
			date: date || tomorrow,
			slot: defaultSlotForCourse(course),
			participants: 1,
			status: 'confirmed',
			message: '',
			admin_notes: '',
			gift: false,
			recipient_name: '',
			recipient_firstname: '',
			recipient_email: '',
			recipient_phone: '',
			notify_recipient: false,
			recipient_notify_date: today
		};
		modalOpen = true;
	}

	function openEdit(item) {
		const course = item.course || defaultCourseForCatalog();
		const currentSlot = appointmentSlotId(item);
		const slot =
			currentSlot && getSlotById(catalog, currentSlot)
				? currentSlot
				: currentSlot || defaultSlotForCourse(course);
		form = {
			id: item.id,
			reference: item.reference || '',
			name: item.name || '',
			firstname: item.firstname || '',
			email: item.email || '',
			phone: item.phone || '',
			course,
			date: isoDate(item.date),
			slot,
			participants: Number(item.participants || 1),
			status: item.status || 'pending',
			message: item.message || '',
			admin_notes: item.admin_notes || '',
			gift: Boolean(item.gift),
			recipient_name: item.recipient_name || '',
			recipient_firstname: item.recipient_firstname || '',
			recipient_email: item.recipient_email || '',
			recipient_phone: item.recipient_phone || '',
			notify_recipient: Boolean(item.notify_recipient),
			recipient_notify_date: item.recipient_notify_date
				? String(item.recipient_notify_date).slice(0, 10)
				: today
		};
		modalOpen = true;
	}

	async function savePayment(event) {
		event.preventDefault();
		savingPayment = true;
		try {
			const res = await fetch('/api/admin/payment', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					refund_days: Number(paymentRefundDays),
					gift_refund_days: Number(paymentGiftRefundDays)
				})
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Enregistrement impossible.');
			if (result?.payment) {
				paymentRefundDays = result.payment.refund_days;
				paymentGiftRefundDays = result.payment.gift_refund_days;
			}
			notify.success('Conditions de remboursement enregistrées.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			savingPayment = false;
		}
	}

	async function save(event) {
		event.preventDefault();
		saving = true;
		try {
			const payload = {
				name: form.name,
				firstname: form.firstname,
				email: form.email,
				phone: form.phone,
				course: form.course,
				date: form.gift ? '' : form.date,
				slot: form.gift ? '' : form.slot,
				participants: Number(form.participants),
				status: form.status,
				message: form.message,
				admin_notes: form.admin_notes,
				gift: form.gift,
				recipient_name: form.gift ? form.recipient_name : '',
				recipient_firstname: form.gift ? form.recipient_firstname : '',
				recipient_email: form.gift ? form.recipient_email : '',
				recipient_phone: form.gift ? form.recipient_phone : '',
				notify_recipient: form.gift ? form.notify_recipient : false,
				recipient_notify_date:
					form.gift && form.notify_recipient ? form.recipient_notify_date : ''
			};
			const res = await fetch(
				form.id ? `/api/admin/appointments/${form.id}` : '/api/admin/appointments',
				{
					method: form.id ? 'PATCH' : 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(payload)
				}
			);
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Enregistrement impossible.');
			modalOpen = false;
			notify.success(form.id ? 'Rendez-vous mis à jour.' : 'Rendez-vous créé.');
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			saving = false;
		}
	}

	async function changeStatus(item, status) {
		try {
			const res = await fetch(`/api/admin/appointments/${item.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ status })
			});
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Modification impossible.');
			if (status === 'reschedule') {
				if (result?.mailSent === false) {
					notify.warning(
						`Statut modifié, mais l’e-mail n’a pas pu être envoyé${result.mailError ? ` : ${result.mailError}` : '.'}`
					);
				} else {
					notify.success('Invitation à choisir une autre date envoyée.');
				}
			}
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		}
	}

	async function remove(item) {
		if (!confirm(`Supprimer le rendez-vous de ${item.firstname} ${item.name} ?`)) return;
		deletingId = item.id;
		try {
			const res = await fetch(`/api/admin/appointments/${item.id}`, { method: 'DELETE' });
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Suppression impossible.');
			notify.success('Rendez-vous supprimé.');
			if (detail?.type === 'appointment' && detail.id === item.id) detail = null;
			await invalidateAll();
		} catch (error) {
			notify.error(error.message);
		} finally {
			deletingId = '';
		}
	}

	async function logout() {
		await Promise.all([
			fetch('/api/auth/logout', { method: 'POST' }),
			fetch('/api/client/logout', { method: 'POST' })
		]);
		await goto(withBase('/auth/login'));
	}

	function slotLabel(value) {
		const slotId =
			value && typeof value === 'object' ? appointmentSlotId(value) : String(value || '');
		return slotId ? getSlotLabel(catalog, slotId) || '—' : '—';
	}

	const SECTION_TITLES = {
		appointments: 'Gestion des rendez-vous',
		catalog: 'Cours et créneaux',
		messages: 'Messagerie',
		members: 'Membres',
		accounts: 'Comptes membres et rôles',
		shop: 'Boutique',
		payment: 'Paiement et tarifs',
		creations: 'Réalisations des élèves',
		media: 'Gestion des images',
		stats: 'Statistiques',
		ai: 'Assistant IA',
		security: 'Sécurité'
	};
	const SECTION_HEAD_TITLES = {
		appointments: 'Rendez-vous',
		catalog: 'Cours et créneaux',
		messages: 'Messagerie',
		members: 'Membres',
		accounts: 'Comptes & rôles',
		shop: 'Boutique',
		payment: 'Paiement',
		creations: 'Réalisations',
		media: 'Images',
		stats: 'Statistiques',
		ai: 'Assistant IA',
		security: 'Sécurité'
	};
	const sectionTitle = $derived(SECTION_TITLES[section] || SECTION_TITLES.appointments);
	const sectionHeadTitle = $derived(SECTION_HEAD_TITLES[section] || SECTION_HEAD_TITLES.appointments);
</script>

<svelte:head>
	<title>{sectionHeadTitle} — Administration Couleurs En Mosaïque</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<div class="cem-admin-root min-h-screen bg-paper font-[Poppins,sans-serif] text-black-900">
	<div class="cem-admin-shell">
		<aside class="cem-admin-sidebar">
			<a href="/" class="cem-admin-brand" title="Retour au site">
				<span class="cem-admin-logo">
					{data.identity?.logo_line1 || 'Couleurs'}<br />{data.identity?.logo_line2 || 'En Mosaïque'}
				</span>
				<span class="cem-admin-logo-sub">Administration</span>
			</a>
			<nav class="cem-admin-nav" aria-label="Sections de l’administration">
				<button
					type="button"
					class="cem-admin-nav-button {section === 'stats' ? 'is-active' : ''}"
					style={allowedSections.includes('stats') ? '' : 'display:none'}
					aria-current={section === 'stats' ? 'page' : undefined}
					onclick={() => setSection('stats')}
				>
					<Icon name="chart" size={16} /> Statistiques
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'appointments' ? 'is-active' : ''}"
					style={allowedSections.includes('appointments') ? '' : 'display:none'}
					aria-current={section === 'appointments' ? 'page' : undefined}
					onclick={() => setSection('appointments')}
				>
					<Icon name="calendar" size={16} /> Rendez-vous
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'messages' ? 'is-active' : ''}"
					style={allowedSections.includes('messages') ? '' : 'display:none'}
					aria-current={section === 'messages' ? 'page' : undefined}
					onclick={() => setSection('messages')}
				>
					<Icon name="mail" size={16} /> Messagerie
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'catalog' ? 'is-active' : ''}"
					style={allowedSections.includes('catalog') ? '' : 'display:none'}
					aria-current={section === 'catalog' ? 'page' : undefined}
					onclick={() => setSection('catalog')}
				>
					<Icon name="graduation" size={16} /> Cours &amp; créneaux
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'members' ? 'is-active' : ''}"
					style={allowedSections.includes('members') ? '' : 'display:none'}
					aria-current={section === 'members' ? 'page' : undefined}
					onclick={() => setSection('members')}
				>
					<Icon name="users" size={16} /> Membres
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'accounts' ? 'is-active' : ''}"
					style={allowedSections.includes('accounts') ? '' : 'display:none'}
					aria-current={section === 'accounts' ? 'page' : undefined}
					onclick={() => setSection('accounts')}
				>
					<Icon name="user-plus" size={16} /> Comptes &amp; rôles
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'shop' ? 'is-active' : ''}"
					style={allowedSections.includes('shop') ? '' : 'display:none'}
					aria-current={section === 'shop' ? 'page' : undefined}
					onclick={() => setSection('shop')}
				>
					<Icon name="cart" size={16} /> Boutique
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'payment' ? 'is-active' : ''}"
					style={allowedSections.includes('payment') ? '' : 'display:none'}
					aria-current={section === 'payment' ? 'page' : undefined}
					onclick={() => setSection('payment')}
				>
					<Icon name="wallet" size={16} /> Paiement
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'creations' ? 'is-active' : ''}"
					style={allowedSections.includes('creations') ? '' : 'display:none'}
					aria-current={section === 'creations' ? 'page' : undefined}
					onclick={() => setSection('creations')}
				>
					<Icon name="mosaic" size={16} /> Réalisations
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'media' ? 'is-active' : ''}"
					style={allowedSections.includes('media') ? '' : 'display:none'}
					aria-current={section === 'media' ? 'page' : undefined}
					onclick={() => setSection('media')}
				>
					<Icon name="image" size={16} /> Images
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'security' ? 'is-active' : ''}"
					style={allowedSections.includes('security') ? '' : 'display:none'}
					aria-current={section === 'security' ? 'page' : undefined}
					onclick={() => setSection('security')}
				>
					<Icon name="shield" size={16} /> Sécurité
				</button>
				<button
					type="button"
					class="cem-admin-nav-button {section === 'ai' ? 'is-active' : ''}"
					style={allowedSections.includes('ai') ? '' : 'display:none'}
					aria-current={section === 'ai' ? 'page' : undefined}
					onclick={() => setSection('ai')}
				>
					<Icon name="sparkles" size={16} /> IA
				</button>
			</nav>
		</aside>

		<div class="cem-admin-main">
			<header class="cem-admin-topbar">
				<h1 class="cem-admin-page-title">{sectionTitle}</h1>
				<div class="cem-admin-topbar-actions">
					{#if data.user}
						<span class="cem-admin-user">{data.user.email}</span>
					{/if}
					<a href="/" class="cem-admin-side-link">Voir le site</a>
					<button type="button" class="cem-admin-logout" onclick={logout}>Déconnexion</button>
				</div>
			</header>

			<main class="cem-admin-main-inner">
		{#if detail && (section === 'appointments' || section === 'messages')}
			<div class="cem-admin-detail">
				<div class="cem-admin-detail-top">
					<button type="button" class="cem-admin-back-btn" onclick={closeDetail}>
						<Icon name="arrow-left" size={15} /> Retour
					</button>
					<div>
						<p class="cem-admin-eyebrow">
							{detailAppointment ? 'Rendez-vous' : 'Conversation'}
						</p>
						<h2 class="cem-admin-detail-title">{detailTitle}</h2>
					</div>
				</div>

				{#if !detailAppointment && !detailThread}
					<div class="cem-admin-detail-card">Élément introuvable ou supprimé.</div>
				{:else}
					<div class="cem-admin-detail-grid">
						<section class="cem-admin-detail-card cem-admin-conversation">
							<header class="cem-admin-card-head">
								<p class="cem-admin-eyebrow">Messages et réponses</p>
								<h3>Conversation</h3>
							</header>

							<div class="cem-admin-thread">
								{#if detailActiveMessages.length > 0}
									{#each detailActiveMessages as message, index (message.id || index)}
										{#if chatSubjectChanged(detailActiveMessages, index)}
											<div class="cem-admin-subject-change">Objet : {message.subject || '—'}</div>
										{/if}
										<div
											class="cem-admin-bubble-row {message.direction === 'out'
												? 'is-out'
												: 'is-in'}"
										>
											<div class="cem-admin-bubble">
												<span
													class="cem-admin-bubble-author"
													title={chatAuthorFullName(message, detailThread)}
												>
													{chatAuthorLabel(message, detailThread)}
												</span>
												<div class="cem-admin-bubble-body">
													{stripQuotedReply(message.body_text) || '—'}
												</div>
												{#if message.has_attachments && Array.isArray(message.attachments) && message.attachments.length > 0}
													<div class="cem-admin-bubble-attachments">
														Pièces jointes : {message.attachments
															.map((file) => file.filename)
															.join(', ')}
													</div>
												{/if}
												<span class="cem-admin-bubble-time">
													{message.sent_at || message.received_at
														? formatDateTime(message.sent_at || message.received_at)
														: ''}
												</span>
											</div>
										</div>
									{/each}
								{:else if detailAppointment}
									<div class="cem-admin-bubble-row is-in">
										<div class="cem-admin-bubble">
											<span
												class="cem-admin-bubble-author"
												title={`${detailAppointment.firstname || ''} ${detailAppointment.name || ''}`.trim()}
											>
												{chatFirstName(
													`${detailAppointment.firstname || ''} ${detailAppointment.name || ''}`.trim()
												)}
											</span>
											<div class="cem-admin-bubble-body">
												{detailIncomingMessage || 'Aucun message.'}
											</div>
											<span class="cem-admin-bubble-time">
												{detailAppointment.created
													? formatDateTime(detailAppointment.created)
													: ''}
											</span>
										</div>
									</div>
									{#each detailReplies as reply, index (index)}
										<div class="cem-admin-bubble-row is-out">
											<div class="cem-admin-bubble">
												<span class="cem-admin-bubble-author">moi</span>
												<div class="cem-admin-bubble-body">{reply.body || ''}</div>
												<span class="cem-admin-bubble-time">
													{reply.at ? formatDateTime(reply.at) : ''}
												</span>
											</div>
										</div>
									{/each}
								{/if}
							</div>

							<form
								class="cem-admin-reply"
								onsubmit={(event) => {
									event.preventDefault();
									sendDetailReply();
								}}
							>
								<div class="cem-admin-reply-head">
									<p class="cem-admin-eyebrow">Répondre par e-mail</p>
									<div class="cem-admin-reply-tools">
										<button
											type="button"
											class="cem-admin-btn is-violet"
											disabled={replyLoading || replySending || replyScheduling}
											onclick={generateReplyDraft}
										>
											<Icon name="sparkles" size={14} />
											{replyLoading ? 'Rédaction…' : 'Brouillon IA'}
										</button>
										<button
											type="button"
											class="cem-admin-btn"
											disabled={!replyBody.trim()}
											onclick={copyReplyBody}
										>
											<Icon name="file-text" size={14} /> Copier
										</button>
									</div>
								</div>
								{#if detailScheduledReplies.length > 0}
									<div class="mb-3 grid gap-2">
										{#each detailScheduledReplies as scheduled (scheduled.id)}
											<div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
												<div class="min-w-0">
													<p class="font-semibold">
														Envoi programmé le {formatDateTime(scheduled.send_at)}
														{scheduled.status === 'sending' ? ' (en cours…)' : ''}
													</p>
													<p class="truncate text-[0.7rem] opacity-80">{scheduled.subject}</p>
													{#if scheduled.status === 'error'}
														<p class="text-[0.7rem] text-red-700">
															Échec : {scheduled.error || 'envoi impossible'}
														</p>
													{/if}
												</div>
												{#if scheduled.status === 'pending' || scheduled.status === 'error'}
													<button
														type="button"
														class="cem-admin-btn"
														onclick={() => cancelScheduledReply(scheduled)}
													>
														Annuler
													</button>
												{/if}
											</div>
										{/each}
									</div>
								{/if}
								<label class="cem-admin-field">
									<span>Informations pour le prompt IA (facultatif)</span>
									<textarea
										rows="2"
										placeholder="Ex : Préciser que le cours est reporté au 15 mars. Ajouter une information exceptionnelle pour ce brouillon."
										bind:value={replyPromptInfo}
									></textarea>
									<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
										Ajoutées uniquement au prompt de ce brouillon (en plus des réglages IA, des fiches et de l’historique).
									</span>
								</label>
								{#if replyMode}
									<p class="cem-admin-reply-note">
										Brouillon généré par
										{replyMode === 'openai'
											? 'l’IA'
											: replyMode === 'local_fallback'
												? 'les règles locales (repli)'
												: 'les règles locales (sans clé API)'}.
										Vous pouvez le modifier avant l’envoi.
									</p>
								{/if}
								{#if replyWarning}
									<p class="cem-admin-reply-warning">
										L’IA n’a pas répondu ({replyWarning}). Un brouillon de secours a été généré.
									</p>
								{/if}
								<label class="cem-admin-field">
									<span>Objet</span>
									<input type="text" bind:value={replySubject} />
								</label>
								<label class="cem-admin-field">
									<span>Message</span>
									<textarea rows="9" bind:value={replyBody}></textarea>
								</label>
								{#if replyError}
									<p class="cem-admin-reply-error">{replyError}</p>
								{/if}
								<div class="cem-admin-reply-actions">
									<button
										type="submit"
										class="cem-admin-btn is-primary"
										disabled={replySending || replyLoading || replyScheduling}
									>
										<Icon name="send" size={14} />
										{replySending ? 'Envoi…' : 'Envoyer la réponse'}
									</button>
								</div>
								<div class="mt-3 rounded-xl border border-black/10 bg-black-50/40 p-3">
									<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
										Envoyer plus tard
									</p>
									<div class="mt-2 flex flex-wrap items-end gap-2">
										<label class="cem-admin-field min-w-[220px] flex-1" style="margin-bottom:0">
											<span>Date et heure d’envoi</span>
											<input type="datetime-local" bind:value={replyScheduledAt} />
										</label>
										<button
											type="button"
											class="cem-admin-btn"
											disabled={replyScheduling || replySending || replyLoading}
											onclick={scheduleDetailReply}
										>
											<Icon name="clock" size={14} />
											{replyScheduling ? 'Programmation…' : 'Envoyer plus tard'}
										</button>
									</div>
									<p class="mt-1 text-[0.68rem] leading-4 text-black-500">
										La réponse sera envoyée automatiquement à la date choisie (vérification toutes les minutes).
									</p>
								</div>
							</form>
						</section>

						<aside class="cem-admin-detail-side">
							<section class="cem-admin-detail-card">
								<header class="cem-admin-card-head">
									<p class="cem-admin-eyebrow">Personne</p>
									<h3>Coordonnées</h3>
								</header>
								{#if detailAppointment}
									<dl class="cem-admin-info-list">
										<div>
											<dt>Nom complet</dt>
											<dd>{detailAppointment.firstname || ''} {detailAppointment.name || ''}</dd>
										</div>
										<div>
											<dt>E-mail</dt>
											<dd>
												<a href={`mailto:${detailAppointment.email}`}>{detailAppointment.email || '—'}</a>
											</dd>
										</div>
										<div>
											<dt>Téléphone</dt>
											<dd>
												{#if detailAppointment.phone}
													<a href={`tel:${detailAppointment.phone}`}>{detailAppointment.phone}</a>
												{:else}
													—
												{/if}
											</dd>
										</div>
									</dl>
								{:else if detailThreadPerson}
									<dl class="cem-admin-info-list">
										<div>
											<dt>Nom complet</dt>
											<dd>{detailThreadPerson.fullName || '—'}</dd>
										</div>
										<div>
											<dt>E-mail</dt>
											<dd>
												{#if detailThreadPerson.email}
													<a href={`mailto:${detailThreadPerson.email}`}>
														{detailThreadPerson.email}
													</a>
												{:else}
													—
												{/if}
											</dd>
										</div>
										<div>
											<dt>Téléphone</dt>
											<dd>
												{#if detailThreadPerson.phone}
													<a href={`tel:${detailThreadPerson.phone}`}>
														{detailThreadPerson.phone}
													</a>
												{:else}
													—
												{/if}
											</dd>
										</div>
										{#if Array.isArray(detailThread.participants) && detailThread.participants.length > 1}
											<div>
												<dt>Participants</dt>
												<dd>{detailThread.participants.join(', ')}</dd>
											</div>
										{/if}
									</dl>
								{/if}
							</section>

							{#if detailAppointment}
								<section class="cem-admin-detail-card">
									<header class="cem-admin-card-head">
										<p class="cem-admin-eyebrow">Rendez-vous</p>
										<h3>Informations</h3>
									</header>
									<dl class="cem-admin-info-list">
										<div>
											<dt>Référence</dt>
											<dd>{detailAppointment.reference || '—'}</dd>
										</div>
										<div>
											<dt>Cours</dt>
											<dd>{detailAppointment.course || '—'}</dd>
										</div>
										{#if detailAppointment.gift}
											<div>
												<dt>Type</dt>
												<dd>Bon cadeau — date à convenir</dd>
											</div>
											<div>
												<dt>Destinataire</dt>
												<dd>
													{detailAppointment.recipient_firstname || ''}
													{detailAppointment.recipient_name || ''}
												</dd>
											</div>
											<div>
												<dt>E-mail destinataire</dt>
												<dd>{detailAppointment.recipient_email || '—'}</dd>
											</div>
											<div>
												<dt>Téléphone destinataire</dt>
												<dd>{detailAppointment.recipient_phone || '—'}</dd>
											</div>
										{:else}
											<div>
												<dt>Date</dt>
												<dd>{formatDateShort(detailAppointment.date) || '—'}</dd>
											</div>
											<div>
												<dt>Créneau</dt>
												<dd>{slotLabel(detailAppointment)}</dd>
											</div>
										{/if}
										<div>
											<dt>Participants</dt>
											<dd>
												{detailAppointment.participants || 1}
												{Number(detailAppointment.participants || 1) > 1
													? 'personnes'
													: 'personne'}
											</dd>
										</div>
										<div>
											<dt>Paiement</dt>
											<dd>
												{paymentStatusLabel(detailAppointment)}
												{#if detailAppointment.amount_cents}
													· {formatPrice(
														detailAppointment.amount_cents,
														detailAppointment.currency || 'eur'
													)}
												{/if}
											</dd>
										</div>
										{#if detailAppointment.refund_deadline}
											<div>
												<dt>Remboursable jusqu’au</dt>
												<dd>{formatDateShort(detailAppointment.refund_deadline)}</dd>
											</div>
										{/if}
										<div>
											<dt>Reçu le</dt>
											<dd>
												{detailAppointment.created
													? formatDateTime(detailAppointment.created)
													: '—'}
											</dd>
										</div>
										<div>
											<dt>Statut</dt>
											<dd>
												<select
													class="cem-admin-inline-select"
													value={detailAppointment.status}
													onchange={(event) =>
														changeStatus(detailAppointment, event.currentTarget.value)}
												>
													<option value="pending">En attente</option>
													<option value="awaiting_payment">En attente de paiement</option>
													<option value="confirmed">Confirmé</option>
													<option value="reschedule">Autre date à choisir</option>
													<option value="completed">Terminé</option>
													<option value="cancelled">Annulé</option>
												</select>
											</dd>
										</div>
									</dl>

									{#if detailAppointment.admin_notes}
										<p class="cem-admin-detail-notes">
											<strong>Notes internes :</strong> {detailAppointment.admin_notes}
										</p>
									{/if}

									<AppointmentAiBlock
										item={detailAppointment}
										analyzing={aiAnalyzingId === detailAppointment.id}
										validating={aiValidatingId === detailAppointment.id}
										onanalyze={analyzeAppointment}
										onvalidaterefusal={validateAiRefusal}
										onvalidatereschedule={validateAiReschedule}
									/>

									<div class="cem-admin-detail-actions">
										{#if detailAppointment.status === 'pending'}
											<button
												type="button"
												class="cem-admin-btn is-primary"
												onclick={() => changeStatus(detailAppointment, 'awaiting_payment')}
											>
												<Icon name="check" size={14} /> Confirmer et demander le paiement
											</button>
										{/if}
										{#if detailAppointment.status === 'awaiting_payment'}
											{#if paymentLink(detailAppointment)}
												<a
													href={paymentLink(detailAppointment)}
													target="_blank"
													rel="noopener noreferrer"
													class="cem-admin-btn"
												>
													<Icon name="link" size={14} /> Ouvrir le paiement
												</a>
												<button
													type="button"
													class="cem-admin-btn"
													disabled={resendingPaymentId === detailAppointment.id}
													onclick={() => resendPaymentLink(detailAppointment)}
												>
													<Icon name="send" size={14} /> Renvoyer le lien
												</button>
											{/if}
											<button
												type="button"
												class="cem-admin-btn"
												onclick={() => changeStatus(detailAppointment, 'confirmed')}
											>
												Marquer payé
											</button>
										{/if}
										{#if detailAppointment.status === 'confirmed'}
											<button
												type="button"
												class="cem-admin-btn"
												onclick={() => changeStatus(detailAppointment, 'completed')}
											>
												Marquer terminé
											</button>
										{/if}
										<button
											type="button"
											class="cem-admin-btn"
											onclick={() => openEdit(detailAppointment)}
										>
											<Icon name="edit" size={14} /> Modifier les informations
										</button>
										<button
											type="button"
											class="cem-admin-btn is-danger"
											disabled={deletingId === detailAppointment.id}
											onclick={() => remove(detailAppointment)}
										>
											<Icon name="trash" size={14} /> Supprimer
										</button>
									</div>
								</section>
							{:else if detailThread}
								{#if detailThreadAppointment}
									<section class="cem-admin-detail-card">
										<header class="cem-admin-card-head">
											<p class="cem-admin-eyebrow">Rendez-vous lié</p>
											<h3>Informations</h3>
										</header>
										<dl class="cem-admin-info-list">
											<div>
												<dt>Référence</dt>
												<dd>{detailThreadAppointment.reference || '—'}</dd>
											</div>
											<div>
												<dt>Cours</dt>
												<dd>{detailThreadAppointment.course || '—'}</dd>
											</div>
											<div>
												<dt>Date</dt>
												<dd>
													{#if detailThreadAppointment.gift}
														Bon cadeau — date à convenir
													{:else}
														{formatDateShort(detailThreadAppointment.date) || '—'} · {slotLabel(
															detailThreadAppointment
														)}
													{/if}
												</dd>
											</div>
											<div>
												<dt>Participants</dt>
												<dd>
													{detailThreadAppointment.participants || 1}
													{Number(detailThreadAppointment.participants || 1) > 1
														? 'personnes'
														: 'personne'}
												</dd>
											</div>
											<div>
												<dt>Statut</dt>
												<dd>
													{STATUS_LABELS[detailThreadAppointment.status] ||
														detailThreadAppointment.status ||
														'—'}
												</dd>
											</div>
											<div>
												<dt>Paiement</dt>
												<dd>{paymentStatusLabel(detailThreadAppointment)}</dd>
											</div>
										</dl>
										<div class="cem-admin-detail-actions">
											<button
												type="button"
												class="cem-admin-btn"
												onclick={() => openAppointmentFromThread(detailThreadAppointment)}
											>
												<Icon name="calendar" size={14} /> Ouvrir le rendez-vous
											</button>
										</div>
									</section>
								{:else if detailThreadContact}
									<section class="cem-admin-detail-card">
										<header class="cem-admin-card-head">
											<p class="cem-admin-eyebrow">Demande de contact</p>
											<h3>Informations</h3>
										</header>
										<dl class="cem-admin-info-list">
											<div>
												<dt>Objet</dt>
												<dd>{detailThreadContact.subject || '—'}</dd>
											</div>
											<div>
												<dt>Reçu le</dt>
												<dd>
													{detailThreadContact.created
														? formatDateTime(detailThreadContact.created)
														: '—'}
												</dd>
											</div>
											<div>
												<dt>Statut du formulaire</dt>
												<dd>
													<select
														class="cem-admin-inline-select"
														value={detailThreadContact.status || 'new'}
														onchange={(event) =>
															changeMessageStatus(detailThreadContact, event.currentTarget.value)}
													>
														<option value="new">Nouveau</option>
														<option value="read">Lu</option>
														<option value="replied">Répondu</option>
														<option value="archived">Archivé</option>
													</select>
												</dd>
											</div>
										</dl>
									</section>
								{/if}
								<section class="cem-admin-detail-card">
									<header class="cem-admin-card-head">
										<p class="cem-admin-eyebrow">Fil de discussion</p>
										<h3>Informations</h3>
									</header>
									<dl class="cem-admin-info-list">
										<div>
											<dt>Objet</dt>
											<dd>{threadDisplaySubject(detailThread)}</dd>
										</div>
										<div>
											<dt>Messages</dt>
											<dd>
												{detailThread.message_count ||
													detailActiveMessages.length} message(s) · {detailThread.unread_count ||
													0} non lu(s)
											</dd>
										</div>
										<div>
											<dt>Dernier message</dt>
											<dd>
												{detailThread.last_message_at
													? formatDateTime(detailThread.last_message_at)
													: '—'}
											</dd>
										</div>
										{#if !detailThreadAppointment && !detailThreadContact}
											<div>
												<dt>Origine</dt>
												<dd>E-mail direct (boîte contact@)</dd>
											</div>
										{/if}
									</dl>
									<div class="cem-admin-detail-actions">
										<button
											type="button"
											class="cem-admin-btn is-danger"
											onclick={() => deleteMessageRow({ id: detailThread.id })}
										>
											<Icon name="trash" size={14} /> Supprimer le fil
										</button>
									</div>
								</section>
							{/if}
						</aside>
					</div>
				{/if}
			</div>
		{:else if section === 'payment'}
			<div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
				<form class="rounded-2xl border border-black/10 bg-white p-5" onsubmit={savePayment}>
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						Produits Stripe
					</p>
					<h2 class="!m-0 mt-1 text-xl font-semibold text-black-950" style="font-size:1.3rem;line-height:1.25">
						Tarifs et remboursement
					</h2>
					<p class="mt-2 max-w-2xl text-xs leading-5 text-black-500">
						Le prix de base de chaque cours et le supplément de chaque créneau se règlent dans
						l’onglet <strong>Cours et créneaux</strong> : un produit Stripe est créé ou mis à jour
						pour chaque cours à son prix de base, et le supplément du créneau s’ajoute au moment
						du paiement. Les demandes déjà confirmées pour paiement conservent le tarif qui leur
						a été envoyé.
					</p>
					<div class="mt-3">
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-black-700 transition hover:bg-black-50"
							onclick={() => setSection('catalog')}
						>
							Ouvrir Cours et créneaux
						</button>
					</div>
					<div class="mt-5 grid gap-4 sm:grid-cols-2">
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">
								Remboursement possible jusqu’à (jours avant le cours) *
							</span>
							<input
								type="number"
								min="0"
								max="365"
								step="1"
								required
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={paymentRefundDays}
							/>
							<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
								7 = remboursable jusqu’à 7 jours avant la date du cours. 0 = remboursable jusqu’au
								jour du cours.
							</span>
						</label>
						<label class="block sm:col-span-2">
							<span class="mb-1 block text-xs font-medium text-black-700">
								Bon cadeau : remboursement possible jusqu’à (jours après le paiement) *
							</span>
							<input
								type="number"
								min="0"
								max="365"
								step="1"
								required
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={paymentGiftRefundDays}
							/>
							<span class="mt-1 block text-[0.68rem] leading-4 text-black-500">
								La date limite est calculée à partir de la date de paiement du bon cadeau.
							</span>
						</label>
					</div>
					<div class="mt-5 flex flex-wrap items-center justify-end gap-3">
						<button
							type="submit"
							disabled={savingPayment}
							class="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
							style="background-color:#2563eb;color:#fff"
						>
							<Icon name="save" size={14} />
							{savingPayment ? 'Enregistrement…' : 'Enregistrer les remboursements'}
						</button>
					</div>
				</form>

				<aside class="grid gap-4">
					<div class="rounded-2xl border p-5 {data.stripeReady
						? 'border-emerald-200 bg-emerald-50/60'
						: 'border-amber-200 bg-amber-50/60'}">
						<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] {data.stripeReady
							? 'text-emerald-800'
							: 'text-amber-800'}">
							Stripe
						</p>
						<p class="mt-2 text-sm font-semibold {data.stripeReady
							? 'text-emerald-900'
							: 'text-amber-900'}">
							{data.stripeReady ? 'Paiement en ligne actif' : 'Paiement en ligne non configuré'}
						</p>
						<p class="mt-1 text-xs leading-5 {data.stripeReady
							? 'text-emerald-800/80'
							: 'text-amber-800/80'}">
							{data.stripeReady
								? 'Les liens de paiement sont envoyés après confirmation d’une demande et la réservation est validée dès réception du paiement.'
								: 'Renseignez STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET dans le fichier .env de production pour activer les paiements.'}
						</p>
					</div>
					<div class="rounded-2xl border border-black/10 bg-white p-5 text-xs leading-5 text-black-600">
						<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">
							Parcours
						</p>
						<ol class="mt-3 grid gap-2 pl-4" style="list-style:decimal">
							<li>La demande arrive avec le statut « En attente ».</li>
							<li>Vous la confirmez : le client reçoit un lien de paiement sécurisé.</li>
							<li>Le paiement est reçu : la réservation passe en « Confirmé ».</li>
							<li>Pour un cadeau, le destinataire peut être informé par e-mail à la date choisie.</li>
						</ol>
					</div>
				</aside>
			</div>
		{:else if section === 'catalog'}
			<CatalogSettings catalog={catalog} onupdate={handleCatalogUpdate} />
		{:else if section === 'members'}
			<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
				<div class="rounded-2xl border border-black/10 bg-white p-4">
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Membres</p>
					<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{members.length}</p>
					<p class="mt-1 text-xs text-black-500">au moins un rendez-vous confirmé</p>
				</div>
				<div class="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-sky-800">Avec un cours à venir</p>
					<p class="mt-2 text-2xl font-semibold text-sky-900" style="font-size:1.6rem;line-height:1.2">
						{members.filter((member) => member.nextDate).length}
					</p>
					<p class="mt-1 text-xs text-sky-800/80">prochain rendez-vous planifié</p>
				</div>
				<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">Total réglé par les membres</p>
					<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">
						{formatPrice(members.reduce((sum, member) => sum + Number(member.paidTotal || 0), 0), 'eur')}
					</p>
					<p class="mt-1 text-xs text-emerald-800/80">paiements encaissés</p>
				</div>
				<div class="rounded-2xl border border-black/10 bg-white p-4">
					<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Rendez-vous confirmés</p>
					<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
						{members.reduce((sum, member) => sum + Number(member.confirmedCount || 0), 0)}
					</p>
					<p class="mt-1 text-xs text-black-500">tous membres confondus</p>
				</div>
			</div>

			<div class="mt-4 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 sm:flex-row sm:items-center">
				<div class="relative min-w-[220px] flex-1">
					<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
						<Icon name="search" size={15} />
					</span>
					<input
						type="search"
						placeholder="Rechercher (nom, e-mail, téléphone, cours…)"
						class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
						bind:value={memberSearch}
					/>
				</div>
				<p class="text-[0.68rem] text-black-500">
					{filteredMembers.length} membre{filteredMembers.length > 1 ? 's' : ''} affiché{filteredMembers.length > 1 ? 's' : ''}
				</p>
			</div>

			{#if filteredMembers.length === 0}
				<div class="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
					<p class="text-sm font-medium text-black-700">Aucun membre à afficher.</p>
					<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
						Les personnes ayant au moins un rendez-vous confirmé apparaîtront ici.
					</p>
				</div>
			{:else}
				<div class="mt-4 hidden overflow-hidden rounded-2xl border border-black/10 bg-white lg:block">
					<table class="w-full border-collapse text-left text-xs">
						<thead class="bg-black-50 text-[0.65rem] uppercase tracking-[0.12em] text-black-500">
							<tr>
								<th class="px-4 py-3 font-semibold">Membre</th>
								<th class="px-4 py-3 font-semibold">Contact</th>
								<th class="px-4 py-3 font-semibold">Rendez-vous</th>
								<th class="px-4 py-3 font-semibold">Cours</th>
								<th class="px-4 py-3 font-semibold">Paiements</th>
								<th class="px-4 py-3 font-semibold">Prochain / dernier cours</th>
							</tr>
						</thead>
						<tbody>
							{#each filteredMembers as member (member.email)}
								<tr class="border-t border-black/5 align-top hover:bg-black-50/50">
									<td class="px-4 py-3.5">
										<p class="font-medium text-black-900">
											{[member.firstname, member.name].filter(Boolean).join(' ') || '—'}
										</p>
										<p class="mt-1 text-[0.68rem] text-black-500">{member.email}</p>
										{#if member.lastReference}
											<p class="mt-0.5 text-[0.62rem] text-black-400">Dernière réf. {member.lastReference}</p>
										{/if}
									</td>
									<td class="px-4 py-3.5 text-black-600">
										{#if member.phone}
											<a href={`tel:${member.phone}`} class="hover:underline">{member.phone}</a>
										{:else}
											—
										{/if}
									</td>
									<td class="whitespace-nowrap px-4 py-3.5">
										<span class="cem-admin-pill border-emerald-200 bg-emerald-50 text-emerald-800">
											{member.confirmedCount} confirmé{member.confirmedCount > 1 ? 's' : ''}
										</span>
										<p class="mt-1 text-[0.65rem] text-black-500">{member.totalCount} au total</p>
									</td>
									<td class="max-w-[220px] px-4 py-3.5 text-[0.7rem] leading-5 text-black-600">
										{(member.courses || []).join(', ') || '—'}
									</td>
									<td class="whitespace-nowrap px-4 py-3.5">
										<p class="font-medium text-black-900">{formatPrice(member.paidTotal, 'eur')}</p>
										{#if member.pendingPayment > 0}
											<p class="mt-1 text-[0.65rem] text-amber-700">
												{formatPrice(member.pendingPayment, 'eur')} en attente
											</p>
										{/if}
									</td>
									<td class="px-4 py-3.5 text-[0.7rem] leading-5 text-black-600">
										{#if member.nextDate}
											<p class="font-medium text-sky-800">
												{formatDateShort(member.nextDate)} · {member.nextCourse || 'Cours'}
											</p>
										{/if}
										{#if member.lastDate}
											<p class={member.nextDate ? 'mt-1 text-black-500' : ''}>
												Dernier : {formatDateShort(member.lastDate)} · {member.lastCourse || 'Cours'}
											</p>
										{/if}
										{#if !member.nextDate && !member.lastDate}
											<span class="text-black-400">Bon cadeau / date à convenir</span>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>

				<div class="mt-4 grid gap-3 lg:hidden">
					{#each filteredMembers as member (member.email)}
						<article class="rounded-2xl border border-black/10 bg-white p-4">
							<div class="flex items-start justify-between gap-2">
								<div>
									<p class="text-sm font-semibold text-black-950">
										{[member.firstname, member.name].filter(Boolean).join(' ') || '—'}
									</p>
									<p class="mt-1 text-xs text-black-600">{member.email}</p>
									{#if member.phone}
										<p class="mt-0.5 text-xs text-black-500">{member.phone}</p>
									{/if}
								</div>
								<span class="cem-admin-pill border-emerald-200 bg-emerald-50 text-emerald-800">
									{member.confirmedCount} confirmé{member.confirmedCount > 1 ? 's' : ''}
								</span>
							</div>
							<div class="mt-3 grid gap-1 text-xs text-black-600">
								<p><span class="text-black-400">Cours :</span> {(member.courses || []).join(', ') || '—'}</p>
								<p><span class="text-black-400">Paiements :</span> {formatPrice(member.paidTotal, 'eur')}</p>
								{#if member.nextDate}
									<p><span class="text-black-400">Prochain :</span> {formatDateShort(member.nextDate)} · {member.nextCourse || 'Cours'}</p>
								{/if}
								{#if member.lastDate}
									<p><span class="text-black-400">Dernier :</span> {formatDateShort(member.lastDate)} · {member.lastCourse || 'Cours'}</p>
								{/if}
								{#if member.pendingPayment > 0}
									<p class="text-amber-700">{formatPrice(member.pendingPayment, 'eur')} en attente de paiement</p>
								{/if}
							</div>
						</article>
					{/each}
				</div>
			{/if}
		{:else if section === 'accounts'}
			<MemberRoleManager
				accounts={data.memberAccounts || []}
				onupdate={() => invalidateAll().catch(() => {})}
			/>
		{:else if section === 'shop'}
			<ShopManager stripeReady={data.stripeReady} onupdate={() => invalidateAll().catch(() => {})} />
		{:else if section === 'stats'}
			<StatsPanel
				appointments={data.appointments || []}
				messages={data.messages || []}
				creations={data.creations || []}
				{members}
				products={data.shopProducts || []}
				orders={data.shopOrders || []}
				galleries={data.galleries || []}
				threads={data.mailThreads || []}
				mails={data.mailMessages || []}
			/>
		{:else if section === 'ai'}
			<AiSettingsPanel
				ai={aiSettings}
				configured={aiConfigured}
				catalog={catalog}
				onupdate={handleAiUpdate}
			/>
		{:else if section === 'security'}
			<SecuritySettings />
		{:else if section === 'media'}
			<div class="mb-4 flex justify-end">
				<div class="cem-admin-view-toggle" role="group" aria-label="Gestion des images et galeries">
					<button
						type="button"
						class="cem-admin-view-btn {mediaView === 'images' ? 'is-active' : ''}"
						onclick={() => (mediaView = 'images')}
					>
						<Icon name="image" size={14} /> Images
					</button>
					<button
						type="button"
						class="cem-admin-view-btn {mediaView === 'galleries' ? 'is-active' : ''}"
						onclick={() => (mediaView = 'galleries')}
					>
						<Icon name="grid" size={14} /> Galeries
					</button>
				</div>
			</div>
			{#if mediaView === 'images'}
				<MediaManager />
			{:else}
				<GalleryManager />
			{/if}
		{:else if section === 'messages'}
		<div class="grid gap-3 sm:grid-cols-3">
			<div class="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-amber-800">Non lus</p>
				<p class="mt-2 text-2xl font-semibold text-amber-900" style="font-size:1.6rem;line-height:1.2">
					{messageStats.new}
				</p>
				<p class="mt-1 text-xs text-amber-800/80">conversations avec des messages non lus</p>
			</div>
			<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">Lus</p>
				<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">
					{messageStats.treated}
				</p>
				<p class="mt-1 text-xs text-emerald-800/80">conversations à jour</p>
			</div>
			<div class="rounded-2xl border border-black/10 bg-white p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Fils</p>
				<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
					{messageStats.total}
				</p>
				<p class="mt-1 text-xs text-black-500">formulaires et boîte contact@</p>
			</div>
		</div>

		<div class="mt-6 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
			<div class="flex flex-1 flex-wrap items-center gap-2">
				<div class="relative min-w-[200px] flex-1">
					<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
						<Icon name="search" size={15} />
					</span>
					<input
						type="search"
						placeholder="Rechercher (nom, e-mail, objet, message…)"
						class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
						bind:value={messageSearch}
					/>
				</div>
				<select
					class="rounded-full border border-black/10 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
					bind:value={messageStatusFilter}
				>
					<option value="all">Tous les statuts</option>
					<option value="unread">Non lus</option>
					<option value="read">Lus</option>
				</select>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="cem-admin-btn"
					disabled={mailSyncRunning || !data.mailboxConfigured}
					title="Importer les nouveaux e-mails reçus et envoyés dans la boîte contact@"
					onclick={syncMailboxNow}
				>
					<Icon name="rotate" size={14} />
					{mailSyncRunning ? 'Synchronisation…' : 'Synchroniser la boîte mail'}
				</button>
				<div class="cem-admin-view-toggle" role="group" aria-label="Mode d’affichage de la messagerie">
					<button
						type="button"
						class="cem-admin-view-btn {messagesView === 'mailbox' ? 'is-active' : ''}"
						onclick={() => switchMessagesView('mailbox')}
					>
						<Icon name="mail" size={14} /> Boîte mail
					</button>
					<button
						type="button"
						class="cem-admin-view-btn {messagesView === 'table' ? 'is-active' : ''}"
						onclick={() => switchMessagesView('table')}
					>
						<Icon name="columns" size={14} /> Tableau
					</button>
				</div>
			</div>
		</div>

		{#if selectedMessageIds.length > 0}
			<div class="cem-admin-bulkbar">
				<span class="cem-admin-bulk-count">{selectedMessageIds.length} sélectionné{selectedMessageIds.length > 1 ? 's' : ''}</span>
				<select bind:value={messageBulkStatus} aria-label="Statut à appliquer">
					<option value="read">Lu</option>
					<option value="unread">Non lu</option>
				</select>
				<button type="button" class="cem-admin-btn is-primary" disabled={bulkApplying} onclick={applyMessageBulkStatus}>
					Marquer
				</button>
				<button type="button" class="cem-admin-btn is-danger" disabled={bulkApplying} onclick={deleteSelectedMessages}>
					Supprimer
				</button>
				<button type="button" class="cem-admin-btn" onclick={() => (selectedMessageIds = [])}>
					Désélectionner
				</button>
			</div>
		{/if}

		<div class="mt-4">
			{#if messagesView === 'mailbox'}
				<AdminMailbox
					items={messageMailboxRows}
					bind:selectedIds={selectedMessageIds}
					bind:page={messagesPage}
					bind:pageSize={messagesPageSize}
					categoryLabel="Objet"
					emptyText="Aucune conversation à afficher."
					onopen={openMessageDetail}
					ondelete={deleteMessageRow}
				/>
			{:else}
				<AdminTabulator
					rows={messageTableRows}
					columns={messageTableColumns}
					bind:selectedIds={selectedMessageIds}
					onrowclick={openMessageDetail}
					placeholder="Aucune conversation à afficher."
				/>
			{/if}
		</div>
		{:else if section === 'creations'}
		<div class="flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
			<div class="relative min-w-[200px] flex-1">
				<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
					<Icon name="search" size={15} />
				</span>
				<input
					type="search"
					placeholder="Rechercher (e-mail, titre, description…)"
					class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
					bind:value={creationSearch}
				/>
			</div>
			<button
				type="button"
				class="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700"
				style="background-color:#2563eb;color:#fff"
				onclick={openNewCreation}
			>
				<Icon name="plus" size={14} /> Nouvelle réalisation
			</button>
		</div>

		<div class="mt-4">
			{#if filteredCreations.length === 0}
				<div class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
					<p class="text-sm font-medium text-black-700">Aucune réalisation à afficher.</p>
					<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
						Ajoutez les réalisations des élèves pour qu’elles apparaissent dans leur espace client.
					</p>
				</div>
			{:else}
				<div class="hidden overflow-hidden rounded-2xl border border-black/10 bg-white lg:block">
					<table class="w-full border-collapse text-left text-xs">
						<thead class="bg-black-50 text-[0.65rem] uppercase tracking-[0.12em] text-black-500">
							<tr>
								<th class="px-4 py-3 font-semibold">Aperçu</th>
								<th class="px-4 py-3 font-semibold">Réalisation</th>
								<th class="px-4 py-3 font-semibold">Client</th>
								<th class="px-4 py-3 font-semibold">Ajoutée le</th>
								<th class="px-4 py-3 text-right font-semibold">Actions</th>
							</tr>
						</thead>
						<tbody>
							{#each filteredCreations as item (item.id)}
								<tr class="border-t border-black/5 align-top hover:bg-black-50/50">
									<td class="px-4 py-3.5">
										{#if item.image}
											<img
												src={creationImageUrl(item)}
												alt={item.title}
												class="h-14 w-20 rounded-lg border border-black/10 object-cover"
												loading="lazy"
											/>
										{:else}
											<div class="flex h-14 w-20 items-center justify-center rounded-lg bg-black-50 text-black-400">
												<Icon name="image" size={18} />
											</div>
										{/if}
									</td>
									<td class="max-w-[300px] px-4 py-3.5">
										<p class="font-medium text-black-900">{item.title}</p>
										{#if item.description}
											<p class="mt-1 whitespace-pre-line text-[0.72rem] leading-5 text-black-600">
												{item.description}
											</p>
										{/if}
									</td>
									<td class="px-4 py-3.5 text-black-600">
										<a href={`mailto:${item.email}`} class="hover:underline">{item.email}</a>
									</td>
									<td class="whitespace-nowrap px-4 py-3.5 text-black-500">
										{item.created ? formatDateTime(item.created) : '—'}
									</td>
									<td class="whitespace-nowrap px-4 py-3.5 text-right">
										<div class="inline-flex items-center gap-1">
											<button
												type="button"
												title="Modifier"
												class="rounded-full bg-gray-100 p-2 text-gray-700 hover:bg-gray-200"
												onclick={() => openEditCreation(item)}
											>
												<Icon name="edit" size={14} />
											</button>
											<button
												type="button"
												title="Supprimer"
												class="rounded-full bg-red-50 p-2 text-red-700 hover:bg-red-100 disabled:opacity-40"
												disabled={creationDeletingId === item.id}
												onclick={() => removeCreation(item)}
											>
												<Icon name="trash" size={14} />
											</button>
										</div>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>

				<div class="grid gap-3 lg:hidden">
					{#each filteredCreations as item (item.id)}
						<article class="rounded-2xl border border-black/10 bg-white p-4">
							{#if item.image}
								<img
									src={creationImageUrl(item)}
									alt={item.title}
									class="mb-3 aspect-[4/3] w-full rounded-xl object-cover"
									loading="lazy"
								/>
							{/if}
							<p class="text-sm font-semibold text-black-950">{item.title}</p>
							<p class="mt-1 text-xs text-black-500">{item.email}</p>
							{#if item.description}
								<p class="mt-2 whitespace-pre-line text-xs leading-5 text-black-600">{item.description}</p>
							{/if}
							<p class="mt-2 text-[0.65rem] text-black-400">{formatDateTime(item.created)}</p>
							<div class="mt-4 flex flex-wrap gap-2">
								<button
									type="button"
									class="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-800"
									onclick={() => openEditCreation(item)}
								>
									Modifier
								</button>
								<button
									type="button"
									class="rounded-full bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 disabled:opacity-50"
									disabled={creationDeletingId === item.id}
									onclick={() => removeCreation(item)}
								>
									Supprimer
								</button>
							</div>
						</article>
					{/each}
				</div>
			{/if}
		</div>
		{:else}
		<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
			<div class="rounded-2xl border border-black/10 bg-white p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">À venir</p>
				<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">
					{stats.upcoming}
				</p>
				<p class="mt-1 text-xs text-black-500">
					rendez-vous et bons cadeaux actifs · {stats.gifts} cadeau{stats.gifts > 1 ? 'x' : ''}
				</p>
			</div>
			<div class="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-amber-800">À confirmer</p>
				<p class="mt-2 text-2xl font-semibold text-amber-900" style="font-size:1.6rem;line-height:1.2">
					{stats.pending}
				</p>
				<p class="mt-1 text-xs text-amber-800/80">demandes reçues via le site</p>
			</div>
			<div class="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-sky-800">À encaisser</p>
				<p class="mt-2 text-2xl font-semibold text-sky-900" style="font-size:1.6rem;line-height:1.2">
					{stats.awaitingPayment}
				</p>
				<p class="mt-1 text-xs text-sky-800/80">demandes confirmées en attente de paiement</p>
			</div>
			<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
				<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">Confirmés</p>
				<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">
					{stats.confirmed}
				</p>
				<p class="mt-1 text-xs text-emerald-800/80">
					payés / confirmés à venir · {stats.today} aujourd’hui · {stats.total} au total
				</p>
			</div>
		</div>

		{#if stats.aiRefusals > 0}
			<div class="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs leading-5 text-red-900">
				<Icon name="alert" size={16} />
				<p>
					<strong>{stats.aiRefusals} refus proposé{stats.aiRefusals > 1 ? 's' : ''} par l’IA</strong>
					attend{stats.aiRefusals > 1 ? 'ent' : ''} votre validation dans la liste ci-dessous. Aucun
					e-mail de refus n’est envoyé sans votre accord.
				</p>
			</div>
		{/if}

		<div class="mt-6 flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
			<div class="flex flex-1 flex-wrap items-center gap-2">
				<div class="relative min-w-[200px] flex-1">
					<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
						<Icon name="search" size={15} />
					</span>
					<input
						type="search"
						placeholder="Rechercher (nom, e-mail, référence…)"
						class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
						bind:value={search}
					/>
				</div>
				<select
					class="rounded-full border border-black/10 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
					bind:value={statusFilter}
				>
					<option value="all">Tous les statuts</option>
					<option value="pending">En attente</option>
					<option value="awaiting_payment">En attente de paiement</option>
					<option value="confirmed">Confirmé</option>
					<option value="reschedule">Autre date à choisir</option>
					<option value="completed">Terminé</option>
					<option value="cancelled">Annulé</option>
				</select>
				<select
					class="rounded-full border border-black/10 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
					bind:value={periodFilter}
				>
					<option value="upcoming">À venir</option>
					<option value="today">Aujourd’hui</option>
					<option value="past">Passés</option>
					<option value="all">Toutes les dates</option>
				</select>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-medium text-violet-700 ring-1 ring-violet-200 transition hover:bg-violet-50 disabled:opacity-60"
					disabled={aiBatchRunning}
					onclick={analyzePendingWithAi}
				>
					<Icon name="sparkles" size={14} />
					{aiBatchRunning ? 'Analyse en cours…' : 'Analyser les demandes en attente'}
				</button>
				<button
					type="button"
					class="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700"
					style="background-color:#2563eb;color:#fff"
					onclick={() => openNew()}
				>
					<Icon name="plus" size={14} /> Nouveau rendez-vous
				</button>
				<div class="cem-admin-view-toggle" role="group" aria-label="Mode d’affichage des rendez-vous">
					<button
						type="button"
						class="cem-admin-view-btn {appointmentsView === 'mailbox' ? 'is-active' : ''}"
						onclick={() => switchAppointmentsView('mailbox')}
					>
						<Icon name="mail" size={14} /> Boîte mail
					</button>
					<button
						type="button"
						class="cem-admin-view-btn {appointmentsView === 'table' ? 'is-active' : ''}"
						onclick={() => switchAppointmentsView('table')}
					>
						<Icon name="columns" size={14} /> Tableau
					</button>
				</div>
			</div>
		</div>

		{#if selectedAppointmentIds.length > 0}
			<div class="cem-admin-bulkbar">
				<span class="cem-admin-bulk-count">
					{selectedAppointmentIds.length} sélectionné{selectedAppointmentIds.length > 1 ? 's' : ''}
				</span>
				<select bind:value={appointmentBulkStatus} aria-label="Statut à appliquer">
					<option value="pending">En attente</option>
					<option value="awaiting_payment">En attente de paiement</option>
					<option value="confirmed">Confirmé</option>
					<option value="reschedule">Autre date à choisir</option>
					<option value="completed">Terminé</option>
					<option value="cancelled">Annulé</option>
				</select>
				<button type="button" class="cem-admin-btn is-primary" disabled={bulkApplying} onclick={applyAppointmentBulkStatus}>
					Modifier le statut
				</button>
				<button type="button" class="cem-admin-btn is-danger" disabled={bulkApplying} onclick={deleteSelectedAppointments}>
					Supprimer
				</button>
				<button type="button" class="cem-admin-btn" onclick={() => (selectedAppointmentIds = [])}>
					Désélectionner
				</button>
			</div>
		{/if}

		<div class="mt-4">
			{#if appointmentsView === 'mailbox'}
				<AdminMailbox
					items={appointmentMailboxRows}
					bind:selectedIds={selectedAppointmentIds}
					bind:page={appointmentsPage}
					bind:pageSize={appointmentsPageSize}
					categoryLabel="Cours"
					emptyText="Aucun rendez-vous ? afficher."
					onopen={openAppointmentDetail}
					ondelete={deleteAppointmentRow}
				/>
			{:else}
				<AdminTabulator
					rows={appointmentTableRows}
					columns={appointmentTableColumns}
					bind:selectedIds={selectedAppointmentIds}
					onrowclick={openAppointmentDetail}
					placeholder="Aucun rendez-vous ? afficher."
				/>
			{/if}
		</div>
		{/if}
			</main>
		</div>
	</div>

{#if modalOpen}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						Gestion des rendez-vous
					</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						{form.id ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous'}
					</h2>
				</div>
				<button
					type="button"
					class="rounded-full p-2 text-black-500 hover:bg-black/5"
					onclick={() => (modalOpen = false)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>

			<form class="max-h-[75vh] overflow-y-auto p-5" onsubmit={save}>
				<div class="grid gap-4 sm:grid-cols-2">
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Nom *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.name}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Prénom *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.firstname}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">E-mail *</span>
						<input
							type="email"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.email}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Téléphone *</span>
						<input
							type="tel"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.phone}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Cours</span>
						<select
							class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							value={form.course}
							onchange={(event) => {
								form.course = event.currentTarget.value;
								const list = getSlotsForCourse(catalog, form.course);
								if (!list.some((item) => item.id === form.slot)) {
									form.slot = list[0]?.id || '';
								}
							}}
						>
							{#each formCourseOptions as item (item)}
								<option value={item}>{item}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Nombre de personnes</span>
						<input
							type="number"
							min="1"
							max="50"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.participants}
						/>
					</label>
					<label class="flex items-center gap-2 rounded-xl border border-black/10 bg-amber-50/60 px-3 py-2.5 text-xs font-medium text-black-800 sm:col-span-2">
						<input type="checkbox" class="h-4 w-4 accent-amber-600" bind:checked={form.gift} />
						<span>C’est un bon cadeau (destinataire à renseigner, sans date ni créneau)</span>
					</label>
					{#if form.gift}
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Nom du destinataire *</span>
							<input
								type="text"
								required
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={form.recipient_name}
							/>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Prénom du destinataire *</span>
							<input
								type="text"
								required
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={form.recipient_firstname}
							/>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">E-mail du destinataire *</span>
							<input
								type="email"
								required
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={form.recipient_email}
							/>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Téléphone du destinataire *</span>
							<input
								type="tel"
								required
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={form.recipient_phone}
							/>
						</label>
						<label class="flex items-center gap-2 text-xs font-medium text-black-700 sm:col-span-2">
							<input
								type="checkbox"
								class="h-4 w-4 accent-emerald-600"
								bind:checked={form.notify_recipient}
							/>
							Informer le destinataire par e-mail
						</label>
						{#if form.notify_recipient}
							<label class="block sm:col-span-2">
								<span class="mb-1 block text-xs font-medium text-black-700">
									Date d’envoi de l’information
								</span>
								<input
									type="date"
									required
									min={today}
									class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
									bind:value={form.recipient_notify_date}
								/>
							</label>
						{/if}
					{:else}
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Date *</span>
							<input
								type="date"
								required
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={form.date}
							/>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Créneau *</span>
							<select
								class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={form.slot}
							>
								{#each formSlotOptions as item (item.id)}
									<option value={item.id}>{item.label}</option>
								{/each}
							</select>
						</label>
					{/if}
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Statut</span>
						<select
							class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.status}
						>
							<option value="pending">En attente</option>
							<option value="awaiting_payment">En attente de paiement</option>
							<option value="confirmed">Confirmé (payé / manuel)</option>
							<option value="reschedule">Autre date à choisir</option>
							<option value="completed">Terminé</option>
							<option value="cancelled">Annulé</option>
						</select>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Message du participant</span>
						<textarea
							rows="3"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={form.message}
						></textarea>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Notes internes</span>
						<textarea
							rows="3"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Notes visibles uniquement dans l’administration"
							bind:value={form.admin_notes}
						></textarea>
					</label>
				</div>

				<div class="mt-5 flex justify-end gap-2">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						onclick={() => (modalOpen = false)}
					>
						Annuler
					</button>
					<button
						type="submit"
						disabled={saving}
						class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
					>
						{saving ? 'Enregistrement…' : form.id ? 'Enregistrer' : 'Créer le rendez-vous'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

{#if creationModalOpen}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						Espace client / élèves
					</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						{creationForm.id ? 'Modifier la réalisation' : 'Nouvelle réalisation'}
					</h2>
				</div>
				<button
					type="button"
					class="rounded-full p-2 text-black-500 hover:bg-black/5"
					onclick={() => (creationModalOpen = false)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>

			<form class="max-h-[75vh] overflow-y-auto p-5" onsubmit={saveCreation}>
				<div class="grid gap-4 sm:grid-cols-2">
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">E-mail du client *</span>
						<input
							type="email"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="client@exemple.fr"
							bind:value={creationForm.email}
						/>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Titre *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Ex : Premier motif en mosaïque"
							bind:value={creationForm.title}
						/>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Description</span>
						<textarea
							rows="3"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Quelques mots sur la réalisation"
							bind:value={creationForm.description}
						></textarea>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Image</span>
						<input
							bind:this={creationFileInput}
							type="file"
							accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
							class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs outline-none file:mr-3 file:rounded-full file:border-0 file:bg-gray-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-gray-800"
							onchange={onCreationFile}
						/>
						{#if creationForm.previewUrl}
							<img
								src={creationForm.previewUrl}
								alt="Aperçu de la réalisation"
								class="mt-3 max-h-52 w-auto rounded-xl border border-black/10 object-contain"
							/>
						{/if}
					</label>
				</div>

				<div class="mt-5 flex justify-end gap-2">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						onclick={() => (creationModalOpen = false)}
					>
						Annuler
					</button>
					<button
						type="submit"
						disabled={creationSaving}
						class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
					>
						{creationSaving ? 'Enregistrement…' : creationForm.id ? 'Enregistrer' : 'Ajouter la réalisation'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

</div>
