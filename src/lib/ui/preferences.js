const STORAGE_KEY = 'cem_ui_preferences_v1';

function storageAvailable() {
	return typeof window !== 'undefined' && Boolean(window.localStorage);
}

export function readUiPreferences() {
	if (!storageAvailable()) return {};
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
	} catch {
		return {};
	}
}

export function getUiPreference(key, fallback = null) {
	const prefs = readUiPreferences();
	return Object.prototype.hasOwnProperty.call(prefs, key) ? prefs[key] : fallback;
}

export function setUiPreference(key, value) {
	if (!storageAvailable()) return;
	try {
		const prefs = readUiPreferences();
		if (prefs[key] === value) return;
		prefs[key] = value;
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
	} catch {
		// stockage indisponible ou plein : la préférence reste simplement en mémoire
	}
}

export function setUiPreferences(patch = {}) {
	if (!storageAvailable()) return;
	try {
		const prefs = readUiPreferences();
		let changed = false;
		for (const [key, value] of Object.entries(patch)) {
			if (prefs[key] === value) continue;
			prefs[key] = value;
			changed = true;
		}
		if (changed) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
	} catch {
		// stockage indisponible ou plein
	}
}
