/**
 * Renders the still pictures of the menu's room for touch screens into src/lib/assets/menu/:
 * `node tools/menu-pictures/render.mjs`. To run after a change to `src/lib/menu/` or the logo.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const projectDirectory = resolve(import.meta.dirname, '../..');
const pictureDirectory = join(projectDirectory, 'src/lib/assets/menu');
const emptyPagePath = '/menu-pictures';

/** A blank page of the same origin as the modules it imports. */
const emptyPage = {
	name: 'menu-pictures-page',
	configureServer(server) {
		server.middlewares.use(emptyPagePath, (request, response) => {
			response.setHeader('Content-Type', 'text/html');
			response.end('<!doctype html><title>Menu pictures</title>');
		});
	}
};

const cacheDirectory = await mkdtemp(join(tmpdir(), 'menu-pictures-'));
const server = await createServer({
	root: projectDirectory,
	configFile: false,
	cacheDir: cacheDirectory,
	plugins: [emptyPage],
	server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
	logLevel: 'warn'
});
await server.listen();
const browser = await chromium.launch({
	args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist']
});
try {
	// `MenuScene` draws at most 1.25 pixels for each pixel of the page
	const page = await browser.newPage({ deviceScaleFactor: 1.25 });
	page.on('pageerror', (error) => console.error(error.message));
	const { port } = server.httpServer.address();
	await page.goto(`http://127.0.0.1:${port}${emptyPagePath}`);
	const pictures = await page.evaluate(async () => {
		const { renderMenu } = await import('/tools/menu-pictures/renderMenu.js');
		return renderMenu();
	});
	await mkdir(pictureDirectory, { recursive: true });
	for (const { name, dataUrl } of pictures) {
		const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
		await writeFile(join(pictureDirectory, `${name}.webp`), bytes);
		console.log(name, `${(bytes.length / 1000).toFixed(1)} kB`);
	}
} finally {
	await browser.close();
	await server.close();
	await rm(cacheDirectory, { recursive: true, force: true });
}
