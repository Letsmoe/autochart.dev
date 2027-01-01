import type { Page } from '@playwright/test';
import { requirementsOf } from '../../src/lib/level/index.ts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { downloadedLevel, skipIntroductions, unfold } from './editing';

async function openLevel(page: Page): Promise<void> {
	await skipIntroductions(page);
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(createLevelUpload({ noteCount: 4 }))
	});
	await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
}

/** The names of the mods that Info.dat asks for. */
async function difficultyOf(page: Page) {
	const [difficulty] = (await downloadedLevel(page)).difficulties;
	const { _customData } = difficulty.unknown as { _customData?: { _requirements?: string[] } };
	return { beatmap: difficulty.beatmap, written: _customData?._requirements, difficulty };
}

test('place notes and walls beyond the grid with Mapping Extensions', async ({ page }) => {
	await openLevel(page);
	const panel = page.getByRole('region', { name: 'Mapping Extensions' });
	await unfold(page, 'Mapping Extensions');
	await expect(page.getByRole('button', { name: /^Column 5/ })).toHaveCount(0);

	await panel.getByText('Place beyond 4 × 3').click();
	await expect(panel.getByText('without one of them the game does not start')).toBeVisible();
	// Nothing needs the mod yet.
	expect((await difficultyOf(page)).written).toBeUndefined();

	await panel.getByLabel('Grid', { exact: true }).selectOption('8 × 6');
	await page.getByRole('button', { name: 'Column 5, row 5: empty' }).click();
	const placed = page.getByRole('button', { name: 'Column 5, row 5: red note' });
	await expect(placed).toBeVisible();
	await expect(panel.getByText('1 object of this difficulty needs the mod.')).toBeVisible();
	const first = await difficultyOf(page);
	expect(first.written).toEqual(['Mapping Extensions']);
	expect(first.beatmap.notes).toContainEqual(expect.objectContaining({ beat: 0, x: 4, y: 4 }));

	// Between the cells, by numbers.
	await placed.click();
	await page.getByRole('button', { name: 'Values' }).click();
	const place = page.getByRole('group', { name: 'Values' });
	await place.getByLabel('Column').fill('5.35');
	await place.getByLabel('Column').press('Enter');
	await expect(page.getByRole('button', { name: 'Column 5.35, row 5: red note' })).toBeVisible();
	expect((await difficultyOf(page)).beatmap.notes).toContainEqual(
		expect.objectContaining({ x: 4.35, y: 4 })
	);

	// A wall over the cells it is drawn across.
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Wall', exact: true }).click();
	await page
		.getByRole('button', { name: 'Column -1, row 4: empty' })
		.dragTo(page.getByRole('button', { name: 'Column 0, row 6: empty' }));
	expect((await difficultyOf(page)).beatmap.walls).toContainEqual(
		expect.objectContaining({ x: -2, y: 3, width: 2, height: 3 })
	);

	// Without what needs the mod, the requirement goes again.
	await panel.getByRole('button', { name: 'Fit to 4 × 3' }).click();
	await expect(panel.getByText(/needs? the mod/)).toBeHidden();
	await panel.getByText('Place beyond 4 × 3').click();
	const last = await difficultyOf(page);
	expect(last.written).toBeUndefined();
	expect(requirementsOf(last.difficulty)).toEqual([]);
});

test('remember a placement grid of one’s own', async ({ page }) => {
	await openLevel(page);
	const panel = page.getByRole('region', { name: 'Mapping Extensions' });
	await unfold(page, 'Mapping Extensions');
	await panel.getByText('Place beyond 4 × 3').click();
	const columns = panel.getByLabel('Columns');
	await columns.fill('3');
	await columns.press('Enter');
	await panel.getByLabel('Cell width').fill('1.5');
	await panel.getByLabel('Cell width').press('Enter');
	await expect(page.getByRole('button', { name: 'Column 2.5, row 1: empty' })).toBeVisible();
	await panel.getByLabel('Save this grid as').fill('Three wide ones');
	await panel.getByRole('button', { name: 'Save' }).click();
	await expect(panel.getByLabel('Grid', { exact: true })).toHaveValue('Three wide ones');

	await openLevel(page);
	await panel.getByText('Place beyond 4 × 3').click();
	await panel.getByLabel('Grid', { exact: true }).selectOption('Three wide ones');
	await expect(panel.getByLabel('Cell width')).toHaveValue('1.5');
	await panel.getByRole('button', { name: 'Forget “Three wide ones”' }).click();
	await expect(panel.getByLabel('Grid', { exact: true })).toHaveValue('');
});
