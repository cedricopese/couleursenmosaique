import { DEFAULT_SITE_DATA } from '../../scripts/content-data.mjs';

export const DEFAULT_SETTINGS = structuredClone(DEFAULT_SITE_DATA);

export function mergeSettings(base, patch) {
	const out = structuredClone(base);
	if (!patch || typeof patch !== 'object') return out;
	for (const [key, value] of Object.entries(patch)) {
		if (value === undefined || value === null) continue;
		if (Array.isArray(value)) {
			out[key] = structuredClone(value);
		} else if (typeof value === 'object') {
			out[key] = { ...(out[key] && typeof out[key] === 'object' ? out[key] : {}), ...structuredClone(value) };
		} else {
			out[key] = value;
		}
	}
	return out;
}
