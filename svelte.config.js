import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const base = String(process.env.BASE_PATH || '').replace(/\/+$/, '');
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter({ out: 'build' }),
		paths: {
			base,
			// URLs absolues pour les assets (_app, images, polices) : plus aucune
			// dépendance à la profondeur de la route ou à un slash final.
			relative: false
		},
		alias: {
			$components: 'src/lib/components',
			$server: 'src/lib/server'
		},
		csp: {
			mode: 'auto',
			directives: {
				'default-src': ['self'],
				'img-src': ['self', 'data:', 'blob:', 'https:'],
				'style-src': ['self', 'unsafe-inline'],
				'font-src': ['self', 'data:'],
				'script-src': [
					'self',
					'unsafe-inline',
					'https://www.googletagmanager.com',
					'https://challenges.cloudflare.com'
				],
				'connect-src': ['self', 'https:', 'https://challenges.cloudflare.com'],
				'frame-src': [
					'self',
					'https://www.googletagmanager.com',
					'https://challenges.cloudflare.com'
				],
				'frame-ancestors': ['none'],
				'base-uri': ['self'],
				'form-action': ['self']
			}
		}
	}
};

export default config;
