<script>
	import { onMount } from 'svelte';
	import { browser } from '$app/environment';
	import Icon from '$lib/components/ui/AdminIcon.svelte';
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
	let lastMove = $state(null);

	let folderEditing = $state(null);
	let folderSaving = $state(false);

	let galleryEditing = $state(null);
	let gallerySaving = $state(false);

	let folderDeleteTarget = $state(null);
	let folderDeleting = $state(false);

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
		for (const [parentId, items] of children.entries()) {
			items.sort((a, b) => {
				if (!parentId) {
					const systemDiff = Number(Boolean(b.system)) - Number(Boolean(a.system));
					if (systemDiff !== 0) return systemDiff;
				}
				return a.name.localeCompare(b.name, 'fr');
			});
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

	const firstCustomRootId = $derived(
		folderTree.find(({ folder, depth }) => depth === 0 && !folder.system)?.folder.id || ''
	);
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
		return galleries.filter((gallery) => {
			const folderId = gallery.folder || 'galeries';
			if (selectedFolder === 'galeries' && folderId !== 'galeries') return false;
			if (!query) return true;
			return [gallery.title, gallery.description, gallery.achievement_title, folderMap.get(folderId)?.name]
				.filter(Boolean)
				.join(' ')
				.toLowerCase()
				.includes(query);
		});
	});

	const totalPages = $derived(Math.max(1, Math.ceil(filteredItems.length / PER_PAGE)));
	const safePage = $derived(Math.min(page, totalPages));
	const pagedItems = $derived(
		filteredItems.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE)
	);
	const currentFolder = $derived(
		selectedFolder === 'all' ? null : folderMap.get(selectedFolder) || null
	);
	const currentSize = $derived(
		filteredItems.reduce((sum, item) => sum + (Number(item.size) || 0), 0)
	);
	const selectedImageIds = $derived(
		selectedIds.filter((id) => {
			const item = items.find((entry) => entry.id === id);
			return item && !isVideo(item);
		})
	);
	const viewIds = $derived(filteredItems.map((item) => item.id));
	const allViewSelected = $derived(
		viewIds.length > 0 && viewIds.every((id) => selectedIdSet.has(id))
	);
	const currentFolderTotal = $derived(
		selectedFolder === 'all' ? items.length : folderImageCount(selectedFolder)
	);

	$effect(() => {
		if (page > totalPages) page = totalPages;
	});

	function folderImageCount(folderId) {
		const ids = new Set([folderId, ...getDescendantFolderIds(folders, folderId)]);
		return items.filter((item) => ids.has(item.folder || 'galeries')).length;
	}

	function folderTotalCount(folderId) {
		const ids = new Set([folderId, ...getDescendantFolderIds(folders, folderId)]);
		const galleryCount = galleries.filter((gallery) =>
			ids.has(gallery.folder || 'galeries')
		).length;
		return folderImageCount(folderId) + galleryCount;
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

	function openNewGalleryFromSelection() {
		if (!selectedImageIds.length) {
			notify.error('Sélectionnez au moins une image pour créer une galerie.');
			return;
		}
		openGalleryNew(selectedImageIds);
	}

	function toggleSelected(id) {
		if (!selectionMode) return;
		if (selectedIdSet.has(id)) {
			selectedIds = selectedIds.filter((value) => value !== id);
		} else {
			selectedIds = [...selectedIds, id];
		}
	}

	function toggleSelectView() {
		if (allViewSelected) {
			selectedIds = [];
			return;
		}
		selectedIds = Array.from(new Set([...selectedIds, ...viewIds]));
	}

	function selectAllFolderImages() {
		const folderIds =
			selectedFolder === 'all'
				? null
				: new Set([selectedFolder, ...getDescendantFolderIds(folders, selectedFolder)]);
		const ids = items
			.filter((item) => !folderIds || folderIds.has(item.folder || 'galeries'))
			.map((item) => item.id);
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
		const target = moveTarget;
		const candidates = selectedIds
			.map((id) => items.find((item) => item.id === id))
			.filter(Boolean)
			.map((item) => ({ id: item.id, folder: item.folder || 'galeries' }));
		const movedEntries = [];
		try {
			for (const entry of candidates) {
				const res = await fetch(`/api/admin/media/${entry.id}`, {
					method: 'PATCH',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ folder: target })
				}).catch(() => null);
				if (res?.ok) movedEntries.push(entry);
			}
			const movedIds = new Set(movedEntries.map((entry) => entry.id));
			items = items.map((item) =>
				movedIds.has(item.id) ? { ...item, folder: target } : item
			);
			if (movedEntries.length) lastMove = { entries: movedEntries, target };
			notify.success(`${movedEntries.length} média(s) déplacé(s) vers « ${folderName(target)} ».`);
			selectedIds = [];
			selectionMode = false;
		} finally {
			bulkBusy = false;
		}
	}

	async function undoMove() {
		if (!lastMove?.entries?.length || bulkBusy) return;
		bulkBusy = true;
		const entries = lastMove.entries;
		const restored = new Map();
		const remaining = [];
		let done = 0;
		try {
			for (const entry of entries) {
				const res = await fetch(`/api/admin/media/${entry.id}`, {
					method: 'PATCH',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ folder: entry.folder })
				}).catch(() => null);
				if (res?.ok) {
					done += 1;
					restored.set(entry.id, entry.folder);
				} else {
					remaining.push(entry);
				}
			}
			if (restored.size) {
				items = items.map((item) =>
					restored.has(item.id) ? { ...item, folder: restored.get(item.id) } : item
				);
			}
			lastMove = remaining.length ? { ...lastMove, entries: remaining } : null;
			notify.success(
				done > 1 ? `Déplacement annulé pour ${done} médias.` : 'Déplacement annulé.'
			);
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

	function requestDeleteFolder(folder) {
		if (!folder || folder.system) return;
		folderDeleteTarget = folder;
	}

	async function confirmDeleteFolder(deleteImages) {
		const folder = folderDeleteTarget;
		if (!folder || folderDeleting) return;
		folderDeleting = true;
		try {
			const res = await fetch('/api/admin/media/folders', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ id: folder.id, delete_images: Boolean(deleteImages) })
			});
			const data = await res.json().catch(() => null);
			if (!res.ok) throw new Error(data?.message || 'Suppression impossible.');
			folders = normalizeMediaFolders(data.folders || folders);
			if (selectedFolder === folder.id) selectedFolder = data.fallback_id || 'all';
			folderDeleteTarget = null;
			notify.success(
				deleteImages
					? `Dossier supprimé et ${data.deleted || 0} image(s) supprimée(s).`
					: 'Dossier supprimé. Les images ont été conservées.'
			);
			await load();
		} catch (error) {
			notify.error(error.message);
		} finally {
			folderDeleting = false;
		}
	}

	/* ---------- Galeries ---------- */

	function openGalleryNew(preselected = []) {
		const selectedItems = preselected
			.map((id) => items.find((item) => item.id === id))
			.filter((item) => item && !isVideo(item));
		if (!selectedItems.length) {
			notify.error('Sélectionnez au moins une image pour créer une galerie.');
			return;
		}
		galleryEditing = {
			id: `galerie-${Date.now().toString(36)}`,
			folder: 'galeries',
			title: '',
			description: '',
			autoplay: true,
			interval: 2.5,
			effect: 'fade',
			transition_duration: 1500,
			in_achievements: false,
			achievement_title: '',
			achievement_date: today,
			images: selectedItems.map((item) => ({
				media_id: item.id,
				src: mediaUrl(item),
				alt: mediaTitle(item),
				caption: item.caption || '',
				file_name: mediaFilename(item)
			}))
		};
	}

	function openGalleryEdit(gallery) {
		galleryEditing = {
			id: gallery.id,
			folder: gallery.folder || 'galeries',
			title: gallery.title || '',
			description: gallery.description || '',
			autoplay: gallery.autoplay !== false,
			interval: Number(gallery.interval) || 2.5,
			effect: gallery.effect === 'slide' ? 'slide' : 'fade',
			transition_duration: Number(gallery.transition_duration) || 1500,
			in_achievements: Boolean(gallery.in_achievements),
			achievement_title: gallery.achievement_title || '',
			achievement_date: gallery.achievement_date || '',
			images: (gallery.images || []).map((image) => ({ ...image }))
		};
	}

	function closeGalleryEditor() {
		if (gallerySaving) return;
		galleryEditing = null;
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
				folder: galleryEditing.folder || 'galeries',
				title: galleryEditing.title.trim(),
				description: galleryEditing.description.trim(),
				autoplay: Boolean(galleryEditing.autoplay),
				interval: Number(galleryEditing.interval) || 2.5,
				effect: galleryEditing.effect === 'slide' ? 'slide' : 'fade',
				transition_duration: Math.max(
					150,
					Math.min(5000, Math.round(Number(galleryEditing.transition_duration) || 1500))
				),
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
			notify.success(exists ? 'Galerie mise à jour.' : 'Galerie créée dans le dossier Galeries.');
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
	<div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_290px]">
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

			<div class="cem-media-selection-card mt-3 flex items-center justify-end gap-2 rounded-2xl border border-black/10 bg-white p-3">
				{#if selectionMode}
					<label class="cem-media-bulk-folder mr-auto">
						<span class="cem-media-bulk-folder-label">Dossier sélectionné</span>
						<span class="cem-media-bulk-select-wrap">
							<Icon name="folder" size={13} class="cem-media-bulk-select-icon" />
							<select
								class="cem-media-bulk-select rounded-full border border-black/10 bg-white outline-none focus:border-blue-500"
								bind:value={moveTarget}
								aria-label="Dossier sélectionné"
							>
								{#each folderTree as { folder } (folder.id)}
									<option value={folder.id}>{folder.name}</option>
								{/each}
							</select>
						</span>
					</label>
				{/if}
				<div class="cem-media-selection-actions">
					{#if selectionMode}
						<button
							type="button"
							class="cem-admin-btn cem-media-icon-btn"
							title="Déplacer vers le dossier sélectionné"
							aria-label="Déplacer"
							disabled={!selectedIds.length || bulkBusy}
							onclick={bulkMove}
						>
							<Icon name="route" size={14} />
						</button>
						<button
							type="button"
							class="cem-admin-btn cem-media-icon-btn"
							title="Copier les URLs"
							aria-label="Copier les URLs"
							disabled={!selectedIds.length}
							onclick={bulkCopyUrls}
						>
							<Icon name="link" size={14} />
						</button>
						<button
							type="button"
							class="cem-admin-btn is-danger cem-media-icon-btn"
							title="Supprimer"
							aria-label="Supprimer"
							disabled={!selectedIds.length || bulkBusy}
							onclick={bulkDelete}
						>
							<Icon name="trash" size={14} />
						</button>
						<button
							type="button"
							class="cem-admin-btn"
							disabled={!filteredItems.length}
							onclick={toggleSelectView}
						>
							<Icon name={allViewSelected ? 'x' : 'check-circle'} size={13} />
							{allViewSelected ? 'Désélectionner' : 'Tout sélectionner'}
						</button>
						<button
							type="button"
							class="cem-admin-btn cem-media-new-gallery-btn"
							disabled={!selectedImageIds.length}
							onclick={openNewGalleryFromSelection}
						>
							<Icon name="plus" size={13} /> Nouvelle galerie
						</button>
					{/if}
					{#if lastMove}
						<button
							type="button"
							class="cem-admin-btn"
							disabled={bulkBusy}
							onclick={undoMove}
						>
							Annuler le déplacement
						</button>
					{/if}
					<button
						type="button"
						class="cem-media-select-toggle shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full border font-medium transition {selectionMode
							? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
							: 'border-black/10 bg-white text-black-700 hover:bg-black-50'}"
						aria-pressed={selectionMode}
						onclick={toggleSelectionMode}
					>
						<Icon name="check" size={14} /> Sélectionner
					</button>
				</div>
			</div>
			{#if allViewSelected}
				<div class="cem-media-select-folder-line">
					<button type="button" class="cem-media-select-folder-link" onclick={selectAllFolderImages}>
						Sélectionner les {currentFolderTotal} image{currentFolderTotal > 1 ? 's' : ''}
						{currentFolder ? `du dossier ${currentFolder.name}` : 'du site'}
					</button>
				</div>
			{/if}

			<div class="mt-4 flex flex-wrap items-center justify-between gap-2">
				<p class="text-[0.68rem] text-black-500">
					{#if currentFolder}
						<span class="font-semibold text-black-700">{currentFolder.name}</span>
						<span class="mx-1">·</span>
						{#if currentFolder.created}
							Créé le {formatDateTime(currentFolder.created)}
							<span class="mx-1">·</span>
						{/if}
					{/if}
					{#if filteredItems.length > 0 || !showGalleries}
						<span class="font-semibold text-black-700">Médias</span>
						· {filteredItems.length} média{filteredItems.length > 1 ? 's' : ''}
						· {formatSize(currentSize)}
					{/if}
					{#if showGalleries}
						{#if filteredItems.length > 0}<span class="mx-1">·</span>{/if}
						<span class="font-semibold text-black-700">Galeries</span>
						· {filteredGalleries.length} galerie{filteredGalleries.length > 1 ? 's' : ''}
					{/if}
				</p>
				<p class="text-[0.68rem] font-medium text-black-500">
					{selectedIds.length} sélectionné{selectedIds.length > 1 ? 's' : ''}
				</p>
			</div>

			{#if loading}
				<p class="mt-6 text-center text-xs text-black-500">Chargement de la médiathèque…</p>
			{:else}
				{#if showGalleries && filteredGalleries.length > 0}
					<section class="mt-4">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div>
								<p class="text-[0.62rem] font-semibold uppercase tracking-[0.16em] text-black-500">
									Galeries
								</p>
								<p class="mt-0.5 text-[0.68rem] text-black-500">
									{filteredGalleries.length} galerie{filteredGalleries.length > 1 ? 's' : ''} · classées dans le dossier Galeries
								</p>
							</div>
						</div>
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
												decoding="async"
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
												<p class="mt-1 line-clamp-2 text-[0.68rem] leading-4 text-black-500">
													{gallery.description}
												</p>
											{/if}
											<p class="mt-1.5 text-[0.62rem] text-black-500">
												{gallery.autoplay !== false
													? `Lecture automatique toutes les ${Number(gallery.interval) || 2.5} s`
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
											<label
												class="inline-flex cursor-pointer items-center gap-1.5 text-[0.64rem] font-medium text-gray-700"
												title="Afficher la galerie dans la grille Réalisations"
											>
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
					</section>
				{/if}

				<section class="mt-4">
					{#if filteredItems.length === 0 && filteredGalleries.length === 0}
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
					{:else if filteredItems.length > 0}
						<div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
							{#each pagedItems as item (item.id)}
								{@const src = mediaUrl(item)}
								{@const selected = selectedIdSet.has(item.id)}
								{@const inShowcase = showcaseMediaIds.has(item.id)}
								<article class="cem-media-card flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-white {selected ? 'is-selected' : ''}">
									<div class="relative">
										<button
											type="button"
											class="group relative block aspect-[4/3] w-full overflow-hidden bg-black-100 p-0"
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
													class="h-full w-full object-cover"
													loading="lazy"
													decoding="async"
												/>
											{:else}
												<span class="flex h-full w-full items-center justify-center text-black-400">
													<Icon name="image" size={28} />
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
										</div>
										<div class="flex flex-wrap items-center gap-1.5 text-[0.62rem] text-black-500">
											<span class="inline-flex items-center gap-1 rounded-full bg-black-100 px-2 py-0.5">
												<Icon name="folder" size={11} />
												{folderName(item.folder || 'galeries')}
											</span>
											<span class="rounded-full bg-black-100 px-2 py-0.5">{formatSize(item.size)}</span>
											{#if item.width && item.height}
												<span class="rounded-full bg-black-100 px-2 py-0.5">{item.width}×{item.height}</span>
											{/if}
										</div>
										<div class="mt-auto flex items-center gap-1.5 pt-1">
											<button
												type="button"
												title="Modifier"
												aria-label="Modifier"
												class="rounded-full bg-gray-100 p-1.5 text-gray-700 hover:bg-gray-200"
												onclick={() => openEdit(item)}
											>
												<Icon name="edit" size={13} />
											</button>
											<button
												type="button"
												title="Copier l’URL"
												aria-label="Copier l’URL"
												class="rounded-full bg-gray-100 p-1.5 text-gray-700 hover:bg-gray-200"
												onclick={() => copyUrl(item)}
											>
												<Icon name="link" size={13} />
											</button>
											<label
												class="cem-media-ach-switch inline-flex cursor-pointer items-center gap-1 text-[0.62rem] font-medium text-gray-700"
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
												aria-label="Supprimer"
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
					{/if}
				</section>
			{/if}
		</div>

		<aside class="xl:sticky xl:top-20 xl:self-start">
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
						<span class="cem-media-folder-count">{items.length + galleries.length}</span>
					</button>
					{#each folderTree as { folder, depth } (folder.id)}
						<div
							class="cem-media-folder-row {folder.id === firstCustomRootId ? 'is-custom-root' : ''} {!folder.system ? 'has-actions' : ''}"
							style={`padding-left:${depth * 12}px`}
						>
							<button
								type="button"
								class="cem-media-folder-card {selectedFolder === folder.id ? 'is-active' : ''} {folder.system ? 'is-default' : ''}"
								onclick={() => selectFolder(folder.id)}
							>
								<Icon name="folder" size={14} class={folder.system ? 'cem-folder-icon-filled' : ''} />
								<span class="min-w-0 flex-1 truncate" title={folder.name}>{folder.name}</span>
								<span class="cem-media-folder-count">{folderTotalCount(folder.id)}</span>
							</button>
							{#if !folder.system}
								<div class="cem-media-folder-actions">
									<button
										type="button"
										class="cem-folder-action is-edit"
										title="Modifier le dossier"
										aria-label={`Modifier le dossier ${folder.name}`}
										onclick={() => openEditFolder(folder)}
									>
										<Icon name="edit" size={12} />
									</button>
									<button
										type="button"
										class="cem-folder-action is-delete"
										title="Supprimer le dossier"
										aria-label={`Supprimer le dossier ${folder.name}`}
										onclick={() => requestDeleteFolder(folder)}
									>
										<Icon name="trash" size={12} />
									</button>
								</div>
							{/if}
						</div>
					{/each}
				</div>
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

{#if folderDeleteTarget}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto w-full max-w-md rounded-2xl bg-white shadow-2xl">
			<header class="flex items-center justify-between border-b border-black/10 px-5 py-4">
				<div>
					<p class="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-black-500">Médiathèque</p>
					<h2 class="!m-0 text-lg font-semibold text-black-950" style="font-size:1.15rem;line-height:1.2">
						Supprimer le dossier
					</h2>
				</div>
				<button
					type="button"
					class="cem-modal-close rounded-full p-2"
					aria-label="Fermer"
					onclick={() => (folderDeleteTarget = null)}
				>
					<Icon name="x" size={18} />
				</button>
			</header>
			<div class="p-5">
				<p class="text-sm font-medium text-black-900">
					Supprimer le dossier « {folderDeleteTarget.name} » ?
				</p>
				<p class="mt-1.5 text-xs leading-5 text-black-500">
					Choisissez ce que vous souhaitez faire des images de ce dossier.
				</p>
				<div class="mt-4 grid gap-2">
					<button
						type="button"
						class="flex w-full items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-3 text-left transition hover:bg-blue-100/70 disabled:opacity-60"
						disabled={folderDeleting}
						onclick={() => confirmDeleteFolder(false)}
					>
						<Icon name="folder" size={16} class="mt-0.5 shrink-0 text-blue-700" />
						<span>
							<span class="block text-xs font-semibold text-blue-900">Conserver les images</span>
							<span class="mt-0.5 block text-[0.68rem] leading-4 text-blue-700">
								Elles seront déplacées vers « {folderMap.get(folderDeleteTarget.parent_id)?.name || 'Galeries'} ».
							</span>
						</span>
					</button>
					<button
						type="button"
						class="flex w-full items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-3 text-left transition hover:bg-red-100/70 disabled:opacity-60"
						disabled={folderDeleting}
						onclick={() => confirmDeleteFolder(true)}
					>
						<Icon name="trash" size={16} class="mt-0.5 shrink-0 text-red-700" />
						<span>
							<span class="block text-xs font-semibold text-red-900">Supprimer les images</span>
							<span class="mt-0.5 block text-[0.68rem] leading-4 text-red-700">
								Les images de ce dossier seront définitivement supprimées.
							</span>
						</span>
					</button>
				</div>
				<div class="mt-4 flex justify-end">
					<button
						type="button"
						class="rounded-full bg-gray-100 px-4 py-2 text-xs font-medium text-gray-800 hover:bg-gray-200"
						disabled={folderDeleting}
						onclick={() => (folderDeleteTarget = null)}
					>
						Annuler
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}

{#if galleryEditing}
	<div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm">
		<div class="my-auto flex h-[min(900px,94vh)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
			<header class="flex shrink-0 items-center justify-between border-b border-black/10 px-5 py-4">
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
			<form class="flex min-h-0 flex-1 flex-col gap-3 p-5" onsubmit={saveGallery}>
				<div class="grid shrink-0 gap-x-4 gap-y-3 sm:grid-cols-2">
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Titre *</span>
						<input
							type="text"
							required
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Ex. Réalisations des élèves"
							bind:value={galleryEditing.title}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Date</span>
						<input
							type="date"
							class="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							bind:value={galleryEditing.achievement_date}
						/>
					</label>
					<label class="block">
						<span class="mb-1 block text-xs font-medium text-black-700">Description (optionnelle)</span>
						<textarea
							rows="3"
							class="min-h-[84px] w-full resize-y rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-blue-500"
							placeholder="Texte affiché sous le diaporama"
							bind:value={galleryEditing.description}
						></textarea>
					</label>
					<div class="flex flex-wrap content-center items-center gap-x-4 gap-y-2">
						<label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-black-800">
							<span class="whitespace-nowrap">Lecture auto</span>
							<input type="checkbox" class="sr-only" bind:checked={galleryEditing.autoplay} />
							<span class="cem-switch-mini"></span>
						</label>
						<label class="inline-flex items-center gap-1.5 text-xs font-medium text-black-800">
							<span class="whitespace-nowrap">Intervalle</span>
							<input
								type="number"
								min="1.5"
								max="20"
								step="0.5"
								class="w-16 rounded-xl border border-black/10 px-2 py-1.5 text-sm outline-none focus:border-blue-500 disabled:opacity-50"
								disabled={!galleryEditing.autoplay}
								bind:value={galleryEditing.interval}
							/>
							<span class="text-black-500">s</span>
						</label>
						<label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-black-800">
							<span class="whitespace-nowrap">Réalisations</span>
							<input type="checkbox" class="sr-only" bind:checked={galleryEditing.in_achievements} />
							<span class="cem-switch-mini"></span>
						</label>
						<label class="inline-flex items-center gap-1.5 text-xs font-medium text-black-800">
							<span class="whitespace-nowrap">Effet</span>
							<select
								class="rounded-lg border border-black/10 bg-white px-2 py-1.5 text-xs outline-none focus:border-blue-500"
								bind:value={galleryEditing.effect}
							>
								<option value="slide">Slide</option>
								<option value="fade">Fondu</option>
							</select>
						</label>
						<label class="inline-flex items-center gap-1.5 text-xs font-medium text-black-800">
							<span class="whitespace-nowrap">Durée transition</span>
							<input
								type="number"
								min="150"
								max="5000"
								step="50"
								class="w-20 rounded-xl border border-black/10 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
								bind:value={galleryEditing.transition_duration}
							/>
							<span class="text-black-500">ms</span>
						</label>
					</div>
				</div>

				<div class="flex min-h-0 flex-1 flex-col rounded-2xl border border-black/10 p-3">
					{#if galleryEditing.images.length === 0}
						<p class="py-6 text-center text-xs text-black-500">Aucune image dans la galerie.</p>
					{:else}
						<div class="min-h-0 flex-1 overflow-y-auto pr-1">
							<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
								{#each galleryEditing.images as image, index (image.media_id || image.src)}
									<div class="cem-media-gallery-select is-selected">
										<div class="cem-media-gallery-thumb">
											<img src={image.src} alt={image.alt || ''} class="h-full w-full object-cover" />
											<div class="absolute right-1.5 top-1.5 z-10 flex gap-1">
												<button
													type="button"
													class="cem-gallery-control is-move"
													title="Déplacer vers le début / avant"
													aria-label="Déplacer l’image avant"
													disabled={index === 0}
													onclick={() => moveGalleryImage(index, -1)}
												>
													<Icon name="arrow-up" size={11} />
												</button>
												<button
													type="button"
													class="cem-gallery-control is-move"
													title="Déplacer vers la fin / après"
													aria-label="Déplacer l’image après"
													disabled={index === galleryEditing.images.length - 1}
													onclick={() => moveGalleryImage(index, 1)}
												>
													<Icon name="arrow-down" size={11} />
												</button>
											</div>
											<button
												type="button"
												class="cem-gallery-control is-remove"
												title="Retirer l’image"
												aria-label="Retirer l’image"
												onclick={() => removeGalleryImage(index)}
											>
												<Icon name="trash" size={12} />
											</button>
										</div>
									</div>
								{/each}
							</div>
						</div>
					{/if}
				</div>

				<div class="flex shrink-0 justify-end gap-2 border-t border-black/10 pt-3">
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
