<script>
	import { onMount } from 'svelte';
	import Icon from '$lib/components/ui/AdminIcon.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { formatDateTime, formatPrice } from '$lib/utils.js';
	import { getUiPreference, setUiPreference } from '$lib/ui/preferences.js';
	import { ORDER_FULFILLMENT_OPTIONS, orderFulfillmentLabel } from '$lib/shop/order-status.js';

	let { stripeReady = false, onupdate = null } = $props();

	let products = $state([]);
	let orders = $state([]);
	let media = $state([]);
	let mediaSearch = $state('');
	let mediaFileInput = $state(null);
	let galleryFileInput = $state(null);
	let uploadingImage = $state(false);
	let uploadingGallery = $state(false);
	let loading = $state(true);
	let view = $state('products');
	let preferencesReady = $state(false);
	let search = $state('');
	let editing = $state(null);
	let orderEditing = $state(null);
	let saving = $state(false);
	let orderSaving = $state(false);
	let deletingId = $state('');

	const filteredProducts = $derived.by(() => {
		const query = search.trim().toLowerCase();
		if (!query) return products;
		return products.filter((item) =>
			[item.title, item.slug, item.description, item.stripe_product_id, item.stripe_price_id]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	const filteredOrders = $derived.by(() => {
		const query = search.trim().toLowerCase();
		if (!query) return orders;
		return orders.filter((item) =>
			[item.reference, item.email, item.customer_name, item.stripe_session_id]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	const filteredMedia = $derived.by(() => {
		const query = mediaSearch.trim().toLowerCase();
		if (!query) return media;
		return media.filter((item) =>
			[item.name, item.alt, item.caption, item.folder, item.file]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	const stats = $derived.by(() => {
		const paid = orders.filter((order) => order.status === 'paid');
		const active = products.filter((product) => product.active !== false);
		return {
			products: products.length,
			active: active.length,
			orders: orders.length,
			paidOrders: paid.length,
			revenue: paid.reduce((sum, order) => sum + Number(order.amount_cents || 0), 0)
		};
	});

	onMount(() => {
		const savedView = getUiPreference('shop.view', 'products');
		if (savedView === 'products' || savedView === 'orders') view = savedView;
		preferencesReady = true;
		load();
	});

	$effect(() => {
		if (!preferencesReady) return;
		setUiPreference('shop.view', view);
	});

	function toEuro(cents) {
		return (Math.max(0, Number(cents) || 0) / 100).toFixed(2);
	}

	function parsePrice(value) {
		const normalized = String(value ?? '').trim().replace(',', '.');
		const amount = Number(normalized);
		if (!Number.isFinite(amount) || amount <= 0 || amount > 10000) return null;
		return Math.round(amount * 100);
	}

	async function load() {
		loading = true;
		try {
			const res = await fetch('/api/admin/shop/products');
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Produits indisponibles.');
			products = data.products || [];
			const [ordersRes, mediaRes] = await Promise.all([
				fetch('/api/admin/shop/orders'),
				fetch('/api/admin/media').catch(() => null)
			]);
			const ordersData = await ordersRes.json().catch(() => null);
			if (ordersRes.ok) orders = ordersData.orders || [];
			if (mediaRes?.ok) {
				const mediaData = await mediaRes.json().catch(() => null);
				media = mediaData?.items || [];
			}
		} catch (error) {
			notify.error(error.message);
		} finally {
			loading = false;
		}
	}

	function mediaUrl(item) {
		if (!item) return '';
		if (item.url) return item.url;
		if (item.file) {
			const collection = item.collectionId || item.collectionName || 'media';
			return `/pb/api/files/${collection}/${item.id}/${item.file}`;
		}
		return '';
	}

	function selectMedia(item) {
		if (!editing) return;
		const url = mediaUrl(item);
		if (!url) return;
		editing.image_url = url;
		if (Array.isArray(editing.images)) {
			editing.images = editing.images.filter((image) => image !== url);
		}
	}

	function addGalleryImage(url) {
		if (!editing || !url) return;
		if (editing.image_url === url) return;
		if (!Array.isArray(editing.images)) editing.images = [];
		if (editing.images.includes(url)) {
			notify.info('Cette image est déjà dans les autres images du produit.');
			return;
		}
		editing.images = [...editing.images, url];
	}

	function removeGalleryImage(index) {
		if (!editing || !Array.isArray(editing.images)) return;
		editing.images = editing.images.filter((_, itemIndex) => itemIndex !== index);
	}

	function moveGalleryImage(index, direction) {
		if (!editing || !Array.isArray(editing.images)) return;
		const target = index + direction;
		if (target < 0 || target >= editing.images.length) return;
		const next = [...editing.images];
		[next[index], next[target]] = [next[target], next[index]];
		editing.images = next;
	}

	function selectMediaFromInput() {
		mediaFileInput?.click();
	}

	function selectGalleryFromInput() {
		galleryFileInput?.click();
	}

	async function uploadMediaFile(file) {
		const form = new FormData();
		form.append('file', file, file.name);
		form.append('name', file.name);
		form.append(
			'alt',
			file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ')
		);
		form.append('folder', 'boutique');
		const res = await fetch('/api/admin/media', { method: 'POST', body: form });
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message || 'Téléversement impossible.');
		return data?.record || null;
	}

	async function onMediaFileChange(event) {
		const file = event.currentTarget.files?.[0];
		if (!file || !editing) return;
		if (!file.type.startsWith('image/')) {
			notify.error('Seules les images sont acceptées.');
			if (mediaFileInput) mediaFileInput.value = '';
			return;
		}
		uploadingImage = true;
		try {
			const record = await uploadMediaFile(file);
			if (record?.id) {
				media = [record, ...media.filter((item) => item.id !== record.id)];
				const url = mediaUrl(record);
				if (url) {
					editing.image_url = url;
					if (Array.isArray(editing.images)) {
						editing.images = editing.images.filter((image) => image !== url);
					}
				}
			}
			notify.success('Image ajoutée à la collection « boutique » et sélectionnée.');
		} catch (error) {
			notify.error(error.message);
		} finally {
			uploadingImage = false;
			if (mediaFileInput) mediaFileInput.value = '';
		}
	}

	async function onGalleryFilesChange(event) {
		const files = Array.from(event.currentTarget.files || []);
		if (!files.length || !editing) return;
		const images = files.filter((file) => file.type.startsWith('image/'));
		if (!images.length) {
			notify.error('Seules les images sont acceptées.');
			if (galleryFileInput) galleryFileInput.value = '';
			return;
		}
		uploadingGallery = true;
		try {
			const urls = [];
			for (const file of images) {
				const record = await uploadMediaFile(file);
				if (!record?.id) continue;
				media = [record, ...media.filter((item) => item.id !== record.id)];
				const url = mediaUrl(record);
				if (url) urls.push(url);
			}
			if (!urls.length) throw new Error('Téléversement impossible.');
			let added = 0;
			if (!editing.image_url) {
				editing.image_url = urls.shift();
				added += 1;
			}
			const current = Array.isArray(editing.images) ? editing.images : [];
			const extra = urls.filter((url) => url !== editing.image_url && !current.includes(url));
			editing.images = [...current, ...extra];
			added += extra.length;
			notify.success(`${added} image(s) ajoutée(s) au produit.`);
		} catch (error) {
			notify.error(error.message);
		} finally {
			uploadingGallery = false;
			if (galleryFileInput) galleryFileInput.value = '';
		}
	}

	function openNew() {
		mediaSearch = '';
		editing = {
			id: null,
			title: '',
			slug: '',
			description: '',
			price: '',
			image_url: '',
			images: [],
			hover_slideshow: false,
			active: true,
			sort_order: 0
		};
	}

	function openEdit(product) {
		mediaSearch = '';
		const mainImage = String(product.image_url || '');
		editing = {
			id: product.id,
			title: product.title || '',
			slug: product.slug || '',
			description: product.description || '',
			price: toEuro(product.price_cents),
			image_url: mainImage,
			images: (Array.isArray(product.images) ? product.images : []).filter(
				(url) => url && url !== mainImage
			),
			hover_slideshow: Boolean(product.hover_slideshow),
			active: product.active !== false,
			sort_order: Number(product.sort_order) || 0
		};
	}

	async function saveProduct(event) {
		event.preventDefault();
		if (!editing || saving) return;
		const priceCents = parsePrice(editing.price);
		if (!editing.title.trim()) {
			notify.error('Le titre du produit est obligatoire.');
			return;
		}
		if (!priceCents) {
			notify.error('Indiquez un prix valide entre 1 € et 10 000 €.');
			return;
		}
		saving = true;
		try {
			const mainImage = editing.image_url.trim();
			const payload = {
				title: editing.title.trim(),
				slug: editing.slug.trim(),
				description: editing.description.trim(),
				price_cents: priceCents,
				image_url: mainImage,
				images: (Array.isArray(editing.images) ? editing.images : []).filter(
					(url) => url && url !== mainImage
				),
				hover_slideshow: Boolean(editing.hover_slideshow),
				active: Boolean(editing.active),
				sort_order: Number(editing.sort_order) || 0
			};
			const res = await fetch(
				editing.id ? `/api/admin/shop/products/${editing.id}` : '/api/admin/shop/products',
				{
					method: editing.id ? 'PATCH' : 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(payload)
				}
			);
			const result = await res.json().catch(() => null);
			if (!res.ok) throw new Error(result?.message || 'Enregistrement impossible.');
			const sync = result?.stripeSync;
			if (sync && !sync.ok && !sync.skipped) {
				notify.warning(`Produit enregistré, mais synchronisation Stripe impossible : ${sync.error || 'erreur inconnue'}`);
			} else if (sync?.skipped) {
				notify.success('Produit enregistré (Stripe non configuré).');
			} else {
				notify.success(editing.id ? 'Produit et tarif Stripe mis à jour.' : 'Produit créé et synchronisé avec Stripe.');
			}
			editing = null;
			await load();
			onupdate?.();
		} catch (error) {
			notify.error(error.message);
		} finally {
			saving = false;
		}
	}

	async function removeProduct(product) {
		if (!confirm(`Supprimer le produit « ${product.title} » ? Il sera archivé dans Stripe et retiré de la boutique.`)) {
			return;
		}
		deletingId = product.id;
		try {
			const res = await fetch(`/api/admin/shop/products/${product.id}`, { method: 'DELETE' });
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Suppression impossible.');
			products = products.filter((item) => item.id !== product.id);
			notify.success('Produit supprimé.');
			onupdate?.();
		} catch (error) {
			notify.error(error.message);
		} finally {
			deletingId = '';
		}
	}

	function orderStatusStyle(status) {
		if (status === 'paid') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
		if (status === 'cancelled') return 'border-red-200 bg-red-50 text-red-700';
		if (status === 'refunded') return 'border-orange-200 bg-orange-50 text-orange-800';
		return 'border-amber-200 bg-amber-50 text-amber-800';
	}

	function orderStatusLabel(status) {
		return (
			{ pending: 'En attente', paid: 'Payée', cancelled: 'Annulée', refunded: 'Remboursée' }[status] ||
			status ||
			'—'
		);
	}

	function openOrder(order) {
		orderEditing = {
			id: order.id,
			reference: order.reference || '',
			fulfillment_status: order.fulfillment_status || 'pending',
			tracking_number: order.tracking_number || '',
			tracking_url: order.tracking_url || ''
		};
	}

	async function saveOrder(event) {
		event?.preventDefault?.();
		if (!orderEditing || orderSaving) return;
		orderSaving = true;
		try {
			const res = await fetch('/api/admin/shop/orders', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(orderEditing)
			});
			const payload = await res.json().catch(() => null);
			if (!res.ok) throw new Error(payload?.message || 'Enregistrement impossible.');
			if (payload?.order) {
				orders = orders.map((item) => (item.id === payload.order.id ? payload.order : item));
			} else {
				await load();
			}
			notify.success('Suivi de la commande mis à jour.');
			orderEditing = null;
			onupdate?.();
		} catch (error) {
			notify.error(error?.message || 'Enregistrement impossible.');
		} finally {
			orderSaving = false;
		}
	}
</script>

<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Produits</p>
		<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{stats.products}</p>
		<p class="mt-1 text-xs text-black-500">{stats.active} actif{stats.active > 1 ? 's' : ''} dans la boutique</p>
	</div>
	<div class="rounded-2xl border border-black/10 bg-white p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Commandes</p>
		<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{stats.orders}</p>
		<p class="mt-1 text-xs text-black-500">{stats.paidOrders} payée{stats.paidOrders > 1 ? 's' : ''}</p>
	</div>
	<div class="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-emerald-800">Chiffre d’affaires boutique</p>
		<p class="mt-2 text-2xl font-semibold text-emerald-900" style="font-size:1.6rem;line-height:1.2">{formatPrice(stats.revenue, 'eur')}</p>
		<p class="mt-1 text-xs text-emerald-800/80">commandes payées</p>
	</div>
	<div class="rounded-2xl border {stripeReady ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/60'} p-4">
		<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] {stripeReady ? 'text-emerald-800' : 'text-amber-800'}">Stripe</p>
		<p class="mt-2 text-sm font-semibold {stripeReady ? 'text-emerald-900' : 'text-amber-900'}">
			{stripeReady ? 'Connecté' : 'Non configuré'}
		</p>
		<p class="mt-1 text-xs {stripeReady ? 'text-emerald-800/80' : 'text-amber-800/80'}">
			{stripeReady ? 'Produits et tarifs synchronisés' : 'produits enregistrés localement uniquement'}
		</p>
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
				placeholder={view === 'products' ? 'Rechercher un produit…' : 'Rechercher une commande…'}
				class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
				bind:value={search}
			/>
		</div>
		<div class="cem-admin-view-toggle" role="group" aria-label="Vue boutique">
			<button type="button" class="cem-admin-view-btn {view === 'products' ? 'is-active' : ''}" onclick={() => (view = 'products')}>
				<Icon name="cart" size={14} /> Produits
			</button>
			<button type="button" class="cem-admin-view-btn {view === 'orders' ? 'is-active' : ''}" onclick={() => (view = 'orders')}>
				<Icon name="receipt" size={14} /> Commandes
			</button>
		</div>
	</div>
	<button
		type="button"
		class="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700"
		style="background-color:#2563eb;color:#fff"
		onclick={openNew}
	>
		<Icon name="plus" size={14} /> Nouveau produit
	</button>
</div>

{#if loading}
	<p class="mt-6 text-center text-xs text-black-500">Chargement de la boutique…</p>
{:else if view === 'products'}
	{#if filteredProducts.length === 0}
		<div class="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
			<p class="text-sm font-medium text-black-700">Aucun produit à afficher.</p>
			<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
				Créez un premier produit : il sera ajouté à la boutique et synchronisé avec Stripe.
			</p>
		</div>
	{:else}
		<div class="mt-4 hidden overflow-hidden rounded-2xl border border-black/10 bg-white lg:block">
			<table class="w-full border-collapse text-left text-xs">
				<thead class="bg-black-50 text-[0.65rem] uppercase tracking-[0.12em] text-black-500">
					<tr>
						<th class="px-4 py-3 font-semibold">Aperçu</th>
						<th class="px-4 py-3 font-semibold">Produit</th>
						<th class="px-4 py-3 font-semibold">Prix</th>
						<th class="px-4 py-3 font-semibold">Statut</th>
						<th class="px-4 py-3 font-semibold">Stripe</th>
						<th class="px-4 py-3 text-right font-semibold">Actions</th>
					</tr>
				</thead>
				<tbody>
					{#each filteredProducts as product (product.id)}
						<tr class="border-t border-black/5 align-top hover:bg-black-50/50">
							<td class="px-4 py-3.5">
								{#if product.image_url}
									<img src={product.image_url} alt={product.title} class="h-14 w-20 rounded-lg border border-black/10 object-cover" loading="lazy" />
								{:else}
									<div class="flex h-14 w-20 items-center justify-center rounded-lg bg-black-50 text-black-400">
										<Icon name="image" size={18} />
									</div>
								{/if}
							</td>
							<td class="max-w-[320px] px-4 py-3.5">
								<p class="font-medium text-black-900">{product.title}</p>
								<p class="mt-0.5 text-[0.68rem] text-black-500">/{product.slug}</p>
								{#if product.description}
									<p class="mt-1 whitespace-pre-line text-[0.72rem] leading-5 text-black-600">{product.description}</p>
								{/if}
							</td>
							<td class="whitespace-nowrap px-4 py-3.5 font-medium text-black-900">
								{formatPrice(product.price_cents, product.currency || 'eur')}
							</td>
							<td class="px-4 py-3.5">
								<span class="cem-admin-pill {product.active !== false ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-gray-200 bg-gray-100 text-gray-600'}">
									{product.active !== false ? 'Actif' : 'Inactif'}
								</span>
							</td>
							<td class="px-4 py-3.5 text-[0.68rem] text-black-500">
								{#if product.stripe_product_id}
									<p class="text-emerald-700">Synchronisé</p>
									<p class="mt-0.5 font-mono text-[0.62rem]">{product.stripe_product_id}</p>
									{#if product.stripe_price_id}
										<p class="font-mono text-[0.62rem]">{product.stripe_price_id}</p>
									{/if}
								{:else}
									<span class="text-amber-700">Non synchronisé</span>
								{/if}
							</td>
							<td class="whitespace-nowrap px-4 py-3.5 text-right">
								<div class="inline-flex items-center gap-1">
									<button
										type="button"
										title="Modifier"
										class="rounded-full bg-gray-100 p-2 text-gray-700 hover:bg-gray-200"
										onclick={() => openEdit(product)}
									>
										<Icon name="edit" size={14} />
									</button>
									<button
										type="button"
										title="Supprimer"
										class="rounded-full bg-red-50 p-2 text-red-700 hover:bg-red-100 disabled:opacity-40"
										disabled={deletingId === product.id}
										onclick={() => removeProduct(product)}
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
		<div class="mt-4 grid gap-3 lg:hidden">
			{#each filteredProducts as product (product.id)}
				<article class="rounded-2xl border border-black/10 bg-white p-4">
					{#if product.image_url}
						<img src={product.image_url} alt={product.title} class="mb-3 aspect-[4/3] w-full rounded-xl object-cover" loading="lazy" />
					{/if}
					<div class="flex items-start justify-between gap-2">
						<div>
							<p class="text-sm font-semibold text-black-950">{product.title}</p>
							<p class="mt-0.5 text-xs text-black-500">/{product.slug}</p>
						</div>
						<span class="cem-admin-pill {product.active !== false ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-gray-200 bg-gray-100 text-gray-600'}">
							{product.active !== false ? 'Actif' : 'Inactif'}
						</span>
					</div>
					<p class="mt-2 text-sm font-medium text-black-900">{formatPrice(product.price_cents, product.currency || 'eur')}</p>
					{#if product.description}
						<p class="mt-2 whitespace-pre-line text-xs leading-5 text-black-600">{product.description}</p>
					{/if}
					<p class="mt-2 text-[0.65rem] text-black-500">
						{product.stripe_product_id ? `Stripe : ${product.stripe_product_id}` : 'Non synchronisé avec Stripe'}
					</p>
					<div class="mt-3 flex flex-wrap gap-2">
						<button type="button" class="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-800" onclick={() => openEdit(product)}>
							Modifier
						</button>
						<button
							type="button"
							class="rounded-full bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 disabled:opacity-50"
							disabled={deletingId === product.id}
							onclick={() => removeProduct(product)}
						>
							Supprimer
						</button>
					</div>
				</article>
			{/each}
		</div>
	{/if}
{:else}
	{#if filteredOrders.length === 0}
		<div class="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-14 text-center">
			<p class="text-sm font-medium text-black-700">Aucune commande pour le moment.</p>
			<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
				Les commandes payées par Stripe apparaîtront ici automatiquement.
			</p>
		</div>
	{:else}
		<div class="mt-4 hidden overflow-hidden rounded-2xl border border-black/10 bg-white lg:block">
			<table class="w-full border-collapse text-left text-xs">
				<thead class="bg-black-50 text-[0.65rem] uppercase tracking-[0.12em] text-black-500">
					<tr>
						<th class="px-4 py-3 font-semibold">Référence</th>
						<th class="px-4 py-3 font-semibold">Cliente / client</th>
						<th class="px-4 py-3 font-semibold">Articles</th>
						<th class="px-4 py-3 font-semibold">Total</th>
						<th class="px-4 py-3 font-semibold">Statut</th>
						<th class="px-4 py-3 font-semibold">Suivi</th>
						<th class="px-4 py-3 font-semibold">Date</th>
						<th class="px-4 py-3 text-right font-semibold">Actions</th>
					</tr>
				</thead>
				<tbody>
					{#each filteredOrders as order (order.id)}
						<tr class="border-t border-black/5 align-top hover:bg-black-50/50">
							<td class="px-4 py-3.5 font-medium text-black-900">{order.reference || '—'}</td>
							<td class="px-4 py-3.5 text-black-600">
								<p>{order.customer_name || '—'}</p>
								<p class="text-[0.68rem] text-black-500">{order.email || '—'}</p>
								{#if order.delivery?.address_line1}
									<p class="mt-1 text-[0.65rem] leading-4 text-black-500">
										{order.delivery.address_line1}{#if order.delivery.address_line2}, {order.delivery.address_line2}{/if}<br />
										{order.delivery.postal_code} {order.delivery.city}
									</p>
								{/if}
							</td>
							<td class="max-w-[280px] px-4 py-3.5 text-[0.72rem] leading-5 text-black-600">
								{(order.items || []).map((item) => `${item.quantity} × ${item.title}`).join(', ') || '—'}
							</td>
							<td class="whitespace-nowrap px-4 py-3.5 font-medium text-black-900">
								{formatPrice(order.amount_cents, order.currency || 'eur')}
							</td>
							<td class="px-4 py-3.5">
								<span class="cem-admin-pill {orderStatusStyle(order.status)}">{orderStatusLabel(order.status)}</span>
							</td>
							<td class="px-4 py-3.5 text-black-600">
								<span class="cem-admin-pill border-sky-200 bg-sky-50 text-sky-800">
									{orderFulfillmentLabel(order.fulfillment_status)}
								</span>
								{#if order.tracking_number}
									<p class="mt-1 text-[0.65rem] text-black-500">Suivi : {order.tracking_number}</p>
								{/if}
							</td>
							<td class="whitespace-nowrap px-4 py-3.5 text-black-500">
								{order.created ? formatDateTime(order.created) : '—'}
							</td>
							<td class="whitespace-nowrap px-4 py-3.5 text-right">
								<button
									type="button"
									class="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-800 hover:bg-gray-200"
									onclick={() => openOrder(order)}
								>
									Suivi
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<div class="mt-4 grid gap-3 lg:hidden">
			{#each filteredOrders as order (order.id)}
				<article class="rounded-2xl border border-black/10 bg-white p-4">
					<div class="flex items-start justify-between gap-2">
						<div>
							<p class="text-sm font-semibold text-black-950">{order.reference || '—'}</p>
							<p class="mt-0.5 text-xs text-black-500">{order.email || '—'}</p>
						</div>
						<span class="cem-admin-pill {orderStatusStyle(order.status)}">{orderStatusLabel(order.status)}</span>
					</div>
					<p class="mt-2 text-xs text-black-600">
						{(order.items || []).map((item) => `${item.quantity} × ${item.title}`).join(', ') || '—'}
					</p>
					<p class="mt-2 text-sm font-medium text-black-900">{formatPrice(order.amount_cents, order.currency || 'eur')}</p>
					<div class="mt-2 flex flex-wrap items-center gap-2">
						<span class="cem-admin-pill border-sky-200 bg-sky-50 text-sky-800">
							{orderFulfillmentLabel(order.fulfillment_status)}
						</span>
						{#if order.tracking_number}
							<span class="text-[0.65rem] text-black-500">Suivi : {order.tracking_number}</span>
						{/if}
					</div>
					<p class="mt-1 text-[0.65rem] text-black-400">{order.created ? formatDateTime(order.created) : '—'}</p>
					<div class="mt-3">
						<button
							type="button"
							class="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-800"
							onclick={() => openOrder(order)}
						>
							Modifier le suivi
						</button>
					</div>
				</article>
			{/each}
		</div>
	{/if}
{/if}

{#if orderEditing}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-lg rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">Boutique — commande</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						Suivi {orderEditing.reference}
					</h2>
				</div>
				<button type="button" class="cem-modal-close rounded-full p-2" aria-label="Fermer" onclick={() => (orderEditing = null)}>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="p-5" onsubmit={saveOrder}>
				<div class="grid gap-4">
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Statut de préparation / livraison</span>
						<select
							class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={orderEditing.fulfillment_status}
						>
							{#each ORDER_FULFILLMENT_OPTIONS as [value, label]}
								<option {value}>{label}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Numéro de suivi</span>
						<input
							type="text"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Ex. 6A123456789"
							bind:value={orderEditing.tracking_number}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Lien de suivi (transporteur)</span>
						<input
							type="url"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="https://…"
							bind:value={orderEditing.tracking_url}
						/>
					</label>
				</div>
				<div class="mt-5 flex justify-end gap-2">
					<button type="button" class="cem-admin-btn" onclick={() => (orderEditing = null)}>Annuler</button>
					<button type="submit" class="cem-admin-btn is-primary" disabled={orderSaving}>
						{orderSaving ? 'Enregistrement…' : 'Enregistrer le suivi'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

{#if editing}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-2xl rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">Boutique</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						{editing.id ? 'Modifier le produit' : 'Nouveau produit'}
					</h2>
				</div>
				<button type="button" class="cem-modal-close rounded-full p-2" aria-label="Fermer" onclick={() => (editing = null)}>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="max-h-[78vh] overflow-y-auto p-5" onsubmit={saveProduct}>
				<div class="grid gap-4 sm:grid-cols-2">
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Titre du produit *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={editing.title}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Identifiant URL (slug)</span>
						<input
							type="text"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Généré depuis le titre si vide"
							bind:value={editing.slug}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Prix (€) *</span>
						<input
							type="text"
							inputmode="decimal"
							required
							placeholder="25,00"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={editing.price}
						/>
					</label>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">Description</span>
						<textarea
							rows="4"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={editing.description}
						></textarea>
					</label>
					<div class="block sm:col-span-2">
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div>
								<p class="text-xs font-medium text-black-700">Image principale du produit</p>
								<p class="mt-0.5 text-[0.68rem] text-black-500">
									Cliquez sur une image de la médiathèque pour la définir comme image principale, ou
									téléversez-en une (ajoutée automatiquement à la collection « boutique »). Le bouton
									+ ajoute une image aux autres images du produit.
								</p>
							</div>
							<div class="flex flex-wrap items-center gap-2">
								<div class="relative min-w-[180px]">
									<span class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-black-400">
										<Icon name="search" size={13} />
									</span>
									<input
										type="search"
										placeholder="Rechercher une image…"
										class="w-full rounded-full border border-black/10 bg-white py-1.5 pl-8 pr-3 text-[0.7rem] outline-none focus:border-blue-500"
										bind:value={mediaSearch}
									/>
								</div>
								<button
									type="button"
									class="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-[0.7rem] font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
									style="background-color:#2563eb;color:#fff"
									disabled={uploadingImage}
									onclick={selectMediaFromInput}
								>
									<Icon name="upload" size={13} />
									{uploadingImage ? 'Envoi…' : 'Téléverser une image'}
								</button>
								<input
									bind:this={mediaFileInput}
									type="file"
									accept="image/*"
									class="hidden"
									onchange={onMediaFileChange}
								/>
							</div>
						</div>
						{#if filteredMedia.length === 0}
							<p class="mt-3 rounded-xl border border-dashed border-black/15 px-3 py-4 text-center text-xs text-black-500">
								{#if media.length === 0}
									Aucune image dans la médiathèque. Téléversez une image pour l’ajouter à la collection
									« boutique ».
								{:else}
									Aucune image ne correspond à cette recherche.
								{/if}
							</p>
						{:else}
							<div class="mt-3 grid max-h-64 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-5 lg:grid-cols-7">
								{#each filteredMedia as item (item.id)}
									{@const src = mediaUrl(item)}
									{@const isMain = editing.image_url === src}
									{@const isExtra = Array.isArray(editing.images) && editing.images.includes(src)}
									<div
										class="group relative overflow-hidden rounded-lg border bg-black-50 transition {isMain
											? 'border-blue-500 ring-2 ring-blue-200'
											: isExtra
												? 'border-emerald-400'
												: 'border-black/10 hover:border-blue-300'}"
									>
										<button
											type="button"
											class="block w-full text-left"
											title={item.alt || item.name || 'Choisir cette image comme image principale'}
											onclick={() => selectMedia(item)}
										>
											<div class="relative aspect-[4/3] bg-black-50">
												{#if src}
													<img src={src} alt={item.alt || item.name || ''} class="h-full w-full object-cover" loading="lazy" />
												{/if}
												{#if isMain}
													<span class="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[0.6rem] font-bold text-white">✓</span>
												{/if}
												{#if isExtra}
													<span class="absolute left-1 top-1 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[0.5rem] font-semibold uppercase tracking-wide text-white">Autre</span>
												{/if}
											</div>
											<p class="truncate px-1.5 py-1 text-[0.58rem] text-black-600">
												{item.name || item.alt || 'Image'}
											</p>
										</button>
										{#if src && !isMain}
											<button
												type="button"
												class="absolute bottom-7 right-1 flex h-5 w-5 items-center justify-center rounded-full border border-black/10 bg-white/95 text-black-700 shadow-sm transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-60"
												title={isExtra ? 'Déjà dans les autres images' : 'Ajouter aux autres images'}
												aria-label={isExtra ? 'Image déjà ajoutée' : 'Ajouter aux autres images'}
												disabled={isExtra}
												onclick={() => addGalleryImage(src)}
											>
												<Icon name={isExtra ? 'check' : 'plus'} size={12} />
											</button>
										{/if}
									</div>
								{/each}
							</div>
						{/if}
					</div>
					<label class="block sm:col-span-2">
						<span class="mb-1 block text-xs font-medium text-black-700">URL de l’image (ou image sélectionnée)</span>
						<input
							type="text"
							placeholder="/pb/api/files/media/… ou https://…"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={editing.image_url}
						/>
						<span class="mt-1 block text-[0.68rem] text-black-500">
							Choisissez une image ci-dessus, téléversez-en une ou indiquez une adresse externe.
						</span>
					</label>
					{#if editing.image_url}
						<div class="sm:col-span-2">
							<img src={editing.image_url} alt="Aperçu" class="h-32 rounded-xl border border-black/10 object-cover" />
						</div>
					{/if}
					<div class="block rounded-xl border border-black/10 bg-black-50/40 p-3 sm:col-span-2">
						<div class="flex flex-wrap items-start justify-between gap-2">
							<div>
								<p class="text-xs font-medium text-black-700">Autres images du produit</p>
								<p class="mt-0.5 text-[0.68rem] leading-5 text-black-500">
									Elles s’affichent sous l’image principale dans un petit carrousel sur la fiche
									produit et dans le visualisateur d’images. Utilisez le bouton + d’une image de la
									médiathèque ou téléversez-en plusieurs.
								</p>
							</div>
							<div>
								<button
									type="button"
									class="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-[0.7rem] font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
									style="background-color:#2563eb;color:#fff"
									disabled={uploadingGallery}
									onclick={selectGalleryFromInput}
								>
									<Icon name="upload" size={13} />
									{uploadingGallery ? 'Envoi…' : 'Ajouter des images'}
								</button>
								<input
									bind:this={galleryFileInput}
									type="file"
									accept="image/*"
									multiple
									class="hidden"
									onchange={onGalleryFilesChange}
								/>
							</div>
						</div>
						{#if !editing.images?.length}
							<p class="mt-2 rounded-lg border border-dashed border-black/15 px-3 py-3 text-center text-[0.68rem] text-black-500">
								Aucune autre image pour ce produit.
							</p>
						{:else}
							<div class="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
								{#each editing.images as url, index (url)}
									<div class="group relative overflow-hidden rounded-lg border border-black/10 bg-white">
										<img src={url} alt={`Autre image ${index + 1}`} class="aspect-[4/3] w-full object-cover" loading="lazy" />
										<div class="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-black/60 px-1 py-1">
											<button
												type="button"
												class="rounded p-1 text-white transition hover:bg-white/20 disabled:opacity-30"
												title="Déplacer avant"
												aria-label="Déplacer cette image avant"
												disabled={index === 0}
												onclick={() => moveGalleryImage(index, -1)}
											>
												<Icon name="arrow-left" size={12} />
											</button>
											<button
												type="button"
												class="rounded p-1 text-white transition hover:bg-red-500/70"
												title="Supprimer cette image"
												aria-label="Supprimer cette image"
												onclick={() => removeGalleryImage(index)}
											>
												<Icon name="trash" size={12} />
											</button>
											<button
												type="button"
												class="rounded p-1 text-white transition hover:bg-white/20 disabled:opacity-30"
												title="Déplacer après"
												aria-label="Déplacer cette image après"
												disabled={index === editing.images.length - 1}
												onclick={() => moveGalleryImage(index, 1)}
											>
												<Icon name="arrow-right" size={12} />
											</button>
										</div>
									</div>
								{/each}
							</div>
						{/if}
					</div>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Ordre d’affichage</span>
						<input
							type="number"
							min="0"
							max="9999"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={editing.sort_order}
						/>
					</label>
					<label class="flex items-center gap-2 self-end rounded-xl border border-black/10 bg-emerald-50/50 px-3 py-2.5 text-xs font-medium text-black-800">
						<input type="checkbox" class="h-4 w-4 accent-emerald-600" bind:checked={editing.active} />
						<span>Produit actif et visible dans la boutique</span>
					</label>
					<label class="flex items-start gap-2 rounded-xl border border-black/10 bg-sky-50/50 px-3 py-2.5 text-xs font-medium text-black-800 sm:col-span-2">
						<input type="checkbox" class="mt-0.5 h-4 w-4 accent-sky-600" bind:checked={editing.hover_slideshow} />
						<span>
							<span class="block">Activer le mini diaporama au survol de la miniature en boutique</span>
							<span class="mt-0.5 block text-[0.68rem] font-normal leading-5 text-black-500">
								Diaporama rapide en fondu entre l’image principale et les autres images du produit
								(nécessite au moins une autre image).
							</span>
						</span>
					</label>
				</div>
				<p class="mt-4 rounded-xl border px-3 py-2.5 text-[0.7rem] leading-5 {stripeReady
					? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
					: 'border-amber-200 bg-amber-50/70 text-amber-900'}">
					{stripeReady
						? 'À l’enregistrement, le produit et son tarif sont créés ou mis à jour dans Stripe. Un changement de prix crée un nouveau tarif et archive l’ancien.'
						: 'Stripe n’est pas configuré : le produit sera enregistré localement, sans synchronisation Stripe.'}
				</p>
				<div class="mt-5 flex justify-end gap-2">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						onclick={() => (editing = null)}
					>
						Annuler
					</button>
					<button
						type="submit"
						disabled={saving}
						class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
					>
						{saving ? 'Enregistrement…' : editing.id ? 'Enregistrer' : 'Créer le produit'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
