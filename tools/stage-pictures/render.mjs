/**
 * Renders the pictures of the stage picker into src/lib/assets/stages/ from the site's own stage models:
 * `node tools/stage-pictures/render.mjs [environment …]`, all stages without arguments.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const projectDirectory = resolve(import.meta.dirname, '../..');
const pictureDirectory = join(projectDirectory, 'src/lib/assets/stages');
const emptyPagePath = '/stage-pictures';

/** A blank page of the same origin as the modules it imports. */
const emptyPage = {
	name: 'stage-pictures-page',
	configureServer(server) {
		server.middlewares.use(emptyPagePath, (request, response) => {
			response.setHeader('Content-Type', 'text/html');
			response.end('<!doctype html><title>Stage pictures</title>');
		});
	}
};

async function renderInPage(page, environmentNames) {
	return page.evaluate(async (wanted) => {
		const { renderStages } = await import('/tools/stage-pictures/renderStages.js');
		return renderStages(wanted);
	}, environmentNames);
}

async function writePictures(pictures) {
	await mkdir(pictureDirectory, { recursive: true });
	for (const { environmentName, dataUrl } of pictures) {
		const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
		await writeFile(join(pictureDirectory, `${environmentName}.webp`), bytes);
		console.log(environmentName, `${(bytes.length / 1000).toFixed(1)} kB`);
	}
}

const cacheDirectory = await mkdtemp(join(tmpdir(), 'stage-pictures-'));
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
	const page = await browser.newPage({ deviceScaleFactor: 1 });
	page.on('pageerror', (error) => console.error(error.message));
	const { port } = server.httpServer.address();
	await page.goto(`http://127.0.0.1:${port}${emptyPagePath}`);
	await writePictures(await renderInPage(page, process.argv.slice(2)));
} finally {
	await browser.close();
	await server.close();
	await rm(cacheDirectory, { recursive: true, force: true });
}
