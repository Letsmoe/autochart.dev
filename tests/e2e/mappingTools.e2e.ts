import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { downloadedLevel, openTab, skipIntroductions } from './editing';

/** Where the cursor stands on the timeline, and how far a beat reaches at 120 a minute. */
const labelWidth = 120;
const cursorShare = 0.3;
const beatPixels = 70;
const lanesTop = 70;

async function middleOf(element: Locator): Promise<{ x: number; y: number }> {
	const box = await element.boundingBox();
	if (box === null) throw new Error('It is not in sight.');
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function openLevel(page: Page): Promise<void> {
	await skipIntroductions(page);
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(createLevelUpload({ noteCount: 4, song: makeSong('Mapping tools') }))
	});
	await expect(page.getByRole('button', { name: 'Download' })).toBeVisible();
}

async function beatmapOf(page: Page) {
	return (await downloadedLevel(page)).difficulties[0].beatmap;
}

/** A point of the timeline, in beats from the cursor and pixels from its top. */
async function onTimeline(page: Page, beats: number, top: number) {
	const box = await page.getByLabel('Timeline of the level').boundingBox();
	if (box === null) throw new Error('There is no timeline.');
	const cursor = labelWidth + (box.width - labelWidth) * cursorShare;
	return { x: box.x + cursor + beats * beatPixels, y: box.y + top };
}

test('move notes with a preview, turn, recolour and flip them', async ({ page }) => {
	await openLevel(page);
	const placed = page.getByRole('button', { name: 'Column 1, row 1: red note' });
	const empty = page.getByRole('button', { name: 'Column 3, row 2: empty' });
	const from = await middleOf(placed);
	const to = await middleOf(empty);

	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: 4 });
	await expect(empty.locator('svg')).toBeVisible();
	await page.mouse.up();
	const moved = page.getByRole('button', { name: 'Column 3, row 2: red note' });
	await expect(moved).toBeVisible();
	await expect(moved.locator('svg')).toBeHidden();

	// With Alt the note stays and turns along the drag.
	await page.keyboard.down('Alt');
	await page.mouse.down();
	await page.mouse.move(to.x + 60, to.y, { steps: 4 });
	await expect(moved.locator('svg')).toBeVisible();
	await page.mouse.up();
	await page.keyboard.up('Alt');
	expect((await beatmapOf(page)).notes[0]).toMatchObject({ x: 2, y: 1, direction: 3 });

	await page.mouse.click(to.x, to.y, { button: 'middle' });
	const recoloured = page.getByRole('button', { name: 'Column 3, row 2: blue note' });
	await expect(recoloured).toBeVisible();

	await page.keyboard.press('Shift+ArrowUp');
	await page.keyboard.press('Shift+M');
	await expect(page.getByRole('button', { name: 'Column 3, row 1: blue note' })).toBeVisible();

	// The same on the timeline, where a drag with the middle button only slides the song.
	const { x, y } = await onTimeline(page, 1, lanesTop + 15);
	const second = (await beatmapOf(page)).notes[1];
	const laneHeight = Math.max(30, Math.floor(((await timelineHeight(page)) - lanesTop) / 4));
	await page.mouse.click(x, y - 15 + laneHeight * (second.x + 0.5), { button: 'middle' });
	expect((await beatmapOf(page)).notes[1]).toEqual({ ...second, color: 1 - second.color });
});

async function timelineHeight(page: Page): Promise<number> {
	return (await page.getByLabel('Timeline of the level').boundingBox())?.height || 0;
}

test('go to a beat, select beats and set their values together', async ({ page }) => {
	await openLevel(page);
	await page.keyboard.press('j');
	await page.getByLabel('Beat', { exact: true }).fill('1:20');
	await page.keyboard.press('Enter');
	await expect(page.getByText('Type a number')).toBeVisible();
	await page.getByLabel('Beat', { exact: true }).fill('2');
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('position')).toContainText('Beat 2.00');

	await page.getByRole('button', { name: 'Select certain beats' }).click();
	await page.getByLabel('Beats', { exact: true }).fill('-2');
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('selection-count')).toHaveText('2 selected');

	await page.getByRole('button', { name: 'Values' }).click();
	const values = page.getByRole('group', { name: 'Values' });
	await expect(values.getByLabel('Beat')).toHaveAttribute('placeholder', 'Mixed');
	await values.getByLabel('Row').fill('3');
	await page.keyboard.press('Tab');
	expect((await beatmapOf(page)).notes.map(({ y }) => y)).toEqual([2, 2, 0, 0]);
});

test('draw lights, on both sides at once, and leave tracks out', async ({ page }) => {
	await openLevel(page);
	await page.getByRole('button', { name: 'Lights', exact: true }).click();
	await page.keyboard.press('o');
	const laneHeight = Math.max(20, Math.floor(((await timelineHeight(page)) - lanesTop) / 10));
	// The third track has the left lasers
	const start = await onTimeline(page, 0, lanesTop + laneHeight * 2.5);
	await page.mouse.move(start.x + 1, start.y);
	await page.keyboard.down('Alt');
	await page.mouse.down();
	await page.mouse.move(start.x + beatPixels, start.y, { steps: 6 });
	await page.mouse.up();
	await page.mouse.wheel(0, 120);
	await page.keyboard.up('Alt');
	const { basicEvents } = await beatmapOf(page);
	const beats = [0, 0.25, 0.5, 0.75, 1];
	for (const type of [2, 3]) {
		const events = basicEvents.filter((event) => event.type === type);
		expect(events.map(({ beat }) => beat)).toEqual(beats);
		expect(events.at(-1)?.floatValue).toBeCloseTo(0.9);
	}

	await page.keyboard.press('Control+z');
	await page.keyboard.press('Control+z');
	expect((await beatmapOf(page)).basicEvents).toEqual([]);
	await page.keyboard.press('Control+y');

	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Shown lights' }).click();
	const tracks = page.getByRole('group', { name: 'Shown lights' });
	await tracks.getByRole('checkbox', { name: 'Left lasers' }).click();
	await page.keyboard.press('Control+a');
	await expect(page.getByTestId('selection-count')).toHaveText('5 selected');
});

test('repeat a marked span', async ({ page }) => {
	await openLevel(page);
	const start = await onTimeline(page, 1, 12);
	await page.keyboard.down('Shift');
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(start.x + beatPixels, start.y, { steps: 4 });
	await page.mouse.up();
	await page.keyboard.up('Shift');
	const repeat = page.getByRole('button', { name: 'Repeat the marked span' });
	await repeat.click();
	await expect(repeat).toHaveAttribute('aria-pressed', 'true');
	await repeat.blur();
	await page.keyboard.press('Space');

	// Four times as long as the span, which is half a second from beat 1 to 2
	const beats: number[] = [];
	for (let count = 0; count < 20; count += 1) {
		await page.waitForTimeout(100);
		const text = await page.getByTestId('position').textContent();
		beats.push(Number(/Beat ([\d.]+)/.exec(text || '')?.[1]));
	}
	expect(Math.min(...beats)).toBeGreaterThanOrEqual(0.99);
	expect(Math.max(...beats)).toBeLessThan(2.2);
	expect(beats.some((beat, index) => index > 0 && beat < beats[index - 1])).toBe(true);
});

test('change the note jump speed in mid-song', async ({ page }) => {
	await openLevel(page);
	// An empty part of the first lane, above beat 2
	const { x, y } = await onTimeline(page, 2, lanesTop + 3);
	await page.mouse.click(x, y, { button: 'right' });
	await page.getByRole('menuitem', { name: 'Change the jump speed here' }).click();
	await expect(page.getByRole('menu')).toBeHidden();
	await expect(page.getByText('Players need Beat Saber 1.40')).toBeVisible();
	await openTab(page, 'Difficulties');
	await expect(page.getByText('speed changes in this level need')).toBeVisible();

	await page.getByRole('button', { name: 'Values' }).click();
	const values = page.getByRole('group', { name: 'Values' });
	await values.getByLabel('Faster by').fill('3.5');
	await page.keyboard.press('Tab');
	await values.getByLabel('Gets there').selectOption('Evenly');
	expect((await beatmapOf(page)).jumpSpeedEvents).toEqual([
		{ beat: 2, change: 3.5, easing: 0, usePrevious: 0 }
	]);
});

test('choose from the menu of the timeline', async ({ page }) => {
	await openLevel(page);
	const menu = page.getByRole('menu', { name: 'Timeline' });
	const count = page.getByTestId('selection-count');
	const laneHeight = Math.max(30, Math.floor(((await timelineHeight(page)) - lanesTop) / 4));
	const { notes } = await beatmapOf(page);
	const ofNote = async (index: number) => {
		const { beat, x } = notes[index];
		return onTimeline(page, beat - notes[0].beat, lanesTop + laneHeight * (x + 0.5));
	};

	// Closing it neither places nor selects anything.
	const second = await ofNote(1);
	await page.mouse.click(second.x + beatPixels / 2, second.y, { button: 'right' });
	await expect(menu).toBeVisible();
	await expect(menu.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0);
	await page.mouse.click(second.x + beatPixels / 2 - 10, second.y);
	await expect(menu).toBeHidden();
	expect((await beatmapOf(page)).notes).toEqual(notes);

	await page.mouse.click(second.x, second.y, { button: 'right' });
	await menu.getByRole('menuitem', { name: 'Select everything from here on' }).click();
	await expect(count).toHaveText('3 selected');

	// A note of the selection keeps the others in it.
	await page.mouse.click(second.x, second.y, { button: 'right' });
	await expect(count).toHaveText('3 selected');
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(count).toHaveText('3 selected');
	await page.mouse.click(second.x, second.y, { button: 'right' });
	await menu.getByRole('menuitem', { name: 'Delete' }).click();
	expect((await beatmapOf(page)).notes).toEqual(notes.slice(0, 1));
});

test('a click in the view selects only that note, and the cursor shows what can be grabbed', async ({
	page
}) => {
	await openLevel(page);
	const count = page.getByTestId('selection-count');
	const placed = page.getByRole('button', { name: 'Column 1, row 1: red note' });
	await page.keyboard.press('Control+a');
	await expect(count).toHaveText('4 selected');
	await placed.click({ modifiers: ['Shift'] });
	await expect(count).toHaveText('3 selected');
	await page.keyboard.press('Control+a');
	await placed.click();
	await expect(count).toHaveText('1 selected');

	await expect(placed).toHaveCSS('cursor', 'grab');
	await page.mouse.down();
	await expect(placed).toHaveCSS('cursor', 'grabbing');
	await page.mouse.up();
	await expect(placed).toHaveCSS('cursor', 'grab');

	const timeline = page.getByLabel('Timeline of the level');
	const note = await onTimeline(page, 0, lanesTop + 15);
	await page.mouse.move(note.x, note.y);
	await expect(timeline).toHaveCSS('cursor', 'grab');
	await page.mouse.down();
	await expect(timeline).toHaveCSS('cursor', 'grabbing');
	await page.mouse.up();
	await page.mouse.move(note.x + beatPixels / 2, note.y);
	await expect(timeline).not.toHaveCSS('cursor', 'grab');
});

test('take a tour from the list and follow what it asks for', async ({ page }) => {
	await openLevel(page);
	await page.getByRole('button', { name: 'Tutorial' }).click();
	const list = page.getByRole('dialog', { name: 'Tutorial' });
	await list.getByRole('button', { name: /^Notes, bombs and walls/ }).click();
	await expect(list).toBeHidden();
	await expect(page.getByRole('dialog', { name: 'Grab a note' })).toBeVisible();
	await page
		.getByRole('button', { name: 'Column 1, row 1: red note' })
		.dragTo(page.getByRole('button', { name: 'Column 3, row 2: empty' }));
	await expect(page.getByRole('dialog', { name: 'Turn it' })).toBeVisible();
	await page.keyboard.press('Comma');
	await expect(page.getByRole('dialog', { name: 'Why did the others turn too?' })).toBeVisible();
});

test('give a note a colour of its own and take it back', async ({ page }) => {
	await openLevel(page);
	await page.getByRole('button', { name: 'Column 1, row 1: red note' }).click();
	await page.getByRole('button', { name: 'Colour', exact: true }).click();
	const panel = page.getByRole('group', { name: 'Colour', exact: true });
	await panel.getByRole('button', { name: 'Colour of the selected' }).click();
	const code = panel.getByLabel('Code');
	await code.fill('#00ff80');
	await code.press('Enter');
	const colored = await downloadedLevel(page);
	const [first, ...others] = colored.difficulties[0].beatmap.notes;
	expect(first.unknown).toEqual({ customData: { color: [0, 1, 128 / 255, 1] } });
	expect(others.every(({ unknown }) => unknown === undefined)).toBe(true);
	expect(colored.difficulties[0].unknown).toMatchObject({
		_customData: { _suggestions: ['Chroma'] }
	});

	// Saving the file closed the panel
	await page.getByRole('button', { name: 'Colour', exact: true }).click();
	await panel.getByRole('button', { name: 'Usual colours' }).click();
	expect((await beatmapOf(page)).notes[0].unknown).toBeUndefined();
});
