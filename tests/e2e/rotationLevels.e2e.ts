import type { Page } from '@playwright/test';
import { laneRotationAt, type Difficulty } from '../../src/lib/level/index.ts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { downloadedLevel, openTab, skipIntroductions, unfold } from './editing';

/** A note on each of the first four beats, all in the lowest row. */
async function openWithCopy(page: Page, kind: string): Promise<void> {
	await skipIntroductions(page);
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(createLevelUpload({ noteCount: 4 }))
	});
	await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
	await expect(page.getByRole('group', { name: 'Lane of new objects' })).toBeHidden();
	await openTab(page, 'Difficulties');
	await unfold(page, 'Add difficulties');
	await page.getByLabel('Kind').selectOption(kind);
	await page
		.getByLabel('Notes', { exact: true })
		.and(page.getByRole('combobox'))
		.selectOption('Copy of Expert');
	await page.getByRole('button', { name: 'Add Easy' }).click();
	await expect(page.getByRole('group', { name: 'Lane of new objects' })).toBeVisible();
}

async function turning(page: Page): Promise<Difficulty> {
	const { difficulties } = await downloadedLevel(page);
	return difficulties.find(({ characteristic }) => characteristic !== 'Standard') as Difficulty;
}

/** By the notes' beats. */
async function sides(page: Page): Promise<Record<number, number>> {
	const { notes, rotationEvents } = (await turning(page)).beatmap;
	return Object.fromEntries(notes.map(({ beat }) => [beat, laneRotationAt(rotationEvents, beat)]));
}

test('make a 360° difficulty, turn the lane and the selection, and find it in the file', async ({
	page
}) => {
	await openWithCopy(page, '360Degree');
	const laneAt = (degrees: string) =>
		page.getByRole('button', { name: `Lane at ${degrees}, turn back to 0°` });

	// A new note half a beat in comes from the chosen side, and the others stay.
	await page.keyboard.press('ArrowRight');
	await page.getByRole('button', { name: 'Turn the lane right' }).click();
	await page.keyboard.press('Alt+Period');
	await expect(laneAt('30°')).toBeVisible();
	await page.getByRole('button', { name: 'Column 3, row 1: empty' }).click();
	const placed = Object.entries(await sides(page)).filter(([, side]) => side !== 0);
	expect(placed).toHaveLength(1);
	expect(placed[0][1]).toBe(30);

	await page.getByRole('button', { name: 'Column 3, row 1: red note' }).click();
	await page.getByRole('button', { name: 'Come from farther left' }).click();
	await expect(laneAt('15°')).toBeVisible();
	await page.keyboard.press('Shift+Alt+Comma');
	await page.keyboard.press('Shift+Alt+Comma');
	await expect(laneAt('-15°')).toBeVisible();
	expect(Object.values(await sides(page)).filter((side) => side !== 0)).toEqual([-15]);
	await page.keyboard.press('Control+z');
	await expect(laneAt('0°')).toBeVisible();

	const { characteristic, name } = await turning(page);
	expect([characteristic, name]).toEqual(['360Degree', 'Easy']);
});

test('a 90° difficulty turns no farther than 45°', async ({ page }) => {
	await openWithCopy(page, '90Degree');
	for (let step = 0; step < 5; step += 1) {
		await page.keyboard.press('Alt+Comma');
	}
	await expect(page.getByText('turns up to 45° to each side')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Lane at -45°' })).toBeVisible();
	await page.keyboard.press('Alt+0');
	await expect(page.getByRole('button', { name: 'Lane at 0°' })).toBeVisible();
});
