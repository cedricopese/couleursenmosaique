import { browser } from '$app/environment';

// Préchargement des images du contenu : les images de la page cible sont
// téléchargées (et décodées quand c'est possible) pendant l'animation de sortie
// puis avant l'animation d'entrée, afin qu'aucune image n'apparaisse en retard.

const pending = new Map();
let initialPreloadPromise = null;

function absoluteUrl(src) {
	if (typeof src !== 'string') return '';
	const raw = src.trim();
	if (!raw) return '';
	try {
		return new URL(raw, window.location.href).href;
	} catch {
		return '';
	}
}

/** Extrait récursivement les URLs d'images d'un document de page (blocs). */
export function collectDocImageUrls(doc, site = null) {
	const urls = new Set();
	const galleries = Array.isArray(site?.galleries) ? site.galleries : [];
	const visit = (node, depth = 0) => {
		if (!node || depth > 8) return;
		if (Array.isArray(node)) {
			for (const item of node) visit(item, depth + 1);
			return;
		}
		if (typeof node !== 'object') return;
		if (typeof node.src === 'string' && node.src.trim()) urls.add(node.src.trim());
		if (node.type === 'slideshow' && node.gallery_id) {
			const gallery = galleries.find((item) => item?.id === node.gallery_id);
			for (const image of gallery?.images || []) {
				if (typeof image?.src === 'string' && image.src.trim()) urls.add(image.src.trim());
			}
		}
		for (const value of Object.values(node)) visit(value, depth + 1);
	};
	visit(doc?.blocks);
	return Array.from(urls);
}

/** Précharge une image et résout lorsqu'elle est chargée/décodée (ou en erreur). */
export function preloadImage(src) {
	if (!browser) return Promise.resolve('');
	const href = absoluteUrl(src);
	if (!href) return Promise.resolve('');
	if (pending.has(href)) return pending.get(href);
	const promise = new Promise((resolve) => {
		const img = new Image();
		let settled = false;
		const finish = () => {
			if (settled) return;
			settled = true;
			resolve(href);
		};
		const decodeThenFinish = () => {
			if (typeof img.decode === 'function') img.decode().then(finish, finish);
			else finish();
		};
		img.decoding = 'async';
		img.onload = decodeThenFinish;
		img.onerror = finish;
		img.src = href;
		if (img.complete) decodeThenFinish();
	});
	pending.set(href, promise);
	return promise;
}

/** Précharge une liste d'images avec un délai maximum pour ne pas bloquer la page. */
export function preloadImages(urls, { timeout = 2000 } = {}) {
	if (!browser) return Promise.resolve([]);
	const list = Array.from(new Set((urls || []).map(absoluteUrl).filter(Boolean)));
	if (!list.length) return Promise.resolve([]);
	const all = Promise.all(list.map((url) => preloadImage(url)));
	if (!timeout || timeout <= 0) return all;
	return Promise.race([
		all,
		new Promise((resolve) => {
			window.setTimeout(() => resolve(list), timeout);
		})
	]);
}

// Promesse partagée (premier chargement) entre PageView et Header pour que
// l'animation du header et celle du contenu démarrent une fois les images prêtes.
export function setInitialPageImagesPromise(promise) {
	initialPreloadPromise = promise && typeof promise.then === 'function' ? promise : null;
	return initialPreloadPromise;
}

export function whenInitialPageImagesReady() {
	return initialPreloadPromise || Promise.resolve([]);
}
