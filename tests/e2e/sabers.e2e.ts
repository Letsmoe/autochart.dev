import type { Page } from '@playwright/test';
import { grantAdmin, joinAndConfirm, newestMailText } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createGlb } from '../support/saberFixture';

function chooseFile(page: Page, content: Uint8Array) {
	return page.getByLabel('Saber file').setInputFiles({
		name: 'saber.glb',
		mimeType: 'model/gltf-binary',
		buffer: Buffer.from(content)
	});
}

/** To tell whether what is drawn has changed. */
async function pictureOf(page: Page): Promise<string> {
	const picture = await page.getByRole('group', { name: 'The saber in 3D' }).screenshot();
	return picture.toString('base64');
}

test('publish a saber, find it, try colours, report and hide it @draws3d', async ({
	newContext
}) => {
	test.setTimeout(120_000);
	const run = Date.now().toString(36);
	const title = `Comet ${run}`;
	const maker = await (await newContext({ reducedMotion: 'reduce' })).newPage();
	const visitor = await (await newContext({ reducedMotion: 'reduce' })).newPage();
	const moderator = await (await newContext()).newPage();
	const problems: string[] = [];
	for (const page of [maker, visitor]) {
		page.on('pageerror', (error) => problems.push(error.message));
	}

	await test.step('the page for publishing asks for an account', async () => {
		await visitor.goto('/sabers/publish');
		await expect(visitor).toHaveURL(/\/sign-in/);
		await joinAndConfirm(maker, 'Smith', `smith-${run}@example.org`);
	});

	let saberPath = '';
	await test.step('publish, after a file that takes no colour', async () => {
		await maker.goto('/workshop');
		await maker.getByRole('button', { name: 'Upload your own' }).click();
		await maker
			.getByRole('navigation', { name: 'What to upload' })
			.getByRole('link', { name: 'Saber' })
			.click();
		await expect(maker.getByRole('heading', { level: 1 })).toHaveText('Publish a saber');
		await chooseFile(maker, createGlb({ material: 'Wood' }));
		await expect(maker.getByText('Nothing on this saber takes')).toBeVisible();
		await chooseFile(maker, createGlb());
		await expect(maker.getByRole('region', { name: 'Preview of the saber' })).toBeVisible();

		await maker.getByLabel('Name').fill(title);
		await maker.getByLabel('Description').fill('Cold and fast.');
		await maker.getByLabel('I made this saber').check();
		await maker.getByRole('button', { name: 'Publish' }).click();
		await expect(maker, 'the licence is still open').toHaveURL(/\/sabers\/publish$/);
		await maker.getByLabel('It stays mine').check();
		await maker.getByRole('button', { name: 'Publish' }).click();
		await expect(maker.getByRole('heading', { level: 1, name: title })).toBeVisible();
		saberPath = new URL(maker.url()).pathname;
	});

	await test.step('find it, and see it in other colours', async () => {
		await visitor.goto('/workshop?type=saber');
		await expect(visitor.getByRole('link', { name: 'Classic' })).toBeVisible();
		await visitor.getByRole('searchbox', { name: 'Search' }).fill(run);
		await visitor.getByRole('button', { name: 'Search' }).click();
		await visitor.getByRole('link', { name: title }).click();
		const chosen = visitor.getByRole('region', { name: 'Chosen saber' });
		await expect(chosen.getByRole('heading', { name: title })).toBeVisible();
		await chosen.getByRole('link', { name: 'Open' }).click();
		await expect(visitor).toHaveURL(new RegExp(`${saberPath}$`));
		await expect(visitor.getByText('Cold and fast.')).toBeVisible();
		await expect(visitor.getByText('Loading the saber…')).toHaveCount(0);

		const before = await pictureOf(visitor);
		await visitor.getByRole('button', { name: 'Forest colours' }).click();
		await expect.poll(() => pictureOf(visitor)).not.toBe(before);
		await visitor.getByRole('button', { name: 'Left', exact: true }).click();
		await expect(visitor.getByRole('textbox', { name: 'Code' })).toHaveValue(/^#?ffd21f$/i);
		await visitor.keyboard.press('Escape');
	});

	await test.step('the mod gets it through the API', async () => {
		const response = await visitor.request.get(`/api/v1${saberPath}`);
		const saber = (await response.json()) as { modelUrl: string; modelBytes: number };
		expect(saber).toMatchObject({ title, maker: 'Smith', downloads: 0 });
		const file = await visitor.request.get(new URL(saber.modelUrl).pathname);
		const content = await file.body();
		expect(content.subarray(0, 4).toString()).toBe('ACSB');
		expect(content).toHaveLength(saber.modelBytes);
		await visitor.reload();
		await expect(visitor.locator('dt:text-is("Downloads") + dd')).toHaveText('1');
	});

	await test.step('its maker changes it, others cannot', async () => {
		await expect(visitor.getByText('Edit details')).toHaveCount(0);
		await maker.getByText('Edit details').click();
		await maker.getByLabel('Description').fill('Colder and faster.');
		await maker.getByRole('button', { name: 'Save' }).click();
		await expect(maker.getByText('Saved.')).toBeVisible();
		const refused = await visitor.evaluate(async (path) => {
			const response = await fetch(path, { method: 'DELETE' });
			return response.status;
		}, `/api${saberPath}`);
		expect(refused).toBe(401);
	});

	await test.step('report', async () => {
		await visitor.getByRole('link', { name: 'Report' }).click();
		const notice = visitor.getByRole('link', { name: 'copyright notice', exact: true });
		const saberId = saberPath.split('/').at(-1);
		await expect(notice).toHaveAttribute('href', new RegExp(`saber=${saberId}$`));
		await visitor.getByLabel('Reason').selectOption('offensive');
		await visitor.getByRole('button', { name: 'Send report' }).click();
		await expect(visitor.getByText('A moderator will look')).toBeVisible();
	});

	await test.step('hide', async () => {
		await joinAndConfirm(moderator, 'Moderator', `judge-${run}@example.org`);
		await grantAdmin(`judge-${run}@example.org`);
		await moderator.goto('/admin/reports');
		const report = moderator.getByRole('listitem').filter({ hasText: title });
		await report.getByRole('button', { name: 'Hide saber' }).click();
		await expect(report).toHaveCount(0);
		await expect
			.poll(() => newestMailText(`smith-${run}@example.org`))
			.toContain('your saber was hidden');

		expect((await visitor.goto(saberPath))?.status()).toBe(404);
		expect((await visitor.request.get(`/api${saberPath}/model`)).status()).toBe(404);
		expect((await visitor.request.get(`/api/v1${saberPath}`)).status()).toBe(404);
	});

	await test.step('delete', async () => {
		await maker.reload();
		await maker.getByText('Edit details').click();
		await maker.getByRole('button', { name: 'Delete saber' }).click();
		await maker.getByRole('button', { name: 'Delete', exact: true }).click();
		await expect(maker).toHaveURL(/\/workshop\?type=saber$/);
		await expect(maker.getByRole('link', { name: title })).toHaveCount(0);
	});

	expect(problems).toEqual([]);
});
