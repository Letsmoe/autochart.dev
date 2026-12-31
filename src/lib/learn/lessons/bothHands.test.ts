import { describe, expect, it } from 'vitest';
import { beatmapOf, down, every, left, note, right, run, up } from '../notation.ts';
import { bothHands } from './bothHands.ts';
import { messages } from './checking.ts';

const given = () => bothHands.start().notes;

/** Bars 3 and 4 with the hands taking turns in these columns. */
function finish(columns: number[], beats = every(1, 12, 20)) {
	const notes = run(beats, [right, left], [down, down, up, up]);
	return beatmapOf({
		notes: [...given(), ...notes.map((item, index) => ({ ...item, x: columns[index] }))]
	});
}

describe('two hands', () => {
	it('accepts the shipped solution', () => {
		expect(messages(bothHands, bothHands.solution())).toEqual([]);
	});

	it('accepts other good solutions', () => {
		expect(messages(bothHands, finish([1, 1, 2, 1, 2, 1, 2, 1]))).toEqual([]);
		expect(messages(bothHands, finish([2, 1, 2, 2, 3, 0, 2, 1]))).toEqual([]);
	});

	it('asks for a crossover', () => {
		expect(messages(bothHands, finish([2, 1, 2, 1, 2, 1, 2, 1]))).toEqual([
			'Nothing crosses over yet. Put a note on the other hand’s side.'
		]);
	});

	it('asks the idle hand to join', () => {
		const notes = run(every(2, 12, 20), [right], [down, up]).map((item) => ({ ...item, x: 1 }));
		const found = messages(bothHands, beatmapOf({ notes: [...given(), ...notes] }));
		expect(found).toContain('Your left hand needs at least 3 notes from beat 12 on.');
	});

	it('refuses hands crossed at the same moment', () => {
		const crossed = [note(20, left, 2, 0, down), note(20, right, 1, 0, down)];
		const beatmap = beatmapOf({ notes: [...bothHands.solution().notes, ...crossed] });
		expect(messages(bothHands, beatmap)).toContain(
			'Both hands cross at the same moment at beat 20. Cross one at a time.'
		);
	});
});
