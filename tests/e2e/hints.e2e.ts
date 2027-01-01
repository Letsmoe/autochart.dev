import { strToU8, zipSync } from 'fflate';
import { expect, test } from '../support/browserTest';
import { levelFiles, tinyPng } from '../support/levelFixture';
import { makeSong } from '../support/songs';
import { openTab, skipIntroductions } from './editing';

function note(time: number, column: number, row: number, type: number, direction = 1) {
	return {
		_time: time,
		_lineIndex: column,
		_lineLayer: row,
		_type: type,
		_cutDirection: direction
	};
}

/** One place for each of a few rules. */
function levelWithProblems(): Buffer {
	const chart = {
		_version: '2.0.0',
		_notes: [
			// Side by side
			note(4, 1, 0, 0),
			note(4, 2, 0, 0),
			// Twice the same way
			note(8, 2, 0, 1),
			note(8.5, 3, 0, 1),
			// Towards each other
			note(12, 1, 1, 0, 3),
			note(12, 2, 1, 1, 2),
			// Hidden
			note(16, 1, 1, 0),
			note(16.3, 1, 1, 1),
			// In and behind a wall
			note(21, 0, 0, 0),
			note(25, 3, 1, 1),
			// Before a bomb
			note(28, 1, 1, 0),
			{ ...note(28.5, 1, 0, 3), _cutDirection: 0 }
		],
		_obstacles: [
			{ _time: 20, _duration: 2, _lineIndex: 0, _type: 0, _width: 1 },
			{ _time: 24, _duration: 2, _lineIndex: 2, _type: 0, _width: 1 }
		],
		_events: []
	};
	return Buffer.from(
		zipSync({
			...levelFiles(),
			'Chart.dat': strToU8(JSON.stringify(chart)),
			'song.egg': makeSong('Hints'),
			'cover.png': tinyPng()
		})
	);
}

test('show what is wrong with a picture of it and go there @draws3d', async ({ page }) => {
	test.setTimeout(60_000);
	await skipIntroductions(page);
	await page.goto('/editor');
	await page.getByLabel('Song or level zip').setInputFiles({
		name: 'level.zip',
		mimeType: 'application/zip',
		buffer: levelWithProblems()
	});
	await openTab(page, 'Hints');

	const unplayable = page.getByRole('region', { name: 'Cannot be played' });
	const ranked = page.getByRole('region', { name: 'Only for ranked levels' });
	await expect(unplayable.getByRole('list')).toHaveCount(6);
	await expect(ranked.getByRole('list', { name: 'Short level' })).toBeVisible();

	const sideBySide = unplayable
		.getByRole('list', { name: 'One swing cannot hit both' })
		.getByRole('button');
	const picture = sideBySide.locator('canvas');
	// Notes are much brighter than the empty picture
	await expect
		.poll(
			() =>
				picture.evaluate((canvas: HTMLCanvasElement) => {
					const context = canvas.getContext('2d');
					const pixels = context?.getImageData(0, 0, canvas.width, canvas.height).data || [];
					return pixels.filter((value, index) => index % 4 === 0 && value > 150).length;
				}),
			{ timeout: 30_000 }
		)
		.toBeGreaterThan(500);
	await sideBySide.click();
	await expect(page.getByRole('button', { name: 'Column 2, row 1: red note' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Column 3, row 1: red note' })).toBeVisible();

	// Without one of the notes, there is nothing wrong any more.
	await page.keyboard.press('Delete');
	await expect(sideBySide).toHaveCount(0);
});
