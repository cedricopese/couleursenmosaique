/**
 * Bus d'événements temps réel côté serveur.
 * Les événements proviennent de la souscription PocketBase Realtime et sont
 * rediffusés aux navigateurs connectés via le flux SSE `/api/live`.
 */

const subscribers = new Set();

export function subscribeLive(listener) {
	if (typeof listener !== 'function') return () => {};
	subscribers.add(listener);
	return () => subscribers.delete(listener);
}

export function broadcastLive(event) {
	if (!event || typeof event !== 'object') return;
	for (const listener of Array.from(subscribers)) {
		try {
			listener(event);
		} catch {
			// un abonné déconnecté ne doit jamais interrompre les autres
		}
	}
}

export function liveSubscriberCount() {
	return subscribers.size;
}
