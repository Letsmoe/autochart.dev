import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { History } from '#lib/editor/history.ts';
import { insert } from '#lib/editor/operations.ts';
import { handmadeShare, recordGenerated } from '#lib/level/authorship.ts';
import type { Beatmap, Level } from '#lib/level/index.ts';
import { applyOperations, changeBetween, shareLevel } from '#lib/sharing/sharedLevel.ts';
import { levelFiles } from '../../../tests/support/levelFixture';
import { compareLevels } from './compare';
import { packVersion, unpackVersion } from './content';
import { restored } from './restore';

async function loadLevel(): Promise<Level> {
	const level = await asVersion(await unpackVersion(zipSync(levelFiles())));
	const files = new Map([['cover.png', new Uint8Array([1, 2, 3])]]);
	return { ...recordGenerated(level), files };
}

async function asVersion(level: Level): Promise<Level> {
	return unpackVersion(await packVersion(level));
}

function withBeatmap(level: Level, change: (beatmap: Beatmap) => Beatmap): Level {
	const [first] = level.difficulties;
	return { ...level, difficulties: [{ ...first, beatmap: change(first.beatmap) }] };
}

/** Ten notes written by hand. */
function edited(level: Level): Level {
	return withBeatmap(level, (beatmap) => {
		const notes = Array.from({ length: 10 }, (_, index) => ({
			...beatmap.notes[0],
			beat: 100 + index
		}));
		return insert(beatmap, 'notes', notes).beatmap;
	});
}

describe('restored', () => {
	it('returns the level itself if the version says the same', async () => {
		const level = await loadLevel();
		expect(restored(level, await asVersion(level))).toBe(level);
	});

	it('brings the version back with the objects that are still there', async () => {
		const before = await loadLevel();
		const current = edited(before);

		const back = restored(current, await asVersion(before));

		expect(compareLevels(before, back)).toEqual({ details: [], difficulties: [] });
		expect(back.files).toBe(current.files);
		expect(back.difficulties[0].beatmap.notes[0]).toBe(current.difficulties[0].beatmap.notes[0]);
	});

	it('can be undone', async () => {
		const before = await loadLevel();
		const current = edited(before);
		const history = new History(current);

		history.push(restored(current, await asVersion(before)));

		expect(history.undo()).toBe(current);
	});

	it('leaves the share of work by hand as it was in the version', async () => {
		const generated = await loadLevel();
		const current = edited(generated);
		expect(handmadeShare(current)).toBeGreaterThan(0.1);

		const back = restored(current, await asVersion(generated));

		expect(handmadeShare(back)).toBe(0);
		expect(handmadeShare(restored(back, await asVersion(current)))).toBe(handmadeShare(current));
	});

	it('is a change of only what differs for those who edit the level too', async () => {
		const before = await loadLevel();
		const current = edited(before);
		const shared = shareLevel(current);

		const version = await asVersion(before);
		const change = changeBetween(shared, restored(shared.level, version));

		expect(change.operations.map(({ kind }) => kind)).toEqual(Array(10).fill('remove'));
		const applied = applyOperations(shared, change.operations);
		expect(compareLevels(before, applied.level).difficulties).toEqual([]);
	});
});
