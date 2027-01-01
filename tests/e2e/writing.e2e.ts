import { existsSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { requestedDensity } from '#lib/level/index.ts';
import { expect, test } from '../support/browserTest';
import { downloadedLevel, noteCount, skipIntroductions, testSong, unfold } from './editing';

const generationMilliseconds = 60_000;

test.skip(
	!existsSync('static/generation/files.json'),
	'The generator is not built, see wasm/build.sh.'
);

/** Every run writes the same levels, so that chance does not decide whether the short song has a hold. */
async function useKnownSeeds(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const random = crypto.getRandomValues.bind(crypto);
		let seed = 0;
		crypto.getRandomValues = (target) => {
			if (target instanceof Uint32Array && target.length === 1) {
				target[0] = ++seed;
				return target;
			}
			return random(target);
		};
	});
}

test('have parts written again, finish a level in the own style, add difficulties', async ({
	page
}, testInfo) => {
	test.setTimeout(180_000);
	const song = testInfo.outputPath('Test Band - Test Song.mp3');
	testSong(song);
	await skipIntroductions(page);
	await useKnownSeeds(page);
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles(song);
	await page.getByText('Big Mirror', { exact: true }).click();
	await expect(page.getByRole('radio', { name: 'Big Mirror' })).toBeChecked();
	await page.getByRole('slider', { name: 'Holds (arcs)' }).fill('1');
	await page.getByRole('button', { name: 'Generate level' }).click();
	await expect(page.getByRole('button', { name: 'Download' })).toBeVisible({ timeout: 150_000 });
	const generated = await downloadedLevel(page);
	expect(generated.info.environmentNames).toEqual(['BigMirrorEnvironment']);
	expect(generated.difficulties[0].beatmap.arcs.length).toBeGreaterThan(0);

	// Several selected objects bring up what can be done with them.
	const menu = page.getByRole('group', { name: 'Actions for the selection' });
	await expect(menu).toBeHidden();
	await page.keyboard.press('Control+a');
	await menu.getByRole('button', { name: 'Regenerate' }).click();
	const undo = page.getByRole('button', { name: 'Undo' });
	await expect(undo).toBeEnabled({ timeout: generationMilliseconds });
	const rewritten = await downloadedLevel(page);
	expect(rewritten.difficulties[0].beatmap.notes.length).toBeGreaterThan(5);
	expect(rewritten.difficulties[0].beatmap.notes).not.toEqual(
		generated.difficulties[0].beatmap.notes
	);

	// Finishing keeps what is there and writes what comes after it.
	await page.keyboard.press('Control+a');
	await menu.getByRole('button', { name: 'Delete' }).click();
	expect(await noteCount(page)).toBe(0);
	await page.getByRole('button', { name: 'Finish in my style' }).click();
	await expect(page.getByText('Place some notes first.')).toBeVisible();
	await page.getByRole('button', { name: 'Column 1, row 3: empty' }).click();
	await page.getByRole('button', { name: 'Finish in my style' }).click();
	await expect(page.getByText('The rest of the song is written.')).toBeVisible({
		timeout: generationMilliseconds
	});
	const { notes } = (await downloadedLevel(page)).difficulties[0].beatmap;
	expect(notes[0]).toMatchObject({ beat: 0, x: 0, y: 2 });
	expect(notes.length).toBeGreaterThan(5);

	// More difficulties leave the existing one alone.
	await page.getByRole('tab', { name: 'Difficulties' }).click();
	await unfold(page, 'Arcs and chains');
	await unfold(page, 'Add difficulties');
	await unfold(page, /^Generate .* again$/);
	await page.getByRole('slider', { name: 'Holds (arcs)' }).fill('-1');
	// The messages lie over the end of the panel
	await expect(page.getByRole('button', { name: 'Dismiss' })).toHaveCount(0, { timeout: 15_000 });
	const hard = page.getByRole('checkbox', { name: 'Hard' });
	await hard.check({ force: true });
	await page.getByRole('slider', { name: 'Notes in Hard' }).fill('0.5');
	await page.getByRole('slider', { name: 'Notes in Easy' }).fill('-0.5');
	await expect(hard).toBeChecked();
	await page.getByRole('button', { name: 'Generate Easy, Hard' }).click();
	await expect(page.getByRole('button', { name: 'Remove Easy' })).toBeVisible({
		timeout: generationMilliseconds
	});
	const { difficulties } = await downloadedLevel(page);
	expect(difficulties.map(({ name }) => name)).toEqual(['Easy', 'Hard', 'Expert']);
	expect(difficulties[2].beatmap.notes).toEqual(notes);
	expect(difficulties.slice(0, 2).map(requestedDensity)).toEqual([1.22, 4.43]);
	expect(difficulties[1].beatmap.notes.length).toBeGreaterThan(5);
	expect(difficulties[1].beatmap.arcs).toEqual([]);

	// Writing the shown difficulty again takes the chosen number of notes and remembers it.
	const [easy, ...others] = difficulties;
	const cancel = page.getByRole('button', { name: 'Cancel' });
	await page.getByRole('slider', { name: 'Notes', exact: true }).fill('1');
	await page.getByRole('button', { name: 'Generate again' }).click();
	await expect(cancel).toBeVisible();
	await expect(cancel).toBeHidden({ timeout: generationMilliseconds });
	const [denseEasy, ...untouched] = (await downloadedLevel(page)).difficulties;
	expect(requestedDensity(denseEasy)).toBe(3.75);
	expect(denseEasy.beatmap.notes.length).toBeGreaterThan(easy.beatmap.notes.length);
	expect(untouched.map(({ beatmap }) => beatmap.notes)).toEqual(
		others.map(({ beatmap }) => beatmap.notes)
	);

	// A stage that is lit another way gets the lights carried over or new ones, in every difficulty.
	await page.getByRole('tab', { name: 'Stage' }).click();
	await page.getByRole('searchbox', { name: 'Search stages' }).fill('Weeknd');
	await page.getByText('The Weeknd', { exact: true }).click();
	const carryOver = page.getByRole('button', { name: 'Carry them over' });
	await carryOver.click();
	await expect(carryOver).toBeHidden();
	const carried = await downloadedLevel(page);
	for (const { beatmap } of carried.difficulties) {
		expect(beatmap.colorGroups.length).toBeGreaterThan(0);
		expect(beatmap.basicEvents).toEqual([]);
	}
	await undo.click();
	await page.getByRole('button', { name: 'Generate new ones' }).click();
	await expect(cancel).toBeVisible();
	await expect(cancel).toBeHidden({ timeout: generationMilliseconds });
	await expect(carryOver).toBeHidden();
	const relit = await downloadedLevel(page);
	for (const { beatmap } of relit.difficulties) {
		expect(beatmap.colorGroups.length).toBeGreaterThan(0);
	}
	expect(relit.difficulties[2].beatmap.notes).toEqual(notes);
});

test('starts an empty level on the beat of the song, without loading what writes notes', async ({
	page
}, testInfo) => {
	test.setTimeout(120_000);
	const song = testInfo.outputPath('Test Band - Test Song.mp3');
	testSong(song);
	await skipIntroductions(page);
	const models: string[] = [];
	page.context().on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (pathname.endsWith('.onnx')) models.push(pathname);
	});
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles(song);
	await page.getByRole('button', { name: 'Start empty' }).click();
	await expect(page.getByRole('button', { name: 'Download' })).toBeVisible({
		timeout: generationMilliseconds
	});
	const { difficulties, info } = await downloadedLevel(page);
	expect(info.beatsPerMinute).toBe(120);
	expect(difficulties.map(({ name }) => name)).toEqual(['Expert']);
	expect(difficulties[0].beatmap.notes).toEqual([]);
	expect(models.toSorted()).toEqual(['/generation/encoder_int8.onnx', '/generation/features.onnx']);
});
