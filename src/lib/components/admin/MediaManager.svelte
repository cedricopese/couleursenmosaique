<script>
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import Icon from '$lib/components/ui/Icon.svelte';
	import { notify } from '$lib/ui/toast.svelte.js';
	import { live } from '$lib/live/live.svelte.js';
	import { formatDateTime } from '$lib/utils.js';
	import { normalizeAchievements } from '$lib/achievements.js';
	import {
		MAX_MEDIA_FOLDER_DEPTH,
		folderDepthMap,
		getDescendantFolderIds,
		normalizeMediaFolders
	} from '$lib/media-folders.js';

	const PER_PAGE = 24;
	const today = new Date().toISOString().slice(0, 10);

	let items = $state([]);
	let folders = $state([]);
	let galleries = $state([]);
	let achievements = $state(normalizeAchievements(null));
	let loading = $state(true);
	let uploading = $state(false);
	let uploadProgress = $state('');
	let search = $state('');
	let selectedFolder = $state('all');
	let page = $state(1);
	let fileInput = $state(null);
	let dragOver = $state(false);
	let deletingId = $state('');
	let togglingId = $state('');
	let editing = $state(null);
	let saving = $state(false);

	let selectionMode = $state(false);
	let selectedIds = $state([]);
	let bulkBusy = $state(false);
	let moveTarget = $state('galeries');

	let folderEditing = $state(null);
	let folderSaving = $state(false);

	let galleryEditing = $state(null);
	let gallerySaving = $state(false);
	let galleryMediaSearch = $state('');

	let seenMediaVersion = live.mediaVersion;

	$effect(() => {
		if (!browser) return;
		if (live.mediaVersion !== seenMediaVersion) {
			seenMediaVersion = live.mediaVersion;
			void load();
		}
	});

	onMount(load);

	const folderMap = $derived(new Map(folders.map((folder) => [folder.id, folder])));
	const folderDepths = $derived(folderDepthMap(folders));
	const folderTree = $derived.by(() => {
		const list = normalizeMediaFolders(folders);
		const children = new Map();
		for (const folder of list) {
			const parent = String(folder.parent_id || '');
			if (!children.has(parent)) children.set(parent, []);
			children.get(parent).push(folder);
		}
		const out = [];
		const visit = (parentId, depth) => {
			for (const folder of children.get(parentId) || []) {
				out.push({ folder, depth });
				visit(folder.id, depth + 1);
			}
		};
		visit('', 0);
		return out;
	});

	const selectedIdSet = $derived(new Set(selectedIds));
	const showcaseMediaIds = $derived(
		new Set(
			achievements.items
				.filter((item) => item.kind !== 'gallery' && item.media_id)
				.map((item) => item.media_id)
		)
	);

	const filteredItems = $derived.by(() => {
		const query = search.trim().toLowerCase();
		return items.filter((item) => {
			const folderId = item.folder || 'galeries';
			if (selectedFolder !== 'all' && folderId !== selectedFolder) return false;
			if (!query) return true;
			return [
				item.name,
				item.alt,
				item.caption,
				item.folder,
				item.file,
				folderMap.get(folderId)?.name
			]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query);
		});
	});

	const showGalleries = $derived(selectedFolder === 'all' || selectedFolder === 'galeries');
	const filteredGalleries = $derived.by(() => {
		if (!showGalleries) return [];
		const query = search.trim().toLowerCase();
		if (!query) return galleries;
		return galleries.filter((gallery) =>
			[gallery.title, gallery.description, gallery.achievement_title]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	const totalPages = $derived(Math.max(1, Math.ceil(filteredItems.length / PER_PAGE)));
	const safePage = $derived(Math.min(page, totalPages));
	const pagedItems = $derived(
		filteredItems.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE)
	);
	const currentFolder = $derived(
		selectedFolder === 'all' ? null : folderMap.get(selectedFolder) || null
	);
	const currentFolderTitle = $derived(
		selectedFolder === 'all' ? 'Toutes les images du site' : currentFolder?.name || 'Dossier'
	);
	const currentFolderCount = $derived.by(() => {
		if (selectedFolder === 'all') return items.length;
		const ids = new Set([selectedFolder, ...getDescendantFolderIds(folders, selectedFolder)]);
		return items.filter((item) => ids.has(item.folder || 'galeries')).length;
	});

	const totalSize = $derived(items.reduce((sum, item) => sum + (Number(item.size) || 0), 0));

	const galleryMediaItems = $derived.by(() => {
		const query = galleryMediaSearch.trim().toLowerCase();
		const imageItems = items.filter((item) => !String(item.mime || '').startsWith('video/'));
		if (!query) return imageItems;
		return imageItems.filter((item) =>
			[item.name, item.alt, item.caption, item.folder, item.file]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	$effect(() => {
		if (page > totalPages) page = totalPages;
	});

	function folderImageCount(folderId) {
		const ids = new Set([folderId, ...getDescendantFolderIds(folders, folderId)]);
		return items.filter((item) => ids.has(item.folder || 'galeries')).length;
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

	function absoluteUrl(item) {
		const url = mediaUrl(item);
		try {
			return new URL(url, location.origin).href;
		} catch {
			return url;
		}
	}

	function isVideo(item) {
		return String(item?.mime || '').toLowerCase().startsWith('video/');
	}

	function formatSize(bytes) {
		const value = Number(bytes) || 0;
		if (value <= 0) return '-';
		if (value < 1024) return `${value} o`;
		if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} Ko`;
		return `${(value / (1024 * 1024)).toFixed(2)} Mo`;
	}

	function folderName(folderId) {
		if (!folderId) return 'Sans dossier';
		return folderMap.get(folderId)?.name || folderId;
	}

	function mediaTitle(item) {
		return item?.alt || item?.name || item?.file || 'Image';
	}

	function mediaFilename(item) {
		return item?.name || item?.file || '';
	}

	async function load() {
		loading = true;
		try {
			const [mediaRes, galleryRes] = await Promise.all([
				fetch('/api/admin/media'),
				fetch('/api/admin/galleries')
			]);
			const mediaData = await mediaRes.json().catch(() => null);
			const galleryData = await galleryRes.json().catch(() => null);
			if (!mediaRes.ok) throw new Error(mediaData?.message || 'Médiathèque indisponible.');
			if (!galleryRes.ok) throw new Error(galleryData?.message || 'Galeries indisponibles.');
			items = mediaData?.items || [];
			folders = normalizeMediaFolders(mediaData?.folders || []);
			achievements = normalizeAchievements(mediaData?.achievements || null);
			galleries = galleryData?.galleries || [];
			if (
				selectedFolder !== 'all' &&
				!folders.some((folder) => folder.id === selectedFolder)
			) {
				selectedFolder = 'all';
			}
			selectedIds = selectedIds.filter((id) => items.some((item) => item.id === id));
		} catch (error) {
			notify.error(error.message);
		} finally {
			loading = false;
		}
	}

	function selectFolder(folderId) {
		selectedFolder = folderId;
		page = 1;
	}

	function setSearch(value) {
		search = value;
		page = 1;
	}

	function goToPage(next) {
		page = Math.max(1, Math.min(totalPages, next));
	}

	async function uploadFiles(fileList) {
		const files = Array.from(fileList || []).filter(
			(file) =>
				file &&
				(file.type.startsWith('image/') ||
					file.type.startsWith('video/') ||
					file.type === 'video/mp4' ||
					file.type === 'video/webm' ||
					file.type === 'video/ogg')
		);
		if (!files.length) {
			if (fileList?.length) notify.error('Seules les images et vidéos sont acceptées.');
			return;
		}
		uploading = true;
		let uploaded = 0;
		const targetFolder = selectedFolder !== 'all' ? selectedFolder : 'galeries';
		try {
			for (let index = 0; index < files.length; index += 1) {
				const file = files[index];
				uploadProgress = `Envoi ${index + 1}/${files.length} - ${file.name}`;
				const form = new FormData();
				form.append('file', file, file.name);
				form.append('name', file.name);
				form.append('alt', file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '));
				form.append('folder', targetFolder);
				const res = await fetch('/api/admin/media', { method: 'POST', body: form });
				const data = await res.json().catch(() => null);
				if (!res.ok) throw new Error(data?.message || `Envoi de « ${file.name} » impossible.`);
				if (data?.record) {
					items = [data.record, ...items];
					uploaded += 1;
				}
			}
			if (uploaded) {
				notify.success(
					uploaded > 1
						? `${uploaded} médias ajoutés à la médiathèque.`
						: 'Média ajouté à la médiathèque.'
				);
			}
		} catch (error) {
			notify.error(error.message);
			await load();
		} finally {
			uploading = false;
			uploadProgress = '';
			if (fileInput) fileInput.value = '';
		}
	}

	function onFileChange(event) {
		uploadFiles(event.currentTarget.files);
	}

	function onDrop(event) {
		event.preventDefault();
		dragOver = false;
		uploadFiles(event.dataTransfer?.files);
	}

	function openEdit(item) {
		editing = {
			id: item.id,
			name: item.name || '',
			alt: item.alt || '',
			caption: item.caption || '',
			folder: item.folder || 'galeries'
		};
	}

	async function saveEdit(event) {
		event.preventDefault();
		if (!editing || saving) return;
		saving = true;
		try {
			const res = await fetch(`/api/admin/media/${editing.id}`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					name: editing.name,
					alt: editing.alt,
					caption: editing.caption,
					folder: editing.folder
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Enregistrement impossible.');
			items = items.map((item) =>
				item.id === editing.id ? { ...item, ...(data.record || {}) } : item
			);
			editing = null;
			notify.success('Image mise à jour.');
		} catch (error) {
			notify.error(error.message);
		} finally {
			saving = false;
		}
	}

	async function removeItem(item) {
		const label = mediaTitle(item);
		if (
			!confirm(
				`Supprimer « ${label} » de la médiathèque ?\nLes pages qui l’utilisent afficheront un média manquant.`
			)
		) {
			return;
		}
		deletingId = item.id;
		try {
			const res = await fetch(`/api/admin/media/${item.id}`, { method: 'DELETE' });
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Suppression impossible.');
			items = items.filter((entry) => entry.id !== item.id);
			selectedIds = selectedIds.filter((id) => id !== item.id);
			notify.success('Image supprimée.');
		} catch (error) {
			notify.error(error.message);
		} finally {
			deletingId = '';
		}
	}

	async function copyUrl(item) {
		try {
			await navigator.clipboard.writeText(absoluteUrl(item));
			notify.success('URL de l’image copiée.');
		} catch {
			notify.error('Copie impossible dans ce navigateur.');
		}
	}

	async function preview(item) {
		const src = absoluteUrl(item);
		if (isVideo(item)) {
			window.open(src, '_blank', 'noopener');
			return;
		}
		try {
			const { default: Spotlight } = await import('spotlight.js/src/js/spotlight.js');
			Spotlight.show([{ src, title: item.alt || item.name || '' }], { theme: 'dark', title: true });
		} catch {
			window.open(src, '_blank', 'noopener');
		}
	}

	async function toggleMediaAchievement(item, enabled) {
		if (togglingId) return;
		togglingId = item.id;
		try {
			const res = await fetch('/api/admin/media/achievements', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action: 'toggle_media', media_id: item.id, enabled })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Modification impossible.');
			achievements = normalizeAchievements(data.achievements || achievements);
			notify.success(
				enabled
					? 'Média ajouté à la grille Réalisations.'
					: 'Média retiré de la grille Réalisations.'
			);
		} catch (error) {
			notify.error(error.message);
			await load();
		} finally {
			togglingId = '';
		}
	}

	function toggleSelectionMode() {
		selectionMode = !selectionMode;
		if (!selectionMode) selectedIds = [];
	}

	function toggleSelected(id) {
		if (!selectionMode) return;
		if (selectedIdSet.has(id)) {
			selectedIds = selectedIds.filter((value) => value !== id);
		} else {
			selectedIds = [...selectedIds, id];
		}
	}

	function selectCurrentPage() {
		const ids = pagedItems.map((item) => item.id);
		selectedIds = Array.from(new Set([...selectedIds, ...ids]));
	}

	async function bulkDelete() {
		if (!selectedIds.length || bulkBusy) return;
		if (!confirm(`Supprimer définitivement ${selectedIds.length} média(s) ?`)) return;
		bulkBusy = true;
		let done = 0;
		try {
			for (const id of selectedIds) {
				const res = await fetch(`/api/admin/media/${id}`, { method: 'DELETE' }).catch(() => null);
				if (res?.ok) done += 1;
			}
			items = items.filter((item) => !selectedIds.includes(item.id));
			notify.success(`${done} média(s) supprimé(s).`);
			selectedIds = [];
			selectionMode = false;
			await load();
		} finally {
			bulkBusy = false;
		}
	}

	async function bulkMove() {
		if (!selectedIds.length || bulkBusy || !folderMap.has(moveTarget)) return;
		bulkBusy = true;
		let done = 0;
		try {
			for (const id of selectedIds) {
				const res = await fetch(`/api/admin/media/${id}`, {
					method: 'PATCH',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ folder: moveTarget })
				}).catch(() => null);
				if (res?.ok) done += 1;
			}
			items = items.map((item) =>
				selectedIds.includes(item.id) ? { ...item, folder: moveTarget } : item
			);
			notify.success(`${done} média(s) déplacé(s) vers « ${folderName(moveTarget)} ».`);
			selectedIds = [];
			selectionMode = false;
		} finally {
			bulkBusy = false;
		}
	}

	async function bulkCopyUrls() {
		if (!selectedIds.length) return;
		const urls = selectedIds
			.map((id) => items.find((item) => item.id === id))
			.filter(Boolean)
			.map(absoluteUrl)
			.join('\n');
		try {
			await navigator.clipboard.writeText(urls);
			notify.success(`${selectedIds.length} URL(s) copiée(s).`);
		} catch {
			notify.error('Copie impossible dans ce navigateur.');
		}
	}

	/* ---------- Dossiers ---------- */

	function openNewFolder(parentId = '') {
		const parent = folderMap.get(parentId);
		if (parent && (folderDepths.get(parent.id) || 0) >= MAX_MEDIA_FOLDER_DEPTH - 1) {
			notify.error(`La hiérarchie est limitée à ${MAX_MEDIA_FOLDER_DEPTH} niveaux.`);
			return;
		}
		folderEditing = {
			mode: 'create',
			id: '',
			name: '',
			parent_id: parentId || ''
		};
	}

	function openEditFolder(folder) {
		if (!folder || folder.system) return;
		folderEditing = {
			mode: 'edit',
			id: folder.id,
			name: folder.name || '',
			parent_id: folder.parent_id || ''
		};
	}

	const folderParentOptions = $derived.by(() => {
		if (!folderEditing) return [];
		const editingId = folderEditing.mode === 'edit' ? folderEditing.id : '';
		const parents = editingId ? [editingId, ...getDescendantFolderIds(folders, editingId)] : [];
		return folderTree.filter(({ folder, depth }) => {
			if (parents.includes(folder.id)) return false;
			if (depth >= MAX_MEDIA_FOLDER_DEPTH - 1) return false;
			return true;
		});
	});

	async function saveFolder(event) {
		event.preventDefault();
		if (!folderEditing || folderSaving) return;
		if (!folderEditing.name.trim()) {
			notify.error('Le nom du dossier est obligatoire.');
			return;
		}
		folderSaving = true;
		try {
			const isEdit = folderEditing.mode === 'edit';
			const res = await fetch('/api/admin/media/folders', {
				method: isEdit ? 'PATCH' : 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					...(isEdit ? { id: folderEditing.id } : {}),
					name: folderEditing.name.trim(),
					parent_id: folderEditing.parent_id || ''
				})
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Enregistrement impossible.');
			folders = normalizeMediaFolders(data.folders || folders);
			notify.success(isEdit ? 'Dossier mis à jour.' : 'Dossier créé.');
			folderEditing = null;
		} catch (error) {
			notify.error(error.message);
		} finally {
			folderSaving = false;
		}
	}

	async function removeFolder(folder) {
		if (!folder || folder.system) return;
		const fallback = folderMap.get(folder.parent_id) || folderMap.get('galeries');
		if (
			!confirm(
				`Supprimer le dossier « ${folder.name} » ?\nLes images ne seront pas supprimées : elles seront déplacées vers « ${fallback?.name || 'Galeries'} ».`
			)
		) {
			return;
		}
		try {
			const res = await fetch('/api/admin/media/folders', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: folder.id })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Suppression impossible.');
			folders = normalizeMediaFolders(data.folders || folders);
			if (selectedFolder === folder.id) selectedFolder = data.fallback_id || 'all';
			notify.success('Dossier supprimé. Les images ont été conservées.');
			await load();
		} catch (error) {
			notify.error(error.message);
		}
	}

	/* ---------- Galeries ---------- */

	function openGalleryNew(preselected = []) {
		const selectedItems = preselected
			.map((id) => items.find((item) => item.id === id))
			.filter(Boolean);
		galleryEditing = {
			id: `galerie-${Date.now().toString(36)}`,
			title: '',
			description: '',
			autoplay: true,
			interval: 4,
			in_achievements: false,
			achievement_title: '',
			achievement_date: today,
			images: selectedItems
				.filter((item) => !isVideo(item))
				.map((item) => ({
					media_id: item.id,
					src: mediaUrl(item),
					alt: mediaTitle(item),
					caption: item.caption || '',
					file_name: mediaFilename(item)
				}))
		};
		galleryMediaSearch = '';
	}

	function openGalleryEdit(gallery) {
		galleryEditing = {
			id: gallery.id,
			title: gallery.title || '',
			description: gallery.description || '',
			autoplay: gallery.autoplay !== false,
			interval: Number(gallery.interval) || 4,
			in_achievements: Boolean(gallery.in_achievements),
			achievement_title: gallery.achievement_title || '',
			achievement_date: gallery.achievement_date || '',
			images: (gallery.images || []).map((image) => ({
				...image,
				file_name:
					items.find((item) => item.id === image.media_id)?.name ||
					items.find((item) => item.id === image.media_id)?.file ||
					image.file_name ||
					''
			}))
		};
		galleryMediaSearch = '';
	}

	function closeGalleryEditor() {
		if (gallerySaving) return;
		galleryEditing = null;
	}

	function galleryIsSelected(item) {
		return Boolean(galleryEditing?.images?.some((image) => image.media_id === item.id));
	}

	function toggleGalleryImage(item) {
		if (!galleryEditing) return;
		const index = galleryEditing.images.findIndex((image) => image.media_id === item.id);
		if (index >= 0) {
			galleryEditing.images.splice(index, 1);
			return;
		}
		const src = mediaUrl(item);
		if (!src) return;
		galleryEditing.images.push({
			media_id: item.id,
			src,
			alt: mediaTitle(item),
			caption: item.caption || '',
			file_name: mediaFilename(item)
		});
	}

	function removeGalleryImage(index) {
		if (!galleryEditing) return;
		galleryEditing.images.splice(index, 1);
	}

	function moveGalleryImage(index, direction) {
		if (!galleryEditing) return;
		const target = index + direction;
		if (target < 0 || target >= galleryEditing.images.length) return;
		const [image] = galleryEditing.images.splice(index, 1);
		galleryEditing.images.splice(target, 0, image);
	}

	async function persistGalleries(nextGalleries) {
		const res = await fetch('/api/admin/galleries', {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ galleries: nextGalleries })
		});
		const data = await res.json().catch(() => null);
		if (!res.ok) throw new Error(data?.message || 'Enregistrement impossible.');
		galleries = data.galleries || [];
		if (data.achievements) achievements = normalizeAchievements(data.achievements);
		return data;
	}

	async function saveGallery(event) {
		event.preventDefault();
		if (!galleryEditing || gallerySaving) return;
		if (!galleryEditing.title.trim()) {
			notify.error('Le titre de la galerie est obligatoire.');
			return;
		}
		if (!galleryEditing.images.length) {
			notify.error('Sélectionnez au moins une image pour la galerie.');
			return;
		}
		gallerySaving = true;
		try {
			const payload = {
				id: galleryEditing.id,
				title: galleryEditing.title.trim(),
				description: galleryEditing.description.trim(),
				autoplay: Boolean(galleryEditing.autoplay),
				interval: Number(galleryEditing.interval) || 4,
				in_achievements: Boolean(galleryEditing.in_achievements),
				achievement_title: galleryEditing.achievement_title.trim(),
				achievement_date: galleryEditing.achievement_date || '',
				images: galleryEditing.images.map((image) => ({
					src: image.src,
					alt: image.alt || '',
					caption: image.caption || '',
					media_id: image.media_id || ''
				}))
			};
			const exists = galleries.some((gallery) => gallery.id === galleryEditing.id);
			const next = exists
				? galleries.map((gallery) => (gallery.id === galleryEditing.id ? payload : gallery))
				: [...galleries, payload];
			await persistGalleries(next);
			galleryEditing = null;
			notify.success(exists ? 'Galerie mise à jour.' : 'Galerie créée.');
		} catch (error) {
			notify.error(error.message);
		} finally {
			gallerySaving = false;
		}
	}

	async function removeGallery(gallery) {
		if (
			!confirm(
				`Supprimer la galerie « ${gallery.title} » ? Les diaporamas qui l’utilisent n’afficheront plus d’images.`
			)
		) {
			return;
		}
		try {
			await persistGalleries(galleries.filter((item) => item.id !== gallery.id));
			notify.success('Galerie supprimée.');
		} catch (error) {
			notify.error(error.message);
		}
	}

	async function toggleGalleryAchievement(gallery, enabled) {
		if (bulkBusy) return;
		bulkBusy = true;
		try {
			const next = galleries.map((item) =>
				item.id === gallery.id
					? {
							...item,
							in_achievements: enabled,
							achievement_title: item.achievement_title || '',
							achievement_date: item.achievement_date || ''
						}
					: item
			);
			await persistGalleries(next);
			notify.success(
				enabled
					? 'Galerie ajoutée à la grille Réalisations.'
					: 'Galerie retirée de la grille Réalisations.'
			);
		} catch (error) {
			notify.error(error.message);
		} finally {
			bulkBusy = false;
		}
	}
</script>

<div>
	<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Médias</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{items.length}</p>
			<p class="mt-1 text-xs text-black-500">images et vidéos dans la médiathèque</p>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Poids total</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{formatSize(totalSize)}</p>
			<p class="mt-1 text-xs text-black-500">fichiers téléversés</p>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Dossiers</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{folders.length}</p>
			<p class="mt-1 text-xs text-black-500">classement jusqu’à {MAX_MEDIA_FOLDER_DEPTH} niveaux</p>
		</div>
		<div class="rounded-2xl border border-black/10 bg-white p-4">
			<p class="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-black-500">Résultats affichés</p>
			<p class="mt-2 text-2xl font-semibold text-black-950" style="font-size:1.6rem;line-height:1.2">{filteredItems.length + filteredGalleries.length}</p>
			<p class="mt-1 text-xs text-black-500">selon le dossier et la recherche</p>
		</div>
	</div>

	<div class="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_290px]">
		<div class="min-w-0">
			<div class="flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4">
				<div class="flex flex-1 flex-wrap items-center gap-2">
					<div class="relative min-w-[210px] flex-1">
						<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
							<Icon name="search" size={15} />
						</span>
						<input
							type="search"
							placeholder="Rechercher (titre, fichier, texte alternatif, dossier…)"
							class="w-full rounded-full border border-black/10 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500"
							value={search}
							oninput={(event) => setSearch(event.currentTarget.value)}
						/>
					</div>
					<button
						type="button"
						class="inline-flex items-center justify-center gap-1.5 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-black-700 transition hover:bg-black-50"
						onclick={toggleSelectionMode}
					>
						<Icon name={selectionMode ? 'x' : 'check-circle'} size={14} />
						{selectionMode ? 'Quitter la sélection' : 'Mode sélection'}
					</button>
					<button
						type="button"
						class="inline-flex items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
						disabled={uploading}
						onclick={() => fileInput?.click()}
					>
						<Icon name="upload" size={14} /> {uploading ? 'Envoi en cours…' : 'Téléverser'}
					</button>
					<input
						bind:this={fileInput}
						type="file"
						accept="image/*,video/mp4,video/webm,video/ogg"
						multiple
						class="hidden"
						onchange={onFileChange}
					/>
				</div>

				{#if selectionMode}
					<div class="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/60 p-2.5">
						<span class="text-xs font-semibold text-blue-900">
							{selectedIds.length} média{selectedIds.length > 1 ? 's' : ''} sélectionné{selectedIds.length > 1 ? 's' : ''}
						</span>
						<button type="button" class="cem-admin-btn !px-2.5 !py-1.5" onclick={selectCurrentPage}>
							Tout sélectionner sur la page
						</button>
						<button
							type="button"
							class="cem-admin-btn is-primary !px-2.5 !py-1.5"
							disabled={!selectedIds.length}
							onclick={() => openGalleryNew(selectedIds)}
						>
							<Icon name="plus" size={13} /> Créer une galerie
						</button>
						<button
							type="button"
							class="cem-admin-btn !px-2.5 !py-1.5"
							disabled={!selectedIds.length}
							onclick={bulkCopyUrls}
						>
							Copier les URLs
						</button>
						<select
							class="rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
							bind:value={moveTarget}
						>
							{#each folderTree as { folder } (folder.id)}
								<option value={folder.id}>{folder.name}</option>
							{/each}
						</select>
						<button
							type="button"
							class="cem-admin-btn !px-2.5 !py-1.5"
							disabled={!selectedIds.length || bulkBusy}
							onclick={bulkMove}
						>
							Déplacer
						</button>
						<button
							type="button"
							class="cem-admin-btn is-danger !px-2.5 !py-1.5"
							disabled={!selectedIds.length || bulkBusy}
							onclick={bulkDelete}
						>
							<Icon name="trash" size={13} /> Supprimer
						</button>
						<button
							type="button"
							class="cem-admin-btn !px-2.5 !py-1.5"
							onclick={() => (selectedIds = [])}
						>
							Désélectionner
						</button>
					</div>
				{/if}

				<div
					class="flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-3 text-center text-xs transition {dragOver
						? 'border-blue-500 bg-blue-50 text-blue-700'
						: 'border-black/15 bg-black-50/50 text-black-500'}"
					role="region"
					aria-label="Dépôt de médias"
					ondragover={(event) => {
						event.preventDefault();
						dragOver = true;
					}}
					ondragleave={() => (dragOver = false)}
					ondrop={onDrop}
				>
					{#if uploadProgress}
						<p class="font-medium text-blue-700">{uploadProgress}</p>
					{:else}
						<p>
							Glissez-déposez vos images ou vidéos ici (dossier cible :
							<strong>{selectedFolder === 'all' ? 'Galeries' : folderName(selectedFolder)}</strong>).
						</p>
					{/if}
				</div>
			</div>

			<div class="mt-4 flex flex-wrap items-end justify-between gap-3">
				<div>
					<p class="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-black-500">
						{selectedFolder === 'all' ? 'Médiathèque complète' : 'Dossier'}
					</p>
					<h2 class="!m-0 mt-1 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						{currentFolderTitle}
					</h2>
					<p class="mt-1 text-[0.68rem] text-black-500">
						{#if currentFolder?.created}
							Créé le {formatDateTime(currentFolder.created)} ·
						{/if}
						{currentFolderCount} média{currentFolderCount > 1 ? 's' : ''}
					</p>
				</div>
				{#if selectionMode && selectedIds.length}
					<p class="text-[0.68rem] font-medium text-blue-700">
						La sélection est conservée lorsque vous changez de page.
					</p>
				{/if}
			</div>

			{#if loading}
				<p class="mt-6 text-center text-xs text-black-500">Chargement de la médiathèque…</p>
			{:else}
				{#if showGalleries}
					<section class="mt-4">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div>
								<p class="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-black-500">
									Galeries
								</p>
								<p class="mt-0.5 text-[0.68rem] text-black-500">
									{filteredGalleries.length} galerie{filteredGalleries.length > 1 ? 's' : ''} · retrouvez-les aussi dans le dossier Galeries
								</p>
							</div>
							<button
								type="button"
								class="inline-flex items-center justify-center gap-1.5 rounded-full border border-black/10 bg-white px-3.5 py-1.5 text-xs font-medium text-black-700 transition hover:bg-black-50"
								onclick={() => openGalleryNew([])}
							>
								<Icon name="plus" size={13} /> Nouvelle galerie
							</button>
						</div>
						{#if filteredGalleries.length === 0}
							<p class="mt-2 rounded-xl border border-dashed border-black/10 px-3 py-3 text-[0.68rem] text-black-500">
								Aucune galerie pour le moment. Sélectionnez des images avec le mode sélection puis
								« Créer une galerie ».
							</p>
						{:else}
							<div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
								{#each filteredGalleries as gallery (gallery.id)}
									<article class="cem-media-card flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white">
										<div class="relative aspect-[16/10] bg-black-50">
											{#if gallery.images?.[0]?.src}
												<img
													src={gallery.images[0].src}
													alt={gallery.images[0].alt || gallery.title}
													class="h-full w-full object-cover"
													loading="lazy"
												/>
											{:else}
												<span class="flex h-full w-full items-center justify-center text-black-400">
													<Icon name="image" size={26} />
												</span>
											{/if}
											<span class="absolute right-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[0.62rem] font-medium text-white">
												{gallery.images?.length || 0} image{(gallery.images?.length || 0) > 1 ? 's' : ''}
											</span>
										</div>
										<div class="flex flex-1 flex-col gap-2 p-3">
											<div>
												<h3 class="!m-0 text-sm font-semibold text-black-950">{gallery.title}</h3>
												{#if gallery.description}
													<p class="mt-1 line-clamp-2 text-[0.68rem] leading-4 text-black-500">{gallery.description}</p>
												{/if}
												<p class="mt-1.5 text-[0.62rem] text-black-500">
													{gallery.autoplay !== false
														? `Lecture automatique toutes les ${Number(gallery.interval) || 4} s`
														: 'Lecture manuelle'}
												</p>
											</div>
											<div class="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
												<button
													type="button"
													class="rounded-full bg-gray-100 px-2.5 py-1.5 text-[0.68rem] font-medium text-gray-800 hover:bg-gray-200"
													onclick={() => openGalleryEdit(gallery)}
												>
													Modifier
												</button>
												<label class="inline-flex cursor-pointer items-center gap-1.5 text-[0.64rem] font-medium text-gray-700" title="Afficher la galerie dans la grille Réalisations">
													<input
														type="checkbox"
														class="sr-only"
														checked={Boolean(gallery.in_achievements)}
														disabled={bulkBusy}
														onchange={(event) =>
															toggleGalleryAchievement(gallery, event.currentTarget.checked)}
													/>
													<span class="cem-switch-mini"></span>
													Réalisations
												</label>
												<button
													type="button"
													class="ml-auto rounded-full bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
													title="Supprimer la galerie"
													aria-label="Supprimer la galerie"
													onclick={() => removeGallery(gallery)}
												>
													<Icon name="trash" size={13} />
												</button>
											</div>
										</div>
									</article>
								{/each}
							</div>
						{/if}
					</section>
				{/if}

				<section class="mt-4">
					<div class="flex items-center justify-between gap-2">
						<p class="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-black-500">
							Médias
						</p>
						<p class="text-[0.64rem] text-black-500">
							{filteredItems.length} média{filteredItems.length > 1 ? 's' : ''}
						</p>
					</div>
					{#if filteredItems.length === 0}
						<div class="mt-3 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/15 bg-white/70 px-6 py-12 text-center">
							<p class="text-sm font-medium text-black-700">Aucun média à afficher.</p>
							<p class="mt-1 max-w-md text-xs leading-5 text-black-500">
								{#if items.length === 0}
									Téléversez vos premiers médias pour les retrouver dans l’éditeur du site et les pages.
								{:else}
									Aucun média ne correspond à cette recherche ou à ce dossier.
								{/if}
							</p>
						</div>
					{:else}
						<div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
							{#each pagedItems as item (item.id)}
								{@const src = mediaUrl(item)}
								{@const selected = selectedIdSet.has(item.id)}
								{@const inShowcase = showcaseMediaIds.has(item.id)}
								<article class="cem-media-card flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white {selected ? 'is-selected' : ''}">
									<div class="relative">
										<button
											type="button"
											class="group relative block aspect-[4/3] w-full overflow-hidden bg-black-100"
											title={selectionMode ? 'Sélectionner' : 'Agrandir l’image'}
											onclick={() => (selectionMode ? toggleSelected(item.id) : preview(item))}
										>
											{#if src && isVideo(item)}
												<video
													src={src}
													class="h-full w-full object-cover"
													muted
													playsinline
													preload="metadata"
												></video>
											{:else if src}
												<img
													src={src}
													alt={item.alt || item.name || ''}
													class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
													loading="lazy"
													decoding="async"
												/>
											{:else}
												<span class="flex h-full w-full items-center justify-center text-black-400">
													<Icon name="image" size={28} />
												</span>
											{/if}
											{#if !selectionMode}
												<span class="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[0.62rem] font-medium text-white opacity-0 transition group-hover:opacity-100">
													Agrandir
												</span>
											{/if}
										</button>
										{#if selectionMode}
											<span class="cem-media-select-box" aria-hidden="true">{selected ? '✓' : ''}</span>
										{/if}
									</div>
									<div class="flex flex-1 flex-col gap-2 p-3">
										<div>
											<p class="truncate text-xs font-semibold text-black-950" title={mediaTitle(item)}>
												{mediaTitle(item)}
											</p>
											<p class="mt-0.5 truncate text-[0.66rem] text-black-400" title={mediaFilename(item)}>
												{mediaFilename(item)}
											</p>
											{#if item.caption}
												<p class="mt-1 line-clamp-2 text-[0.68rem] leading-4 text-black-500">
													{item.caption}
												</p>
											{/if}
										</div>
										<div class="flex flex-wrap items-center gap-1.5 text-[0.62rem] text-black-500">
											<span class="rounded-full bg-black-100 px-2 py-0.5">{folderName(item.folder || 'galeries')}</span>
											<span class="rounded-full bg-black-100 px-2 py-0.5">{formatSize(item.size)}</span>
											{#if item.width && item.height}
												<span class="rounded-full bg-black-100 px-2 py-0.5">{item.width}×{item.height}</span>
											{/if}
										</div>
										<div class="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
											<button
												type="button"
												class="rounded-full bg-gray-100 px-2.5 py-1.5 text-[0.68rem] font-medium text-gray-800 hover:bg-gray-200"
												onclick={() => openEdit(item)}
											>
												Modifier
											</button>
											<button
												type="button"
												class="rounded-full bg-gray-100 px-2.5 py-1.5 text-[0.68rem] font-medium text-gray-800 hover:bg-gray-200"
												onclick={() => copyUrl(item)}
											>
												Copier l’URL
											</button>
											<button
												type="button"
												title="Agrandir"
												class="rounded-full bg-gray-100 p-1.5 text-gray-700 hover:bg-gray-200"
												onclick={() => preview(item)}
											>
												<Icon name="eye" size={13} />
											</button>
											<label
												class="inline-flex cursor-pointer items-center gap-1.5 text-[0.64rem] font-medium text-gray-700"
												title="Afficher ce média dans la grille Réalisations"
											>
												<input
													type="checkbox"
													class="sr-only"
													checked={inShowcase}
													disabled={togglingId === item.id}
													onchange={(event) =>
														toggleMediaAchievement(item, event.currentTarget.checked)}
												/>
												<span class="cem-switch-mini"></span>
												Réalisations
											</label>
											<button
												type="button"
												title="Supprimer"
												class="ml-auto rounded-full bg-red-50 p-1.5 text-red-700 hover:bg-red-100 disabled:opacity-40"
												disabled={deletingId === item.id}
												onclick={() => removeItem(item)}
											>
												<Icon name="trash" size={13} />
											</button>
										</div>
									</div>
								</article>
							{/each}
						</div>
					{/if}

					<div class="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/10 bg-white px-4 py-3">
						<p class="text-[0.68rem] text-black-500">
							Page {safePage} / {totalPages} · {filteredItems.length} média{filteredItems.length > 1 ? 's' : ''}
						</p>
						<div class="flex items-center gap-2">
							<button
								type="button"
								class="cem-admin-btn !px-3 !py-1.5"
								disabled={safePage <= 1}
								onclick={() => goToPage(safePage - 1)}
							>
								Précédent
							</button>
							<button
								type="button"
								class="cem-admin-btn !px-3 !py-1.5"
								disabled={safePage >= totalPages}
								onclick={() => goToPage(safePage + 1)}
							>
								Suivant
							</button>
						</div>
					</div>
				</section>
			{/if}
		</div>

		<aside class="xl:sticky xl:top-24 xl:self-start">
			<div class="rounded-2xl border border-black/10 bg-white p-4">
				<div class="flex items-center justify-between gap-2">
					<div>
						<p class="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-black-500">
							Classement
						</p>
						<h3 class="!m-0 mt-0.5 text-sm font-semibold text-black-950">Dossiers</h3>
					</div>
					<button
						type="button"
						class="inline-flex items-center justify-center gap-1 rounded-full bg-blue-600 px-3 py-1.5 text-[0.68rem] font-medium text-white hover:bg-blue-700"
						style="background-color:#2563eb;color:#fff"
						onclick={() => openNewFolder(selectedFolder === 'all' ? '' : selectedFolder)}
					>
						<Icon name="plus" size={13} /> Nouveau
					</button>
				</div>
				<div class="cem-media-folder-tree mt-3">
					<button
						type="button"
						class="cem-media-folder-card {selectedFolder === 'all' ? 'is-active' : ''}"
						onclick={() => selectFolder('all')}
					>
						<Icon name="grid" size={14} />
						<span class="min-w-0 truncate">Toutes les images du site</span>
						<span class="cem-media-folder-count">{items.length}</span>
					</button>
					{#each folderTree as { folder, depth } (folder.id)}
						<div
							class="flex items-center gap-1"
							style={`padding-left:${depth * 12}px`}
						>
							<button
								type="button"
								class="cem-media-folder-card {selectedFolder === folder.id ? 'is-active' : ''}"
								onclick={() => selectFolder(folder.id)}
							>
								<Icon name="folder" size={14} />
								<span class="min-w-0 flex-1 truncate" title={folder.name}>{folder.name}</span>
								{#if folder.system}
									<span class="text-[0.58rem] text-black-400" title="Dossier par défaut non supprimable">🔒</span>
								{/if}
								<span class="cem-media-folder-count">{folderImageCount(folder.id)}</span>
							</button>
							{#if !folder.system}
								<button
									type="button"
									class="rounded-full p-1 text-black-400 hover:bg-black/5 hover:text-black-700"
									title="Modifier le dossier"
									aria-label={`Modifier le dossier ${folder.name}`}
									onclick={() => openEditFolder(folder)}
								>
									<Icon name="edit" size={12} />
								</button>
								<button
									type="button"
									class="rounded-full p-1 text-red-500 hover:bg-red-50 hover:text-red-700"
									title="Supprimer le dossier"
									aria-label={`Supprimer le dossier ${folder.name}`}
									onclick={() => removeFolder(folder)}
								>
									<Icon name="trash" size={12} />
								</button>
							{/if}
						</div>
					{/each}
				</div>
				<p class="mt-3 text-[0.62rem] leading-4 text-black-400">
					Les dossiers par défaut (Réalisations, Galeries, Boutique) ne peuvent pas être supprimés.
					Supprimer un dossier conserve ses images.
				</p>
			</div>
		</aside>
	</div>
</div>

{#if editing}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-lg rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">Médiathèque</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						Modifier l’image
					</h2>
				</div>
				<button
					type="button"
					class="cem-modal-close rounded-full p-2"
					aria-label="Fermer"
					onclick={() => (editing = null)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="grid gap-4 p-5" onsubmit={saveEdit}>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Titre de l’image</span>
					<input
						type="text"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={editing.alt}
					/>
				</label>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Nom du fichier</span>
					<input
						type="text"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={editing.name}
					/>
				</label>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Légende</span>
					<input
						type="text"
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={editing.caption}
					/>
				</label>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Dossier</span>
					<select
						class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={editing.folder}
					>
						{#each folderTree as { folder, depth } (folder.id)}
							<option value={folder.id}>{'— '.repeat(depth)}{folder.name}</option>
						{/each}
					</select>
				</label>
				<div class="mt-1 flex justify-end gap-2">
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
						{saving ? 'Enregistrement…' : 'Enregistrer'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

{#if folderEditing}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-md rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">Médiathèque</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						{folderEditing.mode === 'edit' ? 'Modifier le dossier' : 'Nouveau dossier'}
					</h2>
				</div>
				<button
					type="button"
					class="cem-modal-close rounded-full p-2"
					aria-label="Fermer"
					onclick={() => (folderEditing = null)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="grid gap-4 p-5" onsubmit={saveFolder}>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Nom du dossier *</span>
					<input
						type="text"
						required
						class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={folderEditing.name}
					/>
				</label>
				<label class="block">
					<span class="mb-1 block text-xs font-medium text-black-700">Dossier parent</span>
					<select
						class="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
						bind:value={folderEditing.parent_id}
					>
						<option value="">Aucun (racine)</option>
						{#each folderParentOptions as { folder, depth } (folder.id)}
							<option value={folder.id}>{'— '.repeat(depth)}{folder.name}</option>
						{/each}
					</select>
					<span class="mt-1 block text-[0.66rem] leading-4 text-black-500">
						Hiérarchie limitée à {MAX_MEDIA_FOLDER_DEPTH} niveaux.
					</span>
				</label>
				<div class="mt-1 flex justify-end gap-2">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						onclick={() => (folderEditing = null)}
					>
						Annuler
					</button>
					<button
						type="submit"
						disabled={folderSaving}
						class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
					>
						{folderSaving ? 'Enregistrement…' : folderEditing.mode === 'edit' ? 'Enregistrer' : 'Créer le dossier'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

{#if galleryEditing}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-6xl rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">Galeries</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						{galleryEditing.title ? `Modifier « ${galleryEditing.title} »` : 'Nouvelle galerie'}
					</h2>
				</div>
				<button
					type="button"
					class="cem-modal-close rounded-full p-2"
					aria-label="Fermer"
					onclick={closeGalleryEditor}
				>
					<Icon name="x" size={18} />
				</button>
			</header>
			<form class="max-h-[82vh] overflow-y-auto p-5" onsubmit={saveGallery}>
				<div class="grid gap-4 sm:grid-cols-2">
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Titre de la galerie *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Ex. Réalisations des élèves"
							bind:value={galleryEditing.title}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Description (optionnelle)</span>
						<input
							type="text"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Texte affiché sous le diaporama"
							bind:value={galleryEditing.description}
						/>
					</label>
					<label class="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/10 bg-black-50/40 px-3 py-2.5 text-xs font-medium text-black-800">
						<span>Lecture automatique du diaporama</span>
						<span class="inline-flex items-center gap-2">
							<span class="text-[0.66rem] font-normal text-black-500">
								{galleryEditing.autoplay ? 'Oui' : 'Non'}
							</span>
							<input type="checkbox" class="sr-only" bind:checked={galleryEditing.autoplay} />
							<span class="cem-switch-mini"></span>
						</span>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Intervalle entre images (secondes)</span>
						<input
							type="number"
							min="1.5"
							max="20"
							step="0.5"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:opacity-50"
							disabled={!galleryEditing.autoplay}
							bind:value={galleryEditing.interval}
						/>
					</label>
					<label class="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/10 bg-black-50/40 px-3 py-2.5 text-xs font-medium text-black-800 sm:col-span-2">
						<span>
							Envoyer la galerie dans la grille <strong>Réalisations</strong> du menu principal
						</span>
						<span class="inline-flex items-center gap-2">
							<span class="text-[0.66rem] font-normal text-black-500">
								{galleryEditing.in_achievements ? 'Oui' : 'Non'}
							</span>
							<input type="checkbox" class="sr-only" bind:checked={galleryEditing.in_achievements} />
							<span class="cem-switch-mini"></span>
						</span>
					</label>
					{#if galleryEditing.in_achievements}
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Titre dans Réalisations (optionnel)</span>
							<input
								type="text"
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								placeholder={galleryEditing.title || 'Titre de la galerie'}
								bind:value={galleryEditing.achievement_title}
							/>
						</label>
						<label class="block">
							<span class="mb-1 block text-xs font-medium text-black-700">Date dans Réalisations</span>
							<input
								type="date"
								class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
								bind:value={galleryEditing.achievement_date}
							/>
						</label>
					{/if}
				</div>

				<div class="mt-5">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<p class="text-xs font-semibold text-black-800">
							Images sélectionnées ({galleryEditing.images.length})
						</p>
						<p class="text-[0.68rem] text-black-500">
							Utilisez les flèches en haut à droite pour ordonner les images.
						</p>
					</div>
					{#if galleryEditing.images.length === 0}
						<p class="mt-2 rounded-xl border border-dashed border-black/15 px-3 py-4 text-center text-xs text-black-500">
							Cliquez sur des images dans la médiathèque ci-dessous pour composer la galerie.
						</p>
					{:else}
						<div class="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
							{#each galleryEditing.images as image, index (image.media_id || image.src)}
								<div class="cem-media-gallery-select is-selected">
									<div class="cem-media-gallery-thumb">
										<img src={image.src} alt={image.alt || ''} class="h-full w-full object-cover" />
										<div class="absolute right-1.5 top-1.5 z-10 flex gap-1">
											<button
												type="button"
												class="flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-[0.7rem] font-bold text-white hover:bg-blue-600 disabled:opacity-35"
												title="Déplacer vers le début / avant"
												aria-label="Déplacer l’image avant"
												disabled={index === 0}
												onclick={() => moveGalleryImage(index, -1)}
											>
												↑
											</button>
											<button
												type="button"
												class="flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-[0.7rem] font-bold text-white hover:bg-blue-600 disabled:opacity-35"
												title="Déplacer vers la fin / après"
												aria-label="Déplacer l’image après"
												disabled={index === galleryEditing.images.length - 1}
												onclick={() => moveGalleryImage(index, 1)}
											>
												↓
											</button>
										</div>
										<button
											type="button"
											class="absolute left-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600"
											title="Retirer l’image"
											aria-label="Retirer l’image"
											onclick={() => removeGalleryImage(index)}
										>
											<Icon name="x" size={12} />
										</button>
									</div>
									<span class="cem-media-gallery-title">{image.alt || 'Image'}</span>
									<span class="cem-media-gallery-file">{image.file_name || `Position ${index + 1}`}</span>
								</div>
							{/each}
						</div>
					{/if}
				</div>

				<div class="mt-5 border-t border-black/10 pt-4">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<p class="text-xs font-semibold text-black-800">Médiathèque</p>
						<div class="relative min-w-[220px] flex-1 sm:max-w-xs">
							<span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-black-400">
								<Icon name="search" size={14} />
							</span>
							<input
								type="search"
								placeholder="Rechercher une image…"
								class="w-full rounded-full border border-black/10 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-500"
								bind:value={galleryMediaSearch}
							/>
						</div>
					</div>
					{#if galleryMediaItems.length === 0}
						<p class="mt-3 rounded-xl border border-dashed border-black/15 px-3 py-5 text-center text-xs text-black-500">
							Aucune image disponible. Téléversez des images dans la médiathèque.
						</p>
					{:else}
						<div class="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
							{#each galleryMediaItems as item (item.id)}
								{@const src = mediaUrl(item)}
								<button
									type="button"
									class="cem-media-gallery-select {galleryIsSelected(item) ? 'is-selected' : ''}"
									onclick={() => toggleGalleryImage(item)}
								>
									<span class="cem-media-gallery-thumb">
										{#if src}
											<img src={src} alt={item.alt || item.name || ''} class="h-full w-full object-cover" loading="lazy" />
										{/if}
										{#if galleryIsSelected(item)}
											<span class="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[0.65rem] font-bold text-white">✓</span>
										{/if}
									</span>
									<span class="cem-media-gallery-title">{mediaTitle(item)}</span>
									<span class="cem-media-gallery-file">{mediaFilename(item)}</span>
								</button>
							{/each}
						</div>
					{/if}
				</div>

				<div class="mt-5 flex justify-end gap-2 border-t border-black/10 pt-4">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						onclick={closeGalleryEditor}
					>
						Annuler
					</button>
					<button
						type="submit"
						disabled={gallerySaving}
						class="rounded-full bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
						style="background-color:#2563eb;color:#fff"
					>
						{gallerySaving ? 'Enregistrement…' : 'Enregistrer la galerie'}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}
