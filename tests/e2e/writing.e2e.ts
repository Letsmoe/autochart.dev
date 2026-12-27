import { existsSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from '../support/browserTest';
import { downloadedLevel, noteCount, skipIntroductions, testSong } from './editing';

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
	await page.getByRole('checkbox', { name: 'Easy' }).check();
	await page.getByRole('checkbox', { name: 'Hard' }).check();
	await page.getByRole('slider', { name: 'Holds (arcs)' }).fill('-1');
	await page.getByRole('button', { name: 'Generate', exact: true }).click();
	await expect(page.getByText('The new difficulties are added.')).toBeVisible({
		timeout: generationMilliseconds
	});
	const { difficulties } = await downloadedLevel(page);
	expect(difficulties.map(({ name }) => name)).toEqual(['Easy', 'Hard', 'Expert']);
	expect(difficulties[2].beatmap.notes).toEqual(notes);
	expect(difficulties[1].beatmap.notes.length).toBeGreaterThan(5);
	expect(difficulties[1].beatmap.arcs).toEqual([]);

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
	const cancel = page.getByRole('button', { name: 'Cancel' });
	await expect(cancel).toBeVisible();
	await expect(cancel).toBeHidden({ timeout: generationMilliseconds });
	await expect(carryOver).toBeHidden();
	const relit = await downloadedLevel(page);
	for (const { beatmap } of relit.difficulties) {
		expect(beatmap.colorGroups.length).toBeGreaterThan(0);
	}
	expect(relit.difficulties[2].beatmap.notes).toEqual(notes);
});
