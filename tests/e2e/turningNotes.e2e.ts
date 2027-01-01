import type { Locator } from '@playwright/test';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { downloadedLevel, skipIntroductions } from './editing';

async function middleOf(element: Locator): Promise<{ x: number; y: number }> {
	const box = await element.boundingBox();
	if (box === null) throw new Error('It is not in sight.');
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('turn notes without resets, tilt them, and move them with the number keys', async ({
	page
}) => {
	await skipIntroductions(page);
	await page.goto('/editor');
	// A note on each of the first beats, red and blue in turn, all cut down
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(createLevelUpload({ noteCount: 4 }))
	});
	await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
	const notes = async () => (await downloadedLevel(page)).difficulties[0].beatmap.notes;

	await page.getByRole('button', { name: 'Column 1, row 1: red note' }).click();
	await page.keyboard.press('w');
	await expect(page.getByText('to avoid a reset')).toBeHidden();
	await page.keyboard.press('s');
	await expect(page.getByText('Turned 1 more note to avoid a reset.')).toBeVisible();
	expect((await notes()).map(({ direction }) => direction)).toEqual([1, 1, 0, 1]);
	await page.keyboard.press('Control+z');
	expect((await notes()).map(({ direction }) => direction)).toEqual([0, 1, 1, 1]);

	// The number moves the chosen note and leaves the tool as it is.
	await page.getByRole('button', { name: 'Column 1, row 1: red note' }).click();
	await page.keyboard.press('3');
	const moved = page.getByRole('button', { name: 'Column 3, row 1: red note' });
	await expect(moved).toBeVisible();
	await expect(page.getByRole('button', { name: 'Left', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.keyboard.press(',');
	expect((await notes())[0]).toMatchObject({ x: 2, direction: 0, angleOffset: 15 });

	// The wheel turns what is under the pointer.
	const place = await middleOf(moved);
	await page.mouse.move(place.x, place.y);
	await page.keyboard.down('Alt');
	await page.mouse.wheel(0, 120);
	await page.keyboard.up('Alt');
	expect((await notes())[0]).toMatchObject({ beat: 0, direction: 5, angleOffset: 15 });

	// On the timeline the pointer is enough.
	const timeline = await page.getByLabel('Timeline of the level').boundingBox();
	if (timeline === null) throw new Error('There is no timeline.');
	const laneHeight = Math.max(30, Math.floor((timeline.height - 70) / 4));
	const cursorX = 120 + (timeline.width - 120) * 0.3;
	await page.mouse.move(timeline.x + cursorX + 70, timeline.y + 70 + laneHeight * 1.5);
	await page.keyboard.press('4');
	expect((await notes())[1]).toMatchObject({ beat: 1, x: 3 });

	// A note just placed leaves the numbers to the tools.
	await page.keyboard.press('Escape');
	const empty = page.getByRole('button', { name: 'Column 2, row 3: empty' });
	const start = await middleOf(empty);
	await page.mouse.move(start.x, start.y);
	await page.keyboard.down('Control');
	await page.mouse.down();
	await page.mouse.move(start.x + 36.4, start.y + 100);
	await page.mouse.up();
	await page.keyboard.up('Control');
	await page.keyboard.press('2');
	await expect(page.getByRole('button', { name: 'Right', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	expect(await notes()).toContainEqual(
		expect.objectContaining({ beat: 0, x: 1, y: 2, direction: 1, angleOffset: 20 })
	);
});
