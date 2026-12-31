import type { Page } from '@playwright/test';
import { grantAdmin, joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createGlb } from '../support/saberFixture';

/** To tell whether what is drawn has changed. */
async function pictureOf(page: Page): Promise<string> {
	const picture = await page.getByRole('group', { name: 'The shape in 3D' }).screenshot();
	return picture.toString('base64');
}

test('publish a shape for light shows, find it, try colours, report and remove it @draws3d', async ({
	newContext
}) => {
	test.setTimeout(120_000);
	const run = Date.now().toString(36);
	const title = `Column ${run}`;
	const maker = await (await newContext({ reducedMotion: 'reduce' })).newPage();
	const visitor = await (await newContext({ reducedMotion: 'reduce' })).newPage();
	const moderator = await (await newContext()).newPage();
	const problems: string[] = [];
	for (const page of [maker, visitor]) {
		page.on('pageerror', (error) => problems.push(error.message));
	}

	let shapePath = '';
	await test.step('publish', async () => {
		await visitor.goto('/shapes/publish');
		await expect(visitor).toHaveURL(/\/sign-in/);
		await joinAndConfirm(maker, 'Turner', `turner-${run}@example.org`);
		await maker.goto('/workshop');
		await maker.getByRole('button', { name: 'Upload your own' }).click();
		await maker
			.getByRole('navigation', { name: 'What to upload' })
			.getByRole('link', { name: 'Shape' })
			.click();
		await maker.getByLabel('Shape file').setInputFiles({
			name: 'shape.glb',
			mimeType: 'model/gltf-binary',
			buffer: Buffer.from(createGlb({ material: 'ShapeGlow', height: 3 }))
		});
		await expect(maker.getByRole('region', { name: 'Preview of the shape' })).toBeVisible();
		await maker.getByLabel('Name').fill(title);
		await maker.getByLabel('I made this shape').check();
		await maker.getByRole('button', { name: 'Publish' }).click();
		await expect(maker, 'the licence is still open').toHaveURL(/\/shapes\/publish$/);
		await maker.getByLabel('It stays mine').check();
		await maker.getByRole('button', { name: 'Publish' }).click();
		await expect(maker.getByRole('heading', { level: 1, name: title })).toBeVisible();
		shapePath = new URL(maker.url()).pathname;
	});

	await test.step('find it among the shapes and not among the sabers', async () => {
		await visitor.goto(`/workshop?type=saber&query=${run}`);
		await expect(visitor.getByText('Nothing here matches.')).toBeVisible();
		await visitor.goto('/workshop?type=shape');
		await visitor.getByRole('searchbox', { name: 'Search' }).fill(run);
		await visitor.getByRole('button', { name: 'Search' }).click();
		await visitor.getByRole('link', { name: title }).click();
		await visitor
			.getByRole('region', { name: 'Chosen shape' })
			.getByRole('link', { name: 'Open' })
			.click();
		await expect(visitor).toHaveURL(new RegExp(`${shapePath}$`));
		await expect(visitor.getByText('Loading the shape…')).toHaveCount(0);
		const before = await pictureOf(visitor);
		await visitor.getByRole('button', { name: 'Forest colours' }).click();
		await expect.poll(() => pictureOf(visitor)).not.toBe(before);
	});

	await test.step('the mod gets it through the API', async () => {
		const response = await visitor.request.get(`/api/v1${shapePath}`);
		const shape = (await response.json()) as { modelUrl: string };
		const file = await visitor.request.get(new URL(shape.modelUrl).pathname);
		expect((await file.body()).subarray(0, 4).toString()).toBe('ACSM');
		const asSaber = shapePath.replace('shapes', 'sabers');
		expect((await visitor.request.get(`/api/v1${asSaber}`)).status()).toBe(404);
		expect((await visitor.request.get(`/api${asSaber}/model`)).status()).toBe(404);
	});

	await test.step('report and remove', async () => {
		await visitor.getByRole('link', { name: 'Report' }).click();
		const notice = visitor.getByRole('link', { name: 'copyright notice', exact: true });
		await expect(notice).toHaveAttribute(
			'href',
			new RegExp(`shape=${shapePath.split('/').at(-1)}$`)
		);
		await visitor.getByLabel('Reason').selectOption('offensive');
		await visitor.getByRole('button', { name: 'Send report' }).click();
		await expect(visitor.getByText('A moderator will look')).toBeVisible();

		await joinAndConfirm(moderator, 'Moderator', `referee-${run}@example.org`);
		await grantAdmin(`referee-${run}@example.org`);
		await moderator.goto('/admin/reports');
		const report = moderator.getByRole('listitem').filter({ hasText: title });
		await report.getByRole('button', { name: 'Remove shape' }).click();
		await expect(report).toHaveCount(0);
		expect((await visitor.goto(shapePath))?.status()).toBe(404);
		expect((await visitor.request.get(`/api${shapePath}/model`)).status()).toBe(404);
	});

	expect(problems).toEqual([]);
});
