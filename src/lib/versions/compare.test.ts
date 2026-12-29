import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { insert } from '#lib/editor/operations.ts';
import type { Beatmap, Level, Note } from '#lib/level/index.ts';
import { levelFiles } from '../../../tests/support/levelFixture';
import { compareLevels, countText } from './compare';
import { packVersion, unpackVersion } from './content';

/** As the editor compares it: in the form in which versions are stored. */
async function loadLevel(): Promise<Level> {
	const level = await unpackVersion(zipSync(levelFiles()));
	return unpackVersion(await packVersion(level));
}

function withBeatmap(level: Level, change: (beatmap: Beatmap) => Beatmap): Level {
	const [first] = level.difficulties;
	return { ...level, difficulties: [{ ...first, beatmap: change(first.beatmap) }] };
}

function withNotes(level: Level, change: (notes: Note[]) => Note[]): Level {
	return withBeatmap(level, (beatmap) => ({ ...beatmap, notes: change(beatmap.notes) }));
}

describe('compareLevels', () => {
	it('finds nothing after a version was stored and read again', async () => {
		const level = await loadLevel();
		const read = await unpackVersion(await packVersion(level));
		expect(compareLevels(level, read)).toEqual({ details: [], difficulties: [] });
	});

	it('counts added, removed, changed and moved notes', async () => {
		const level = await loadLevel();
		const added = withBeatmap(
			level,
			(beatmap) => insert(beatmap, 'notes', [{ ...beatmap.notes[0], beat: 100.5 }]).beatmap
		);
		const changed = withNotes(added, ([, second, third, ...others]) => [
			{ ...second, direction: 0 },
			{ ...third, x: 3, y: 2 },
			...others
		]);

		const [difficulty] = compareLevels(level, changed).difficulties;

		expect(difficulty.status).toBe('kept');
		expect(difficulty.lists).toHaveLength(1);
		expect(countText(difficulty.lists[0])).toBe('1 added, 1 removed, 2 changed');
	});

	it('does not count another tempo grid as a change of every note', async () => {
		const level = await loadLevel();
		const doubled = withNotes(level, (notes) =>
			notes.map((note) => ({ ...note, beat: note.beat * 2 }))
		);
		const faster = { ...doubled, info: { ...doubled.info, beatsPerMinute: 240 } };

		const changes = compareLevels(level, faster);

		expect(changes.details).toEqual(['Tempo: 120 → 240 BPM']);
		expect(changes.difficulties).toEqual([]);
	});

	it('tells of new difficulties, settings and details', async () => {
		const level = await loadLevel();
		const [expert] = level.difficulties;
		const hard = { ...expert, name: 'Hard' as const };
		const next = {
			...level,
			info: { ...level.info, songName: 'Another name' },
			difficulties: [{ ...expert, noteJumpSpeed: 18 }, hard]
		};

		const changes = compareLevels(level, next);

		expect(changes.details).toEqual(['Song name: “Fixture Song” → “Another name”']);
		expect(changes.difficulties.map(({ status }) => status)).toEqual(['kept', 'added']);
		expect(changes.difficulties[0].notes).toEqual(['Note jump speed: 16 → 18']);
	});
});
