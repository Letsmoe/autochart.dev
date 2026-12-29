import { describe, expect, it } from 'vitest';
import { insert, setValues } from '#lib/editor/operations.ts';
import { gridEvents } from '#lib/editor/tempoGrid.ts';
import {
	emptyBeatmap,
	TempoMap,
	type Beatmap,
	type Difficulty,
	type Level
} from '#lib/level/index.ts';
import type { Operation } from './operations';
import { applyOperations, changeBetween, sharedTempo, shareLevel } from './sharedLevel';
import { caughtUp } from './tempoCatchUp';

const placed = { beat: 4, x: 0, y: 0, color: 0, direction: 1, angleOffset: 0 };
const wall = { beat: 8, x: 0, y: 0, duration: 2, width: 1, height: 5 };

function sampleLevel(): Level {
	const beatmap: Beatmap = { ...emptyBeatmap(), notes: [placed], walls: [wall] };
	const difficulty = {
		characteristic: 'Standard',
		name: 'Expert',
		label: '',
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		unknown: {},
		beatmap
	} as unknown as Difficulty;
	const info = { beatsPerMinute: 120, coverFileName: 'cover.png', songFileName: 'song.egg' };
	return { info, difficulties: [difficulty], files: new Map() } as unknown as Level;
}

function secondsOf(level: Level, beat: number): number {
	const { beatmap } = level.difficulties[0];
	return new TempoMap(level.info.beatsPerMinute, beatmap.bpmEvents).seconds(beat);
}

/** What comes out if somebody edits on the old grid while somebody else sets another one. */
function editedOnOldGrid(edit: (beatmap: Beatmap) => Beatmap): Level {
	const before = shareLevel(sampleLevel());
	const [difficulty] = before.level.difficulties;
	const difficulties = [{ ...difficulty, beatmap: edit(difficulty.beatmap) }];
	const { operations } = changeBetween(before, { ...before.level, difficulties });
	const grid = { beatsPerMinute: 150, firstBeatSeconds: 0.3 };
	const to = { beatsPerMinute: 150, events: gridEvents(grid), eventsOf: {} };
	const tempo: Operation = { kind: 'tempo', to };
	const retimed = applyOperations(before, [tempo]);
	const change = { revision: 1, from: sharedTempo(before), to };
	return applyOperations(retimed, caughtUp(operations, change, retimed)).level;
}

describe('changes made on a grid that the level no longer has', () => {
	it('add notes at the same moment of the song', () => {
		const level = editedOnOldGrid(
			(beatmap) => insert(beatmap, 'notes', [{ ...placed, beat: 7 }]).beatmap
		);
		const seconds = level.difficulties[0].beatmap.notes.map(({ beat }) => secondsOf(level, beat));
		expect(seconds[0]).toBeCloseTo(2, 2);
		expect(seconds[1]).toBeCloseTo(3.5, 2);
	});

	it('move notes to the same moment of the song', () => {
		const level = editedOnOldGrid(
			(beatmap) => setValues(beatmap, new Set([beatmap.notes[0]]), { beat: 5 }).beatmap
		);
		const [note] = level.difficulties[0].beatmap.notes;
		expect(secondsOf(level, note.beat)).toBeCloseTo(2.5, 2);
	});

	it('keep how long walls last', () => {
		const level = editedOnOldGrid(
			(beatmap) => setValues(beatmap, new Set([beatmap.walls[0]]), { duration: 4 }).beatmap
		);
		const [changed] = level.difficulties[0].beatmap.walls;
		const end = secondsOf(level, changed.beat + changed.duration);
		expect(end - secondsOf(level, changed.beat)).toBeCloseTo(2, 2);
	});
});
