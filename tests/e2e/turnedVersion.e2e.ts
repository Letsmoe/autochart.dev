import { existsSync, readFileSync } from 'node:fs';
import { laneRotationAt, type Difficulty, type Level } from '../../src/lib/level/index.ts';
import { expect, test } from '../support/browserTest';
import { createLevelUpload } from '../support/levelFixture';
import { downloadedLevel, openTab, skipIntroductions, testSong, unfold } from './editing';

/** Without a graphics card and beside other tests. */
const turningMilliseconds = 60_000;

test.skip(
	!existsSync('static/generation/files.json'),
	'The generator is not built, see wasm/build.sh.'
);

function named(level: Level, characteristic: string): Difficulty | undefined {
	return level.difficulties.find((difficulty) => difficulty.characteristic === characteristic);
}

test('make a 90° and a 360° version, find the turns in the file and undo one', async ({
	page
}, testInfo) => {
	test.setTimeout(3 * turningMilliseconds);
	const songPath = testInfo.outputPath('song.ogg');
	testSong(songPath);
	const models: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (pathname.endsWith('.onnx')) models.push(pathname.replace('/generation/', ''));
	});
	await skipIntroductions(page);
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: Buffer.from(createLevelUpload({ noteCount: 38, song: readFileSync(songPath) }))
	});
	await openTab(page, 'Difficulties');
	await unfold(page, '360° or 90° version');
	const added = page.getByText('The new version is added.');
	const lane = page.getByRole('group', { name: 'Lane of new objects' });

	await page.getByRole('button', { name: 'Make 90°' }).click();
	await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(lane).toBeHidden();

	await page.getByRole('button', { name: 'Make 90°' }).click();
	await expect(added.first()).toBeVisible({ timeout: turningMilliseconds });
	await expect(lane).toBeVisible();
	await expect(page.getByRole('button', { name: 'Make 90°' })).toBeHidden();
	expect([...new Set(models)].toSorted()).toEqual([
		'encoder_int8.onnx',
		'features.onnx',
		'turning_frames_int8.onnx',
		'turning_steps_int8.onnx'
	]);

	await page.getByRole('button', { name: 'Make 360°' }).click();
	await expect(page.getByRole('button', { name: 'Make 360°' })).toBeHidden();
	await expect(page.getByRole('button', { name: 'Cancel' })).toBeHidden({
		timeout: turningMilliseconds
	});
	const level = await downloadedLevel(page);
	const standard = named(level, 'Standard') as Difficulty;
	for (const [characteristic, limit] of [
		['90Degree', 45],
		['360Degree', 180]
	] as const) {
		const { beatmap, name } = named(level, characteristic) as Difficulty;
		const { notes, rotationEvents } = beatmap;
		expect(name).toBe('Expert');
		expect(notes).toEqual(standard.beatmap.notes);
		expect(rotationEvents.length).toBeGreaterThan(0);
		const sides = notes.map(({ beat }) => laneRotationAt(rotationEvents, beat));
		expect(Math.max(...sides.map(Math.abs))).toBeLessThanOrEqual(limit);
	}

	await page.keyboard.press('Control+z');
	const undone = await downloadedLevel(page);
	expect(named(undone, '360Degree')).toBeUndefined();
	expect(named(undone, '90Degree')).toBeDefined();
});
