import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	ssr: {
		noExternal: ['imapflow', 'mailparser', 'nodemailer']
	},
	server: {
		port: 5200,
		strictPort: false,
		proxy: {
			'/pb': {
				target: 'http://127.0.0.1:8090',
				changeOrigin: true,
				rewrite: (path) => path.replace(/^\/pb/, '')
			}
		}
	}
});
