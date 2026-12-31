/**
 * Renders the pictures of the lessons into src/lib/assets/lessons/ from their own clips:
 * `node tools/lesson-pictures/render.mjs [lesson …]`, all lessons without arguments.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const projectDirectory = resolve(import.meta.dirname, '../..');
const pictureDirectory = join(projectDirectory, 'src/lib/assets/lessons');
const emptyPagePath = '/lesson-pictures';

/** A blank page of the same origin as the modules it imports. */
const emptyPage = {
	name: 'lesson-pictures-page',
	configureServer(server) {
		server.middlewares.use(emptyPagePath, (request, response) => {
			response.setHeader('Content-Type', 'text/html');
			response.end('<!doctype html><title>Lesson pictures</title>');
		});
	}
};

async function renderInPage(page, ids) {
	return page.evaluate(async (wanted) => {
		const { renderLessons } = await import('/tools/lesson-pictures/renderLessons.js');
		return renderLessons(wanted);
	}, ids);
}

async function writePictures(pictures) {
	await mkdir(pictureDirectory, { recursive: true });
	for (const { name, dataUrl } of pictures) {
		const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
		await writeFile(join(pictureDirectory, `${name}.webp`), bytes);
		console.log(name, `${(bytes.length / 1000).toFixed(1)} kB`);
	}
}

const cacheDirectory = await mkdtemp(join(tmpdir(), 'lesson-pictures-'));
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
