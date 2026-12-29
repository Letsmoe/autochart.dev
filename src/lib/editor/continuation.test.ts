import { describe, expect, it } from 'vitest';
import { clipAround, continuationInFrames } from '#lib/generation/clip.ts';
import type { GivenInstant } from '#lib/generation/types.ts';
import { emptyBeatmap, type Difficulty, type Level, type Note } from '#lib/level/index.ts';
import { continuationOf, densityOf } from './continuation';
import { takeOver } from './difficulties';

function note(beat: number, color = 0, x = 1): Note {
	return { beat, x, y: 0, color, direction: 1, angleOffset: 0 };
}

function difficultyWith(notes: Note[]): Difficulty {
	return {
		characteristic: 'Standard',
		name: 'Expert',
		noteJumpSpeed: 15,
		noteJumpOffset: 0,
		environmentIndex: 0,
		colorSchemeIndex: 0,
		fileName: 'ExpertStandard.dat',
		unknown: {},
		beatmap: { ...emptyBeatmap(), notes }
	};
}

/** At 120 beats per minute, so that two beats are a second. */
function levelWith(difficulty: Difficulty): Level {
	return {
		info: { beatsPerMinute: 120, songFileName: 'song.egg', unknown: {} } as Level['info'],
		difficulties: [difficulty],
		files: new Map()
	};
}

function instant(seconds: number): GivenInstant {
	return { seconds, left: [1, 0, 1], right: null };
}

describe('writing on', () => {
	it('gives the generator the notes outside the span, both hands of a moment together', () => {
		const difficulty = difficultyWith([note(2), note(2, 1, 2), note(4), note(8, 1, 2)]);
		const span = { firstSeconds: 1.9, endSeconds: 3 };
		const { given } = continuationOf(levelWith(difficulty), difficulty, span);
		expect(given).toEqual([
			{ seconds: 1, left: [1, 0, 1], right: [2, 0, 1] },
			{ seconds: 4, left: null, right: [2, 0, 1] }
		]);
	});

	it('leaves out notes that are not in the grid', () => {
		const difficulty = difficultyWith([note(2, 0, 7), note(4)]);
		const span = { firstSeconds: 10, endSeconds: Infinity };
		const { given } = continuationOf(levelWith(difficulty), difficulty, span);
		expect(given.map(({ seconds }) => seconds)).toEqual([2]);
	});

	it('measures how dense the notes are without the breaks', () => {
		const times = [0, 0.5, 1, 1.5, 2, 2.5, 3, 30, 30.5, 31, 31.5, 32, 32.5, 33];
		expect(densityOf(times.map(instant))).toBeCloseTo(2);
		expect(densityOf([instant(0), instant(1)])).toBeUndefined();
	});

	it('asks for as many notes as there are around the span, or as were chosen', () => {
		const difficulty = difficultyWith(Array.from({ length: 20 }, (_, index) => note(index)));
		const level = levelWith(difficulty);
		const span = { firstSeconds: 20, endSeconds: 30 };
		expect(continuationOf(level, difficulty, span).instantsPerSecond).toBeCloseTo(2);
		expect(continuationOf(level, difficulty, span, 5).instantsPerSecond).toBe(5);
	});

	it('hears only what lies around the span', () => {
		const inSong = { firstSeconds: 60, endSeconds: 70, given: [] };
		expect(clipAround(inSong, 200)).toEqual({ startSeconds: 52, endSeconds: 72 });
		const toEnd = { firstSeconds: 60, endSeconds: Infinity, given: [] };
		expect(clipAround(toEnd, 200)).toEqual({ startSeconds: 52, endSeconds: 200 });
		const atStart = { firstSeconds: 1, endSeconds: 2, given: [] };
		expect(clipAround(atStart, 200)).toEqual({ startSeconds: 0, endSeconds: 6 });
	});

	it('counts frames from where the clip begins, and keeps far notes as examples', () => {
		const continuation = {
			firstSeconds: 60,
			endSeconds: Infinity,
			given: [instant(10), instant(55)]
		};
		const frames = continuationInFrames(continuation, { startSeconds: 52, endSeconds: 200 });
		expect(frames.given).toEqual([[300, [1, 0, 1], null]]);
		expect(frames.examples).toHaveLength(2);
		expect([frames.firstFrame, frames.endFrame]).toEqual([800, 14_800]);
	});

	it('puts what was generated from a clip where it belongs in the song', () => {
		const target = difficultyWith([note(2), note(100), note(110)]);
		const written = difficultyWith([note(8, 0, 0), note(12, 0, 0)]);
		const level = takeOver(levelWith(target), target, {
			source: levelWith(written),
			sourceDifficulty: written,
			part: 'notes',
			span: { firstSeconds: 45, endSeconds: 52 },
			startSeconds: 44
		});
		expect(level.difficulties[0].beatmap.notes.map(({ beat, x }) => [beat, x])).toEqual([
			[2, 1],
			[96, 0],
			[100, 0],
			[110, 1]
		]);
	});

	it('drops an arc to a note that is replaced', () => {
		const target = difficultyWith([note(2), note(20)]);
		const arc = { beat: 2, tailBeat: 20 } as Difficulty['beatmap']['arcs'][number];
		target.beatmap.arcs = [arc];
		const written = difficultyWith([note(20)]);
		const level = takeOver(levelWith(target), target, {
			source: levelWith(written),
			sourceDifficulty: written,
			part: 'notes',
			span: { firstSeconds: 5, endSeconds: 20 }
		});
		expect(level.difficulties[0].beatmap.arcs).toEqual([]);
	});
});
