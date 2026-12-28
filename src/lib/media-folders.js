/**
 * Dossiers de la médiathèque (hiérarchie jusqu'à 4 niveaux).
 * Les dossiers par défaut ne peuvent pas être supprimés.
 */

export const MAX_MEDIA_FOLDER_DEPTH = 4;

export const DEFAULT_MEDIA_FOLDERS = [
	{ id: 'realisations', name: 'Réalisations', parent_id: '', system: true, created: '' },
	{ id: 'galeries', name: 'Galeries', parent_id: '', system: true, created: '' },
	{ id: 'boutique', name: 'Boutique', parent_id: '', system: true, created: '' }
];

export const SYSTEM_MEDIA_FOLDER_IDS = DEFAULT_MEDIA_FOLDERS.map((folder) => folder.id);

function cleanText(value, max = 160) {
	return String(value ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
		.trim()
		.slice(0, max);
}

export function slugifyMediaFolderId(value, fallback = 'dossier') {
	const slug = String(value ?? '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
	return slug || fallback;
}

function uniqueFolderId(base, used) {
	const root = slugifyMediaFolderId(base, 'dossier');
	let candidate = root;
	let counter = 2;
	while (used.has(candidate)) {
		candidate = `${root}-${counter}`;
		counter += 1;
	}
	used.add(candidate);
	return candidate;
}

export function folderDepthMap(folders) {
	const list = Array.isArray(folders) ? folders : [];
	const byId = new Map(list.map((folder) => [String(folder.id), folder]));
	const depths = new Map();
	const visiting = new Set();
	const depthOf = (id) => {
		if (depths.has(id)) return depths.get(id);
		if (visiting.has(id)) return 0;
		const folder = byId.get(id);
		if (!folder) return 0;
		visiting.add(id);
		const parentId = String(folder.parent_id || '');
		const depth = parentId && byId.has(parentId) ? Math.min(MAX_MEDIA_FOLDER_DEPTH - 1, depthOf(parentId) + 1) : 0;
		visiting.delete(id);
		depths.set(id, depth);
		return depth;
	};
	for (const folder of list) depthOf(String(folder.id));
	return depths;
}

export function normalizeMediaFolders(input) {
	const list = Array.isArray(input) ? input : [];
	const used = new Set();
	const folders = [];
	const defaultsById = new Map(DEFAULT_MEDIA_FOLDERS.map((folder) => [folder.id, folder]));
	for (const def of DEFAULT_MEDIA_FOLDERS) {
		const incoming = list.find((item) => item && String(item.id) === def.id);
		used.add(def.id);
		folders.push({
			id: def.id,
			name: cleanText(incoming?.name, 160) || def.name,
			parent_id: '',
			system: true,
			created: cleanText(incoming?.created, 40) || ''
		});
	}
	for (const item of list) {
		if (!item || typeof item !== 'object') continue;
		const rawId = cleanText(item.id, 80);
		if (!rawId || defaultsById.has(rawId)) continue;
		const name = cleanText(item.name || rawId, 160);
		if (!name) continue;
		const id = used.has(rawId) ? uniqueFolderId(rawId, used) : rawId;
		if (id !== rawId) used.add(id);
		folders.push({
			id,
			name,
			parent_id: cleanText(item.parent_id, 80),
			system: false,
			created: cleanText(item.created, 40)
		});
	}
	const ids = new Set(folders.map((folder) => folder.id));
	for (const folder of folders) {
		if (!folder.parent_id || !ids.has(folder.parent_id) || folder.parent_id === folder.id) {
			folder.parent_id = '';
		}
	}
	// Corrige les cycles et limite la profondeur à 4 niveaux.
	const byId = new Map(folders.map((folder) => [folder.id, folder]));
	for (const folder of folders) {
		const visited = new Set([folder.id]);
		let current = folder;
		let depth = 0;
		while (current?.parent_id) {
			const parent = byId.get(current.parent_id);
			if (!parent || visited.has(parent.id)) {
				folder.parent_id = '';
				break;
			}
			visited.add(parent.id);
			depth += 1;
			if (depth >= MAX_MEDIA_FOLDER_DEPTH) {
				if (current === folder) folder.parent_id = '';
				else current.parent_id = '';
				break;
			}
			current = parent;
		}
	}
	return folders;
}

export function getFolderDepth(folders, folderId) {
	return folderDepthMap(folders).get(String(folderId || '')) || 0;
}

export function getDescendantFolderIds(folders, folderId) {
	const target = String(folderId || '');
	const children = new Map();
	for (const folder of folders) {
		const parent = String(folder.parent_id || '');
		if (!children.has(parent)) children.set(parent, []);
		children.get(parent).push(String(folder.id));
	}
	const out = new Set();
	const stack = [...(children.get(target) || [])];
	while (stack.length) {
		const id = stack.pop();
		if (out.has(id)) continue;
		out.add(id);
		for (const child of children.get(id) || []) stack.push(child);
	}
	return out;
}

export function folderHasMaxDepth(folders, folderId) {
	const descendants = getDescendantFolderIds(folders, folderId);
	let max = getFolderDepth(folders, folderId);
	for (const id of descendants) max = Math.max(max, getFolderDepth(folders, id));
	return max >= MAX_MEDIA_FOLDER_DEPTH - 1;
}
