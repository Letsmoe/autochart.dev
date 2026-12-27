import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import type { Plugin } from 'vite';
import { addAssetHeaders } from './server/assetHeaders.js';

/** The same asset headers in `vite dev` and `vite preview` as in production. */
const assetHeaders: Plugin = {
	name: 'asset-headers',
	configureServer(server) {
		server.middlewares.use((request, response, next) => {
			addAssetHeaders(request, response);
			next();
		});
	},
	configurePreviewServer(server) {
		server.middlewares.use((request, response, next) => {
			addAssetHeaders(request, response);
			next();
		});
	}
};

export default defineConfig({
	plugins: [
		assetHeaders,
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					// WebAssembly for generation; Turnstile is Cloudflare's bot check. Google's addresses are for its
					// sign-in banner, see `googleBanner.ts`
					'script-src': [
						'self',
						'wasm-unsafe-eval',
						'blob:',
						'https://challenges.cloudflare.com',
						'https://accounts.google.com/gsi/client'
					],
					'style-src': ['self', 'unsafe-inline', 'https://accounts.google.com/gsi/style'],
					'img-src': ['self', 'data:', 'blob:'],
					'media-src': ['self', 'blob:'],
					'font-src': ['self', 'data:'],
					// PostHog takes the usage statistics, see `src/lib/analytics`
					'connect-src': [
						'self',
						'blob:',
						'data:',
						'https://eu.i.posthog.com',
						'https://accounts.google.com/gsi/'
					],
					'worker-src': ['self', 'blob:'],
					'frame-src': ['https://challenges.cloudflare.com', 'https://accounts.google.com/gsi/'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['none']
				}
			}
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}', 'tests/unit/**/*.test.ts'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			},
			{
				// Needs the database and mail catcher of compose.dev.yaml
				extends: './vite.config.ts',
				test: {
					name: 'integration',
					environment: 'node',
					include: ['tests/integration/**/*.test.ts'],
					expect: { requireAssertions: false },
					testTimeout: 30_000,
					hookTimeout: 60_000
				}
			}
		]
	}
});
