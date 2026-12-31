import { existsSync } from 'node:fs';
import { handmadeShare } from '../../src/lib/level/index.ts';
import { expect, test } from '../support/browserTest';
import { tinyPng } from '../support/levelFixture';
import { downloadedLevel, noteCount, testSong } from './editing';

test.skip(
	!existsSync('static/generation/files.json'),
	'The generator is not built, see wasm/build.sh.'
);

test('drop a song, generate, edit, undo, download and read the level again', async ({
	page
}, testInfo) => {
	test.setTimeout(180_000);
	const song = testInfo.outputPath('Test Band - Test Song.mp3');
	testSong(song);
	const problems: string[] = [];
	page.on('pageerror', (error) => problems.push(error.message));

	// The first visit begins with a message, which later ones don't show.
	await page.goto('/editor');
	const welcome = page.getByRole('dialog', { name: 'The best part is you' });
	await welcome.getByRole('button', { name: "Let's go" }).click();
	await expect(welcome).toBeHidden();
	await page.reload();
	await expect(page.getByRole('button', { name: /Drop a song/ })).toBeVisible();
	await expect(welcome).toBeHidden();

	await page.getByLabel('Song or level zip').setInputFiles(song);
	await page.getByRole('button', { name: 'Generate level' }).click();
	await expect(page.getByRole('button', { name: 'Download' })).toBeVisible({ timeout: 150_000 });
	await expect(page.getByRole('heading', { name: 'Test Song' })).toBeVisible();

	// The first visit of the workspace starts with a tour.
	const tour = page.getByRole('dialog', { name: 'Hear your level' });
	await expect(tour).toBeVisible();
	await tour.getByRole('button', { name: 'Skip' }).click();
	await expect(tour).toBeHidden();

	const generated = await downloadedLevel(page);
	// The first download tells about the easier way into the game.
	const headset = page.getByRole('dialog', { name: 'Play it in your headset' });
	await headset.getByRole('button', { name: 'Close' }).click();
	await expect(headset).toBeHidden();
	expect(generated.info.songAuthorName).toBe('Test Band');
	expect(generated.difficulties.map((difficulty) => difficulty.name)).toEqual(['Expert']);
	const before = generated.difficulties[0].beatmap.notes.length;
	expect(before).toBeGreaterThan(5);
	expect(generated.info.beatsPerMinute).toBeCloseTo(120, 0);
	expect(handmadeShare(generated)).toBe(0);
	await expect(page.getByText('0% by hand')).toBeVisible();

	// The song has no cover, so the notes are coloured like the drawn one, and then like the chosen one.
	const [ofDrawnCover] = generated.info.colorSchemes;
	expect([ofDrawnCover.saberAColor, ofDrawnCover.saberBColor]).toContainEqual(
		ofDrawnCover.environmentColor0
	);
	await page.getByRole('tab', { name: 'Song' }).click();
	await page.getByLabel('Cover', { exact: true }).setInputFiles({
		name: 'cover.png',
		mimeType: 'image/png',
		buffer: Buffer.from(tinyPng())
	});
	const undoCover = page.getByRole('button', { name: 'Undo' });
	await expect(undoCover).toBeEnabled();
	const [ofChosenCover] = (await downloadedLevel(page)).info.colorSchemes;
	expect(ofChosenCover.saberAColor).toMatchObject({ r: 1 });
	expect(ofChosenCover.saberBColor).toMatchObject({ b: 1 });
	expect(ofChosenCover.saberAColor).not.toEqual(ofDrawnCover.saberAColor);
	await undoCover.click();
	expect((await downloadedLevel(page)).info.colorSchemes).toEqual([ofDrawnCover]);
	await page.getByRole('tab', { name: 'Edit' }).click();

	// The cursor is at the song's start, where no note is.
	await page.getByRole('button', { name: 'Column 1, row 1: empty' }).click();
	await expect(page.getByRole('button', { name: 'Column 1, row 1: red note' })).toBeVisible();
	expect(await noteCount(page)).toBe(before + 1);

	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('button', { name: 'Column 1, row 1: empty' })).toBeVisible();
	expect(await noteCount(page)).toBe(before);

	await page.keyboard.press('Control+y');
	expect(await noteCount(page)).toBe(before + 1);

	// Dragging on the grid draws the cut direction.
	const cell = await page.getByRole('button', { name: 'Column 2, row 2' }).boundingBox();
	if (cell === null) throw new Error('The grid is not on the 3D view.');
	const [middleX, middleY] = [cell.x + cell.width / 2, cell.y + cell.height / 2];
	await page.mouse.move(middleX, middleY);
	await page.mouse.down();
	await page.mouse.move(middleX + 60, middleY);
	await page.mouse.up();
	const drawn = (await downloadedLevel(page)).difficulties[0].beatmap.notes;
	expect(drawn).toContainEqual(expect.objectContaining({ beat: 0, x: 1, y: 1, direction: 3 }));
	await page.mouse.click(middleX, middleY, { button: 'right' });
	expect(await noteCount(page)).toBe(before + 1);

	// The middle button slides the song along: from the names, the ruler, a note and an empty lane.
	const timeline = await page.getByLabel('Timeline of the level').boundingBox();
	if (timeline === null) throw new Error('There is no timeline.');
	const position = page.getByTestId('position');
	const atStart = await position.innerText();
	const noteX = 120 + (timeline.width - 120) * 0.3;
	const starts = [
		{ x: 40, y: 90 },
		{ x: 600, y: 10 },
		{ x: noteX, y: 80 },
		{ x: 700, y: 120 }
	];
	for (const { x, y } of starts) {
		await page.mouse.move(timeline.x + x, timeline.y + y);
		await page.mouse.down({ button: 'middle' });
		await page.mouse.move(timeline.x + x - 280, timeline.y + y, { steps: 4 });
		await expect(position).not.toHaveText(atStart);
		await page.mouse.move(timeline.x + x, timeline.y + y, { steps: 4 });
		await page.mouse.up({ button: 'middle' });
		await expect(position).toHaveText(atStart);
	}
	await expect(page.getByTestId('selection-count')).toHaveText('0 selected');
	expect(await noteCount(page)).toBe(before + 1);

	await page.keyboard.press('Control+a');
	await expect(page.getByTestId('selection-count')).not.toHaveText('0 selected');
	await page.keyboard.press('Delete');
	expect(await noteCount(page)).toBe(0);
	await page.keyboard.press('Control+z');
	expect(await noteCount(page)).toBe(before + 1);

	// Undo gets another key, which its button shows.
	await page.keyboard.press('F1');
	const hotkeys = page.getByRole('dialog', { name: 'Hotkeys' });
	await hotkeys.getByRole('button', { name: 'Key for Undo' }).click();
	await page.keyboard.press('u');
	await hotkeys.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByRole('button', { name: 'Undo' })).toHaveText('U');
	await page.keyboard.press('Control+a');
	await page.keyboard.press('Delete');
	expect(await noteCount(page)).toBe(0);
	await page.keyboard.press('u');
	expect(await noteCount(page)).toBe(before + 1);

	// The draft and the hotkeys survive a reload.
	await expect(page.getByText('Saved in this browser')).toBeVisible();
	await page.reload();
	await page
		.getByRole('region', { name: 'Continue where you left off' })
		.getByRole('link', { name: 'Test Song' })
		.click();
	expect(await noteCount(page)).toBe(before + 1);
	await expect(page.getByRole('button', { name: 'Undo' })).toHaveText('U');
	// The tour does not come back.
	await expect(page.getByRole('dialog')).toBeHidden();

	// And what was downloaded opens again.
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download' }).click();
	const archivePath = testInfo.outputPath('level.zip');
	await (await download).saveAs(archivePath);
	await page.getByRole('button', { name: 'Close' }).click();
	await page.getByLabel('Song or level zip').setInputFiles(archivePath);
	await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
	expect(await noteCount(page)).toBe(before + 1);

	expect(problems).toEqual([]);
});
