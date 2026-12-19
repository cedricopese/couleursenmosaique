import { initRealtime } from '$server/realtime.js';
import { subscribeLive } from '$server/live-bus.js';

export const prerender = false;

/**
 * Flux SSE public : pousse en temps réel chaque modification du site
 * (contenus, réglages, thème, médias) à tous les visiteurs connectés.
 */
export async function GET({ request }) {
	initRealtime();

	const encoder = new TextEncoder();
	let cleanup = () => {};

	const stream = new ReadableStream({
		start(controller) {
			let closed = false;

			const write = (chunk) => {
				if (closed) return;
				try {
					controller.enqueue(encoder.encode(chunk));
				} catch {
					closed = true;
				}
			};

			write(`retry: 1500\n`);
			write(`event: ready\ndata: ${JSON.stringify({ ok: true, at: Date.now() })}\n\n`);

			const unsubscribe = subscribeLive((event) => {
				write(`event: live\ndata: ${JSON.stringify(event)}\n\n`);
			});

			const heartbeat = setInterval(() => {
				write(`: ping ${Date.now()}\n\n`);
			}, 15000);
			if (typeof heartbeat.unref === 'function') heartbeat.unref();

			const close = () => {
				if (closed) return;
				closed = true;
				clearInterval(heartbeat);
				unsubscribe();
				request.signal.removeEventListener('abort', close);
				try {
					controller.close();
				} catch {
					// déjà fermé
				}
			};

			cleanup = close;
			request.signal.addEventListener('abort', close, { once: true });
		},
		cancel() {
			cleanup();
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream; charset=utf-8',
			'cache-control': 'no-cache, no-transform',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		}
	});
}
