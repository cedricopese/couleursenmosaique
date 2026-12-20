/**
 * État de la vue « Mosaïque du logo » : affichée uniquement lorsqu'elle est
 * activée (bouton dans Animations > Mosaïque), comme l'aperçu live de l'intro.
 */
export const mosaicLogoView = $state({
	active: false,
	version: 0
});

export function openMosaicLogoView() {
	mosaicLogoView.active = true;
	mosaicLogoView.version += 1;
}

export function closeMosaicLogoView() {
	if (!mosaicLogoView.active) return;
	mosaicLogoView.active = false;
}

export function toggleMosaicLogoView() {
	if (mosaicLogoView.active) closeMosaicLogoView();
	else openMosaicLogoView();
}

export function replayMosaicLogoView() {
	if (!mosaicLogoView.active) {
		mosaicLogoView.active = true;
	}
	mosaicLogoView.version += 1;
}
