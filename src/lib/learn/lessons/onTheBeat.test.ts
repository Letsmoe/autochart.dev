import { describe, expect, it } from 'vitest';
import { beatmapOf, every, left, note, right, run } from '../notation.ts';
import { messages } from './checking.ts';
import { onTheBeat } from './onTheBeat.ts';

describe('hit the beat', () => {
	it('accepts the shipped solution', () => {
		expect(messages(onTheBeat, onTheBeat.solution())).toEqual([]);
	});

	it('accepts other good solutions', () => {
		const oneHanded = run(every(1, 4, 20), [right]);
		const sparse = run([4, 5, 7, 8, 10, 11, 12, 13, 15, 16, 18, 19], [left, right]);
		expect(messages(onTheBeat, beatmapOf({ notes: oneHanded }))).toEqual([]);
		expect(messages(onTheBeat, beatmapOf({ notes: sparse }))).toEqual([]);
	});

	it('points at a note between the drums', () => {
		const stray = note(5.5, right, 3, 1);
		const beatmap = beatmapOf({ notes: [...onTheBeat.solution().notes, stray] });
		expect(messages(onTheBeat, beatmap)).toContain('There is no drum at beat 5.5.');
	});

	it('names the empty bar', () => {
		const beatmap = beatmapOf({ notes: run(every(1, 4, 16), [right, left]) });
		expect(messages(onTheBeat, beatmap)).toEqual([
			'Bar 4 needs at least 3 notes. It starts at beat 16.'
		]);
	});

	it('does not pass as it starts', () => {
		expect(messages(onTheBeat, onTheBeat.start())).not.toEqual([]);
	});
});
