import { joinAndConfirm } from '../support/browserAccounts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { publishLevel } from '../support/publishing';
import { noteCount, skipIntroductions } from './editing';

const songName = 'Kept Versions';

test('a mapper keeps versions, compares them, goes back and opens a published one', async ({
	page
}) => {
	test.setTimeout(120_000);
	await skipIntroductions(page);
	await joinAndConfirm(page, 'Vera', `vera-${Date.now().toString(36)}@example.org`);
	const panel = page.getByRole('complementary').filter({ hasText: 'Versions' });

	await test.step('keeps one by itself before the first change, and one with a name', async () => {
		await page.goto('/editor');
		await page.getByLabel('Song or level zip').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(createLevelUpload({ songName }))
		});
		await page.getByRole('button', { name: 'Column 1, row 3: empty' }).click();
		await page.getByRole('tab', { name: 'Versions' }).click();
		await expect(panel.getByText('While editing')).toBeVisible();
		await panel.getByLabel('Name').fill('First idea');
		await panel.getByRole('button', { name: 'Keep' }).click();
		await expect(panel.getByRole('button', { name: 'Compare First idea' })).toBeVisible();
		await page.getByRole('tab', { name: 'Versions' }).click();
	});

	await test.step('sees what changed since then', async () => {
		await page.getByRole('button', { name: 'Column 2, row 3: empty' }).click();
		await page.getByRole('tab', { name: 'Versions' }).click();
		await panel.getByRole('button', { name: 'Compare First idea' }).click();
		await expect(panel.getByTestId('differences')).toContainText('Notes: 1 added');
		await panel.getByRole('button', { name: 'Play this version' }).click();
		await expect(page.getByRole('dialog')).toContainText('First idea');
		await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
	});

	await test.step('goes back and undoes that', async () => {
		await panel.getByRole('button', { name: 'Go back to it' }).click();
		await expect(panel.getByText('Before going back')).toBeVisible();
		expect(await noteCount(page)).toBe(41);
		await page.getByRole('button', { name: 'Undo' }).click();
		expect(await noteCount(page)).toBe(42);
	});

	await test.step('opens an older published version without changing the level', async () => {
		const path = await publishLevel(page, 'Twice Published');
		await page.goto(`/publish?level=${path.split('/').pop()}`);
		await page.getByLabel('Level file').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(createLevelUpload({ songName: 'Twice Published', noteCount: 50 }))
		});
		await expect(page.getByRole('region', { name: 'Level preview' })).toBeVisible();
		await page.getByLabel('I made the charts and may share this song').check();
		await page.getByRole('button', { name: 'Publish' }).click();
		await page.getByText('Older versions').click();
		await page.getByRole('link', { name: 'Compare version 1' }).click();
		await expect(panel.getByTestId('differences')).toContainText('Notes: 10 added');
		await page.goto(path);
		await page.getByText('Older versions').click();
		await page.getByRole('link', { name: 'Open version 1' }).click();
		await expect(page).toHaveURL(/\/editor\?draft=/);
		expect(await noteCount(page)).toBe(40);
	});
});
