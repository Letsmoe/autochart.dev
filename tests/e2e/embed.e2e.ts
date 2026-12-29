import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createGeneratedUpload } from '../support/generatedUpload';
import { publishLevel } from '../support/publishing';

/** Another website, on an address of its own, which holds whatever HTML it is given. */
async function startOtherWebsite(page: () => string): Promise<{ address: string; server: Server }> {
	const server = createServer((_request, response) => {
		response.setHeader('Content-Type', 'text/html; charset=utf-8');
		response.end(`<!doctype html><title>Another website</title>${page()}`);
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as AddressInfo;
	return { address: `http://127.0.0.1:${port}`, server };
}

/** Runs in every page: storage as a browser forbids it to a frame of another website. */
function forbidStorageInFrames(): void {
	if (window === window.top) return;
	for (const name of ['localStorage', 'sessionStorage']) {
		Object.defineProperty(window, name, {
			get: () => {
				throw new DOMException('Storage is forbidden.', 'SecurityError');
			}
		});
	}
}

test('play a level on another website', async ({ newContext }) => {
	test.setTimeout(90_000);
	const run = Date.now().toString(36);
	const title = `Paper <Lantern> "${run}"`;
	const author = await (await newContext()).newPage();
	await joinAndConfirm(author, 'Lantern Maker', `embed-${run}@example.org`);
	const upload = await createGeneratedUpload(`Lantern ${run}`);
	const levelPath = await publishLevel(author, title, '', upload);
	const embedPath = `/embed${levelPath}`;
	let code = '';

	await test.step('the level page offers the code and tags for link cards', async () => {
		await author.getByRole('button', { name: 'Share', exact: true }).click();
		code = await author.getByRole('textbox', { name: 'Embed code' }).inputValue();
		expect(code).toContain(`${embedPath}"`);
		expect(code).toContain('&lt;Lantern&gt;');
		await author.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await author.getByRole('button', { name: 'Copy code' }).click();
		await expect(author.getByRole('button', { name: 'Copied' })).toBeVisible();

		const meta = (name: string) => author.locator(`meta[property="${name}"]`);
		await expect(meta('og:title')).toHaveAttribute('content', title);
		await expect(meta('og:description')).toHaveAttribute('content', 'by Lantern Maker');
		await expect(meta('og:image')).toHaveAttribute('content', /^http.+\/api\/files\/\w+\.jpg$/);
	});

	await test.step('oEmbed describes it, for addresses of this site only', async () => {
		const discovery = author.locator('link[type="application/json+oembed"]');
		const oEmbedUrl = String(await discovery.getAttribute('href'));
		const response = await author.request.get(oEmbedUrl);
		expect(await response.json()).toMatchObject({
			type: 'rich',
			title,
			width: 640,
			height: 360,
			html: code
		});
		const foreign = encodeURIComponent(`https://elsewhere.example${levelPath}`);
		expect((await author.request.get(`/oembed?url=${foreign}`)).status()).toBe(404);
		const xml = oEmbedUrl.replace('format=json', 'format=xml');
		expect((await author.request.get(xml)).status()).toBe(501);
	});

	await test.step('only the embed page may be framed', async () => {
		const embed = await author.request.get(embedPath);
		expect(embed.headers()['x-frame-options']).toBeUndefined();
		expect(embed.headers()['content-security-policy']).toContain('frame-ancestors *');
		const page = await author.request.get(levelPath);
		expect(page.headers()['x-frame-options']).toBe('DENY');
		expect(page.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
	});

	const levelUrl = new URL(levelPath, author.url()).href;
	const embedUrl = new URL(embedPath, author.url()).href;
	let framed = code;
	const website = await startOtherWebsite(() => framed);
	const context = await newContext();
	await context.addInitScript(forbidStorageInFrames);
	const visitor = await context.newPage();
	const archiveRequests: string[] = [];
	visitor.on('request', (request) => {
		if (request.url().includes('/archive')) archiveRequests.push(request.url());
	});

	await test.step('it plays there after a press, without storage or account', async () => {
		await visitor.goto(website.address);
		const frame = visitor.frameLocator('iframe');
		await expect(frame.getByRole('heading', { name: title })).toBeVisible();
		await expect(frame.getByText('Mapped by Lantern Maker')).toBeVisible();
		await expect(frame.getByText('AI Generated')).toBeVisible();
		const difficulty = frame.getByRole('combobox', { name: 'Difficulty' });
		await expect(difficulty).toHaveValue('Standard/ExpertPlus');
		await difficulty.selectOption('Standard/Expert');
		await expect(frame.locator('form')).toHaveCount(0);
		const link = frame.getByRole('link', { name: 'Open on AutoChart' });
		await expect(link).toHaveAttribute('target', '_blank');
		await expect(link).toHaveAttribute('rel', 'noopener');
		await visitor.waitForLoadState('networkidle');
		expect(archiveRequests).toEqual([]);

		await frame.getByRole('button', { name: 'Show preview' }).click();
		const preview = frame.getByRole('region', { name: 'Level preview' });
		const position = preview.getByRole('slider', { name: 'Position' });
		await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThan(0.5);
		await preview.getByRole('button', { name: 'Pause' }).click();
		await expect(preview.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
	});

	await test.step('the level page stays out of frames', async () => {
		framed = `<iframe src="${levelUrl}" width="640" height="360"></iframe>`;
		const refused = visitor.waitForEvent('console', (message) =>
			message.text().includes('frame-ancestors')
		);
		await visitor.goto(website.address);
		await refused;
		await expect(visitor.frameLocator('iframe').getByRole('heading')).toHaveCount(0);
	});

	await test.step('a level that is no longer published is gone from the frame', async () => {
		await author.goto(levelPath);
		await author.getByText('Edit details').click();
		await author.getByRole('combobox', { name: 'Visibility' }).selectOption('draft');
		await author.getByRole('button', { name: 'Save' }).click();
		await expect(author.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);

		framed = `<iframe src="${embedUrl}" width="640" height="360"></iframe>`;
		await visitor.goto(website.address);
		const frame = visitor.frameLocator('iframe');
		await expect(frame.getByRole('alert')).toHaveText('There is no such level.');
		expect((await visitor.request.get(embedPath)).status()).toBe(404);
		const address = encodeURIComponent(levelUrl);
		expect((await visitor.request.get(`/oembed?url=${address}`)).status()).toBe(404);
	});

	website.server.close();
});
