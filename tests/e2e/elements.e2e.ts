import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { saberOf } from '../../src/lib/elements/levelData.ts';
import type { ElementShow, LightElement } from '../../src/lib/elements/model.ts';
import { showOf } from '../../src/lib/elements/showFiles.ts';
import { createLevelUpload } from '../support/levelFixture';
import { downloadedLevel, skipIntroductions } from './editing';

async function openLevel(page: Page, archive: Uint8Array): Promise<void> {
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(archive)
	});
	await page.getByRole('tab', { name: 'Elements' }).click();
}

async function downloadedShow(page: Page): Promise<ElementShow> {
	return showOf((await downloadedLevel(page)).difficulties[0]);
}

async function downloadedElements(page: Page): Promise<LightElement[]> {
	return (await downloadedShow(page)).elements;
}

async function add(page: Page, name: string): Promise<void> {
	await page
		.getByRole('button', { name: /^Add an element/ })
		.first()
		.click();
	const palette = page.getByRole('group', { name: 'Add an element' });
	await palette.getByRole('button', { name, exact: true }).click();
	await expect(palette).toBeHidden();
}

/** Opens a panel of the bar at the chosen elements. */
async function openPanel(page: Page, name: string): Promise<void> {
	const bar = page.getByRole('group', { name: 'Actions for the elements' });
	await bar.getByRole('button', { name, exact: true }).click();
}

async function pressHotkey(page: Page, keys: string): Promise<void> {
	await page.getByRole('heading', { level: 1 }).first().click();
	await page.keyboard.press(keys);
}

test.beforeEach(async ({ page }) => {
	await skipIntroductions(page);
	await page.addInitScript(() => localStorage.setItem('editor-tutorial-seen-elements', 'yes'));
});

test('add light elements, change them, and find them again in the file', async ({ page }) => {
	test.setTimeout(90_000);
	await openLevel(page, createLevelUpload());
	const list = page.getByRole('list', { name: 'Light elements' });

	await test.step('one looks good at once', async () => {
		await add(page, 'Portal');
		await expect(list.getByRole('button', { name: 'Portal', pressed: true })).toBeVisible();
		await expect(page.getByText('This element is where notes fly.')).toBeHidden();
	});

	await test.step('number fields move it, and a place among the notes brings a warning', async () => {
		await openPanel(page, 'Place and size');
		await page.getByLabel('Position X').fill('0');
		await page.getByLabel('Position Y').fill('1');
		await page.getByLabel('Position Z').fill('-10');
		await page.getByLabel('Size X').fill('0.2');
		await page.getByLabel('Size Y').fill('0.2');
		await expect(page.getByText('This element is where notes fly.')).toBeVisible();
		await page.getByLabel('Position X').fill('9');
		await expect(page.getByText('This element is where notes fly.')).toBeHidden();
	});

	await test.step('its colours follow what the mapper chooses', async () => {
		await openPanel(page, 'Colours and light');
		await page.getByLabel('Colour', { exact: true }).first().selectOption('Own colour');
		await page.getByRole('button', { name: 'Own colour' }).click();
		await page.getByRole('textbox', { name: 'Code' }).fill('33FF99');
		await page.getByRole('textbox', { name: 'Code' }).press('Enter');
		await page.keyboard.press('Escape');
		await page.getByLabel('Effect').first().selectOption('Pulse');
		const [portal] = await downloadedElements(page);
		expect(portal.position).toEqual([9, 1, -10]);
		expect(portal.channels?.[0]).toMatchObject({ color: '#33ff99', effect: 'pulse' });
	});

	await test.step('the handles in the 3D view drag it, and a click beside it lets it go', async () => {
		const canvas = page.getByLabel('3D preview of the level');
		const { x, y, width, height } = (await canvas.boundingBox())!;
		const [middleX, middleY] = [x + width / 2, y + height / 2];
		// Where the player's view points at
		await openPanel(page, 'Place and size');
		await page.getByLabel('Position X').fill('0');
		await page.getByLabel('Position Y').fill('0.6');
		await page.keyboard.press('Escape');
		await page.mouse.move(middleX, middleY);
		await page.mouse.down();
		await page.mouse.move(middleX + 60, middleY, { steps: 3 });
		await page.mouse.move(middleX + 120, middleY, { steps: 3 });
		const readout = page.getByLabel('Position', { exact: true }).and(page.locator('output'));
		const shownMetres = async () =>
			Number(/X (-?[\d.]+) m/.exec((await readout.textContent()) || '')?.[1]);
		await expect.poll(shownMetres).toBeGreaterThan(1);
		const metres = await shownMetres();
		await page.mouse.up();
		await expect(readout).toBeHidden();
		const [dragged] = await downloadedElements(page);
		expect(dragged.position?.[0]).toBeCloseTo(metres, 1);
		expect(dragged.position?.[1]).toBeCloseTo(0.6, 0);

		// Above the edge that resizes the timeline
		await canvas.click({ position: { x: 5, y: height - 30 } });
		await expect(list.getByRole('button', { name: 'Portal', pressed: true })).toBeHidden();
		await pressHotkey(page, 'Control+z');
		await list.getByRole('button', { name: 'Portal' }).click();
		await openPanel(page, 'Place and size');
		await expect(page.getByLabel('Position X')).toHaveValue('0');
		await page.getByLabel('Position X').fill('9');
	});

	await test.step('hotkeys work on elements while their tab is open', async () => {
		await pressHotkey(page, 'Control+d');
		await expect(list.getByRole('button', { name: 'Portal' })).toHaveCount(2);
		await page.keyboard.press('Control+z');
		await expect(list.getByRole('button', { name: 'Portal' })).toHaveCount(1);
		await page.keyboard.press('Control+Shift+z');
		await expect(list.getByRole('button', { name: 'Portal' })).toHaveCount(2);
		await list.getByRole('button', { name: 'Portal' }).last().click();
		await pressHotkey(page, 'Delete');
		await expect(list.getByRole('button', { name: 'Portal' })).toHaveCount(1);
		expect((await downloadedLevel(page)).difficulties[0].beatmap.notes).toHaveLength(40);
	});

	await test.step('the downloaded level opens with them', async () => {
		const download = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Download' }).click();
		await openLevel(page, await readFile(await (await download).path()));
		await list.getByRole('button', { name: 'Portal' }).click();
		await openPanel(page, 'Place and size');
		await expect(page.getByLabel('Position X')).toHaveValue('9');
	});
});

test('build a figure from pieces, copy it as a group, and take it apart', async ({ page }) => {
	await openLevel(page, createLevelUpload());
	const list = page.getByRole('list', { name: 'Light elements' });
	const groups = list.getByRole('button', { name: 'Group of 2' });

	await add(page, 'Line');
	await openPanel(page, 'Copies');
	await page.getByLabel('Sides').selectOption('Both sides');
	await add(page, 'Dot');
	await pressHotkey(page, 'Control+a');
	await page.keyboard.press('Control+g');
	await expect(groups).toHaveCount(1);

	await openPanel(page, 'Copies');
	await page.getByLabel('How many in all').fill('3');
	await page.getByRole('button', { name: 'Make the copies' }).click();
	await expect(groups).toHaveCount(3);
	const show = await downloadedShow(page);
	expect(show.groups).toHaveLength(3);
	expect(show.elements).toHaveLength(6);
	expect(show.elements.filter(({ mirror }) => mirror === 'same')).toHaveLength(3);

	await groups.first().click();
	await pressHotkey(page, 'Control+Shift+g');
	await expect(groups).toHaveCount(2);
	expect((await downloadedShow(page)).elements).toHaveLength(6);
});

test('make the side panel and the timeline larger, also with the keyboard', async ({ page }) => {
	await openLevel(page, createLevelUpload());
	const panel = page.getByRole('complementary');
	const timeline = page.getByLabel('Timeline of the level');
	const widthOf = async () => (await panel.boundingBox())!.width;
	const topOf = async () => (await timeline.boundingBox())!.y;
	const [usualWidth, usualTop] = [await widthOf(), await topOf()];

	const edge = (await page.getByRole('slider', { name: 'Width of the side panel' }).boundingBox())!;
	await page.mouse.move(edge.x + edge.width / 2, edge.y + 100);
	await page.mouse.down();
	await page.mouse.move(edge.x + edge.width / 2 - 100, edge.y + 100, { steps: 3 });
	await page.mouse.up();
	expect(await widthOf()).toBeCloseTo(usualWidth + 100, 0);

	await page.getByRole('slider', { name: 'Height of the timeline' }).press('ArrowUp');
	await expect.poll(topOf).toBeLessThan(usualTop);

	await openLevel(page, createLevelUpload());
	expect(await widthOf()).toBeCloseTo(usualWidth + 100, 0);
	await page.getByRole('slider', { name: 'Width of the side panel' }).dblclick();
	await expect.poll(widthOf).toBeCloseTo(usualWidth, 0);
});

test('let an element move with the song by cues, and drop in a ready choreography', async ({
	page
}) => {
	test.setTimeout(90_000);
	await openLevel(page, createLevelUpload());
	const chosen = page.getByRole('group', { name: 'Chosen cues' });
	const count = page.getByTestId('selection-count');

	await test.step('a cue takes over what is changed at the cursor', async () => {
		await add(page, 'Portal');
		await openPanel(page, 'Place and size');
		await expect(page.getByText('Changes now hold for the whole song.')).toBeVisible();
		const start = (await downloadedElements(page))[0].position;
		await pressHotkey(page, 'ArrowRight');
		await page.keyboard.press('ArrowRight');
		await openPanel(page, 'Place and size');
		await page.getByLabel('Position X').fill('7');
		await page.getByRole('button', { name: 'Set a cue' }).click();
		await chosen.getByRole('button', { name: 'What it changes' }).click();
		await expect(chosen.getByText('Position')).toBeVisible();
		await expect(count).toHaveText('1 selected');

		const [portal] = await downloadedElements(page);
		expect(portal.position).toEqual(start);
		expect(portal.cues).toMatchObject([{ beat: 0, duration: 0.5 }]);
		expect(portal.cues?.[0].position).toMatchObject({ 0: 7 });
	});

	await test.step('the chosen cue is changed, repeated and deleted', async () => {
		await chosen.getByRole('button', { name: 'Timing' }).click();
		await chosen.getByLabel('Moves').selectOption('Too far and back');
		await chosen.getByRole('button', { name: 'Repeat' }).click();
		await chosen.getByLabel('How often to repeat').fill('2');
		await chosen.getByRole('button', { name: 'Add the repeats' }).click();
		await expect(count).toHaveText('2 selected');
		const [portal] = await downloadedElements(page);
		expect(portal.cues?.map(({ beat, easing }) => [beat, easing])).toEqual([
			[0, 'outBack'],
			[4, 'outBack'],
			[8, 'outBack']
		]);
		await pressHotkey(page, 'Delete');
		await expect(count).toHaveText('0 selected');
		expect((await downloadedElements(page))[0].cues).toHaveLength(1);
	});

	await test.step('a ready choreography comes with its cues, and the stage goes dark', async () => {
		await add(page, 'Opening wheel');
		await page.getByRole('button', { name: 'Hide the stage' }).click();
		await expect(page.getByRole('button', { name: 'Show the stage' })).toBeVisible();
		await chosen.getByRole('button', { name: 'Brightness of the stage' }).click();
		await expect(chosen.getByRole('slider', { name: 'Brightness of the stage' })).toHaveValue('0');
		const { elements, stage } = await downloadedShow(page);
		expect(elements).toHaveLength(2);
		expect(elements[1].cues?.length).toBeGreaterThan(2);
		expect(stage).toMatchObject([{ beat: 0.5, brightness: 0 }]);
	});

	await test.step('the timeline goes back to the notes', async () => {
		await page.getByRole('button', { name: 'Notes', exact: true }).click();
		await expect(page.getByRole('tab', { name: 'Edit' })).toHaveAttribute('aria-selected', 'true');
	});
});

test('a work light shows the hidden room while the song is paused', async ({ page }) => {
	const brightness = async () => {
		const picture = await page.getByLabel('3D preview of the level').screenshot();
		return page.evaluate(async (base64) => {
			const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
			const image = await createImageBitmap(new Blob([bytes]));
			const canvas = new OffscreenCanvas(image.width, image.height);
			const context = canvas.getContext('2d')!;
			context.drawImage(image, 0, 0);
			// Below the middle, where no buttons are
			const { data } = context.getImageData(20, image.height * 0.6, 100, 100);
			return data.reduce((sum, value) => sum + value, 0) / data.length;
		}, picture.toString('base64'));
	};
	const workLight = page.getByLabel('Work light');

	await openLevel(page, createLevelUpload());
	await page.getByRole('button', { name: 'Hide the stage' }).click();
	await page.getByText('View', { exact: true }).click();
	await expect(workLight).toBeChecked();
	const lit = await brightness();
	await page.getByText('Work light').click();
	await expect.poll(brightness).toBeLessThan(lit - 5);

	await openLevel(page, createLevelUpload());
	await page.getByText('View', { exact: true }).click();
	await expect(workLight).not.toBeChecked();
});

test('recommend a saber for a level', async ({ page }) => {
	await openLevel(page, createLevelUpload());
	const published = { id: 'abcdefgh12', title: 'Comet', ownerName: 'Mia' };
	await page.route('**/api/sabers?*', (route) => {
		const query = new URL(route.request().url()).searchParams.get('query') || '';
		const sabers = [published].filter(({ title }) => title.toLowerCase().includes(query));
		return route.fulfill({ json: { sabers, hasMore: false, mine: [] } });
	});
	await page.getByRole('tab', { name: 'Stage' }).click();
	const recommended = page.getByRole('region', { name: 'Recommended saber' });
	const picker = page.getByRole('dialog', { name: 'Choose a saber' });

	await recommended.getByRole('button').click();
	await picker.getByRole('button', { name: 'Helix' }).click();
	await expect(picker).toBeHidden();
	await expect(recommended.getByText('Helix')).toBeVisible();
	expect(saberOf(await downloadedLevel(page))).toEqual({ source: 'own', id: 'helix' });

	await recommended.getByRole('button').click();
	await expect(picker.getByRole('button', { name: 'Helix' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await picker.getByLabel('Search sabers').fill('comet');
	await expect(picker.getByRole('button', { name: 'Helix' })).toBeHidden();
	await picker.getByRole('button', { name: 'Comet by Mia' }).click();
	await expect(recommended.getByText('Comet')).toBeVisible();
	const saber = { source: 'published', id: 'abcdefgh12' };
	expect(saberOf(await downloadedLevel(page))).toEqual(saber);

	await recommended.getByRole('button').click();
	await picker.getByRole('button', { name: 'No recommendation' }).click();
	expect(saberOf(await downloadedLevel(page))).toBeUndefined();
});

test('generate a basic show, take another one, and keep what was built by hand', async ({
	page
}) => {
	test.setTimeout(120_000);
	await openLevel(page, createLevelUpload());
	await add(page, 'Portal');
	const panel = page.getByRole('region', { name: 'Basic show' });
	await panel.getByRole('button', { name: 'Generate for the whole song' }).click();
	const again = panel.getByRole('button', { name: 'Another one' });
	await expect(again).toBeVisible({ timeout: 30_000 });
	const first = await downloadedShow(page);
	const isGenerated = ({ id }: { id: string }) => id.startsWith('basic-');
	expect(first.elements.filter(isGenerated).length).toBeGreaterThan(0);
	expect(first.elements.filter((element) => !isGenerated(element))).toHaveLength(1);
	expect(first.stage[0].brightness).toBe(0);

	await panel.getByLabel('Theme').selectOption('Tunnel');
	await again.click();
	await expect(again).toBeHidden();
	await expect(again).toBeVisible({ timeout: 30_000 });
	const second = await downloadedShow(page);
	const oldIds = new Set(first.elements.filter(isGenerated).map(({ id }) => id));
	expect(second.elements.some(({ id }) => oldIds.has(id))).toBe(false);
	expect(second.elements.some(({ arrangement }) => arrangement?.type === 'ring')).toBe(true);
	expect(second.elements.filter((element) => !isGenerated(element))).toHaveLength(1);
});
