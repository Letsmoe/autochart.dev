import type { Page } from '@playwright/test';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { openTab, skipIntroductions, unfold } from './editing';

async function openLevel(page: Page): Promise<void> {
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(createLevelUpload())
	});
}

test('open, close and move through the side panel, which is remembered', async ({ page }) => {
	await skipIntroductions(page);
	await openLevel(page);
	const bar = page.getByRole('tablist', { name: 'Panels' });
	const panel = page.locator('[data-tour="panels"]');
	const view = page.locator('[data-tour="view"]');
	const widthOfView = async () => (await view.boundingBox())?.width;
	await expect(panel).toBeVisible();
	const narrow = await widthOfView();

	await test.step('the icon of the open tab closes it and gives its room away', async () => {
		await bar.getByRole('tab', { name: 'Edit' }).click();
		await expect(panel).toBeHidden();
		await expect.poll(widthOfView).toBeGreaterThan(Number(narrow));
		await bar.getByRole('tab', { name: 'Song' }).click();
		await expect(panel.getByRole('heading', { name: 'Song' })).toBeVisible();
	});

	await test.step('arrow keys go from icon to icon', async () => {
		await bar.getByRole('tab', { name: 'Song' }).focus();
		await page.keyboard.press('ArrowDown');
		await expect(bar.getByRole('tab', { name: 'Difficulties' })).toBeFocused();
		await expect(bar.getByRole('tab', { name: 'Difficulties' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await page.keyboard.press('ArrowUp');
		await expect(bar.getByRole('tab', { name: 'Song' })).toBeFocused();
	});

	await test.step('the chosen tab and the closed panel come back', async () => {
		await bar.getByRole('tab', { name: 'Song' }).click();
		await expect(panel).toBeHidden();
		await openLevel(page);
		await expect(bar).toBeVisible();
		await expect(panel).toBeHidden();
		await bar.getByRole('tab', { name: 'Song' }).click();
		await expect(panel.getByRole('heading', { name: 'Song' })).toBeVisible();
	});

	await test.step('a phone has the icons in a row at the bottom, the panel above', async () => {
		await page.setViewportSize({ width: 390, height: 844 });
		const tabs = bar.getByRole('tab');
		for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 });
		const barBox = await bar.boundingBox();
		const panelBox = await panel.boundingBox();
		expect(Number(panelBox?.y)).toBeLessThan(Number(barBox?.y));
		expect(Number(barBox?.y) + Number(barBox?.height)).toBeCloseTo(844, -1);
	});
});

test('fold the parts of a panel away, which is remembered', async ({ page }) => {
	await skipIntroductions(page);
	await openLevel(page);
	await openTab(page, 'Difficulties');
	const kind = page.getByLabel('Kind');
	await expect(page.getByLabel('Note jump speed')).toBeVisible();
	await expect(kind).toBeHidden();
	await unfold(page, 'Add difficulties');
	await expect(kind).toBeVisible();

	await openLevel(page);
	await expect(kind).toBeVisible();
	await page.getByRole('region', { name: 'Add difficulties' }).locator('summary').click();
	await expect(kind).toBeHidden();
});
