import { expect, test } from '../support/browserTest';
import { joinAndConfirm } from '../support/browserAccounts';
import { createLevelUpload } from '../support/levelFixture';
import { noteCount, skipIntroductions, unfold } from './editing';

test.beforeEach(async ({ page }) => {
	await skipIntroductions(page);
});

test('save a selection as a pattern, insert it, and share it from an account', async ({
	page
}, testInfo) => {
	test.setTimeout(120_000);
	async function openLevel(): Promise<void> {
		await page.goto('/editor');
		await page.getByLabel('Song or level zip').setInputFiles({
			name: 'level.zip',
			mimeType: 'application/zip',
			buffer: Buffer.from(createLevelUpload({ noteCount: 8 }))
		});
		await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
	}
	const panel = page.getByRole('region', { name: 'Patterns' });
	const selectionBar = page.getByRole('group', { name: 'Actions for the selection' });

	await openLevel();
	await page.keyboard.press('Control+a');
	await selectionBar.getByRole('button', { name: 'Save as pattern' }).click();
	await page.getByLabel('Name of the pattern').fill('My opener');
	await page.getByRole('button', { name: 'Save pattern' }).click();
	await unfold(page, 'Patterns');
	await expect(panel.getByRole('button', { name: 'Insert My opener' })).toBeVisible();

	await panel.getByRole('button', { name: 'Starters' }).click();
	const before = await noteCount(page);
	// Onto the timeline, well behind the level's own notes
	const timeline = page.getByLabel('Timeline of the level');
	const { width } = (await timeline.boundingBox())!;
	await panel
		.getByRole('button', { name: 'Insert Stream' })
		.dragTo(timeline, { targetPosition: { x: width - 40, y: 60 } });
	expect(await noteCount(page)).toBe(before + 16);

	// The browser keeps it, and the account takes it over
	const email = `patterns-${testInfo.testId}-${Date.now()}@example.org`;
	await joinAndConfirm(page, 'Pattern Maker', email);
	await openLevel();
	await panel.getByRole('button', { name: 'Edit My opener' }).click();
	const dialog = page.getByRole('dialog', { name: 'Your pattern' });
	await dialog.getByLabel('Tags').fill('opener');
	await dialog.getByText('Share with everyone').click();
	await dialog.getByRole('button', { name: 'Save' }).click();
	await expect(dialog).toBeHidden();

	await panel.getByRole('button', { name: 'By others' }).click();
	await panel.getByLabel('Search').fill('opener');
	await panel.getByRole('button', { name: 'Search' }).click();
	const shared = panel.getByRole('link', { name: 'Page of My opener' }).first();
	await page.goto(String(await shared.getAttribute('href')));
	await expect(page.getByRole('heading', { name: 'My opener' })).toBeVisible();

	await page.getByRole('link', { name: 'Back' }).click();
	await page.getByRole('searchbox', { name: 'Search' }).fill('opener');
	await page.getByRole('button', { name: 'Search' }).click();
	await expect(page).toHaveURL(/\/workshop\?type=pattern&query=opener/);
	await expect(page.getByRole('link', { name: /My opener/ }).first()).toBeVisible();
});
