import { pbCreate, pbDelete, pbList, pbUpdate } from './pb.js';
import {
	DEFAULT_MEDIA_FOLDERS,
	MAX_MEDIA_FOLDER_DEPTH,
	folderDepthMap,
	getDescendantFolderIds,
	normalizeMediaFolders,
	slugifyMediaFolderId
} from '$lib/media-folders.js';

const FOLDERS_KEY = 'media_folders';
const MEDIA_COLLECTION = 'media';

function cleanText(value, max = 160) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

function httpError(message, status = 400) {
	const error = new Error(message);
	error.status = status;
	return error;
}

async function fetchAll(collection, query = {}) {
	const items = [];
	let page = 1;
	for (;;) {
		const res = await pbList(collection, { ...query, page, perPage: 500 });
		const batch = res?.items || [];
		items.push(...batch);
		if (!batch.length || page >= Number(res?.totalPages || 1)) break;
		page += 1;
	}
	return items;
}

async function findFoldersRow() {
	const rows = await pbList('site_data', {
		perPage: 1,
		filter: `key = "${FOLDERS_KEY}"`
	});
	return rows?.items?.[0] || null;
}

async function persistFolders(folders) {
	const normalized = normalizeMediaFolders(folders);
	const row = await findFoldersRow();
	if (row) {
		await pbUpdate('site_data', row.id, { key: FOLDERS_KEY, published: normalized });
	} else {
		await pbCreate('site_data', { key: FOLDERS_KEY, published: normalized });
	}
	return normalized;
}

/**
 * Charge les dossiers et crée automatiquement un dossier pour les anciennes
 * valeurs texte de `media.folder` qui ne correspondraient à aucun dossier.
 */
export async function getMediaFolders({ syncMedia = true } = {}) {
	const row = await findFoldersRow();
	let folders = normalizeMediaFolders(row?.published);
	let changed = !row;
	const nowIso = new Date().toISOString();
	folders = folders.map((folder) => {
		if (folder.created) return folder;
		changed = true;
		return { ...folder, created: nowIso };
	});
	if (syncMedia) {
		const media = await fetchAll(MEDIA_COLLECTION).catch(() => []);
		const used = new Set(folders.map((folder) => folder.id));
		for (const item of media) {
			const raw = cleanText(item.folder, 80);
			if (!raw) continue;
			if (used.has(raw)) continue;
			const existingByName = folders.find(
				(folder) => folder.name.toLowerCase() === raw.toLowerCase()
			);
			if (existingByName) {
				if (String(item.folder || '') !== existingByName.id) {
					await pbUpdate(MEDIA_COLLECTION, item.id, { folder: existingByName.id }).catch(() => {});
				}
				continue;
			}
			const id = slugifyMediaFolderId(raw, `dossier-${folders.length + 1}`);
			const name = raw.charAt(0).toUpperCase() + raw.slice(1);
			folders.push({
				id: used.has(id) ? `${id}-${folders.length + 1}` : id,
				name,
				parent_id: '',
				system: false,
				created: new Date().toISOString()
			});
			used.add(folders[folders.length - 1].id);
			changed = true;
			if (String(item.folder || '') !== folders[folders.length - 1].id) {
				await pbUpdate(MEDIA_COLLECTION, item.id, { folder: folders[folders.length - 1].id }).catch(
					() => {}
				);
			}
		}
		if (changed) folders = await persistFolders(folders);
	}
	return normalizeMediaFolders(folders);
}

export async function createMediaFolder({ name, parent_id = '' } = {}) {
	const cleanName = cleanText(name, 160);
	if (!cleanName) throw httpError('Le nom du dossier est obligatoire.', 400);
	const folders = await getMediaFolders({ syncMedia: false });
	const parentId = cleanText(parent_id, 80);
	const parent = parentId ? folders.find((folder) => folder.id === parentId) : null;
	if (parentId && !parent) throw httpError('Dossier parent introuvable.', 400);
	const depth = parent ? (folderDepthMap(folders).get(parent.id) || 0) + 1 : 0;
	if (depth > MAX_MEDIA_FOLDER_DEPTH - 1) {
		throw httpError(`La hiérarchie est limitée à ${MAX_MEDIA_FOLDER_DEPTH} niveaux.`, 400);
	}
	const used = new Set(folders.map((folder) => folder.id));
	const baseId = slugifyMediaFolderId(cleanName, 'dossier');
	let id = baseId;
	let counter = 2;
	while (used.has(id)) {
		id = `${baseId}-${counter}`;
		counter += 1;
	}
	const folder = {
		id,
		name: cleanName,
		parent_id: parent?.id || '',
		system: false,
		created: new Date().toISOString()
	};
	const next = await persistFolders([...folders, folder]);
	return { folder: next.find((item) => item.id === id) || folder, folders: next };
}

export async function updateMediaFolder({ id, name, parent_id } = {}) {
	const folderId = cleanText(id, 80);
	if (!folderId) throw httpError('Dossier introuvable.', 404);
	const folders = await getMediaFolders({ syncMedia: false });
	const current = folders.find((folder) => folder.id === folderId);
	if (!current) throw httpError('Dossier introuvable.', 404);
	const nextName = name === undefined ? current.name : cleanText(name, 160);
	if (!nextName) throw httpError('Le nom du dossier est obligatoire.', 400);
	let nextParent = parent_id === undefined ? current.parent_id : cleanText(parent_id, 80);
	if (current.system) {
		nextParent = '';
	}
	if (nextParent) {
		if (nextParent === folderId) throw httpError('Un dossier ne peut pas être son propre parent.', 400);
		const parent = folders.find((folder) => folder.id === nextParent);
		if (!parent) throw httpError('Dossier parent introuvable.', 400);
		const descendants = getDescendantFolderIds(folders, folderId);
		if (descendants.has(nextParent)) {
			throw httpError('Un dossier ne peut pas être déplacé dans ses propres sous-dossiers.', 400);
		}
		const depths = folderDepthMap(folders);
		const parentDepth = depths.get(parent.id) || 0;
		let maxChildDepth = 0;
		for (const childId of descendants) {
			maxChildDepth = Math.max(maxChildDepth, (depths.get(childId) || 0) - (depths.get(folderId) || 0));
		}
		if (parentDepth + 1 + maxChildDepth > MAX_MEDIA_FOLDER_DEPTH - 1) {
			throw httpError(`La hiérarchie est limitée à ${MAX_MEDIA_FOLDER_DEPTH} niveaux.`, 400);
		}
	}
	const next = await persistFolders(
		folders.map((folder) =>
			folder.id === folderId
				? { ...folder, name: nextName, parent_id: nextParent || '', system: Boolean(folder.system) }
				: folder
		)
	);
	return { folder: next.find((folder) => folder.id === folderId), folders: next };
}

export async function deleteMediaFolder({ id, delete_images = false } = {}) {
	const folderId = cleanText(id, 80);
	if (!folderId) throw httpError('Dossier introuvable.', 404);
	const folders = await getMediaFolders({ syncMedia: false });
	const current = folders.find((folder) => folder.id === folderId);
	if (!current) throw httpError('Dossier introuvable.', 404);
	if (current.system || DEFAULT_MEDIA_FOLDERS.some((folder) => folder.id === folderId)) {
		throw httpError('Ce dossier par défaut ne peut pas être supprimé.', 400);
	}
	const fallbackId = current.parent_id || 'galeries';
	const nextFolders = folders
		.filter((folder) => folder.id !== folderId)
		.map((folder) => (folder.parent_id === folderId ? { ...folder, parent_id: fallbackId } : folder));
	const saved = await persistFolders(nextFolders);
	const media = await fetchAll(MEDIA_COLLECTION).catch(() => []);
	let moved = 0;
	let deleted = 0;
	for (const item of media) {
		if (String(item.folder || '') !== folderId) continue;
		try {
			if (delete_images) {
				await pbDelete(MEDIA_COLLECTION, item.id);
				deleted += 1;
			} else {
				await pbUpdate(MEDIA_COLLECTION, item.id, { folder: fallbackId });
				moved += 1;
			}
		} catch (error) {
			console.warn(
				delete_images
					? '[médiathèque] suppression image impossible :'
					: '[médiathèque] déplacement image impossible :',
				error?.message || error
			);
		}
	}
	return { folders: saved, moved, deleted, fallback_id: fallbackId };
}
