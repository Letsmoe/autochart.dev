import { describe, expect, it } from 'vitest';
import { TempoMap, type Note } from '#lib/level/index.ts';
import { beatOfInstant, turningInstants } from './turningInstants';

/** Two beats are a second. */
const tempo = new TempoMap(120);

function note(beat: number, color: number, x: number, y: number, direction: number): Note {
	return { beat, color, x, y, direction, angleOffset: 0 };
}

describe('the notes that the turning model reads', () => {
	it('joins the notes of both hands at one moment', () => {
		const notes = [note(2, 0, 1, 0, 1), note(2, 1, 2, 0, 1), note(4, 1, 3, 1, 3)];
		expect(turningInstants(notes, tempo)).toEqual([
			[100, [1, 0, 1], [2, 0, 1]],
			[200, null, [3, 1, 3]]
		]);
	});

	it('keeps the note of a stack that the saber meets first', () => {
		const stack = [note(2, 0, 1, 0, 1), note(2, 0, 1, 1, 1), note(2, 0, 1, 2, 8)];
		expect(turningInstants(stack, tempo)).toEqual([[100, [1, 2, 1], null]]);
	});

	it('takes a slider as one cut, but not a quick cut back', () => {
		const slider = [note(2, 0, 1, 2, 1), note(2.06, 0, 1, 1, 8), note(2.12, 0, 1, 0, 8)];
		expect(turningInstants(slider, tempo)).toEqual([[100, [1, 2, 1], null]]);
		const cuts = [note(2, 0, 1, 2, 1), note(2.1, 0, 1, 0, 0)];
		expect(turningInstants(cuts, tempo)).toHaveLength(2);
	});

	it('leaves out notes beside the grid', () => {
		expect(turningInstants([note(2, 0, 1.5, 0, 1), note(4, 0, -1, 0, 1)], tempo)).toEqual([]);
	});

	it('rounds halves like Python and finds the first beat again', () => {
		const beats = [0.25, 0.75, 0.754];
		const notes = beats.map((beat) => note(beat, 1, 2, 0, 1));
		const frames = turningInstants(notes, tempo).map(([frame]) => frame);
		expect(frames).toEqual([12, 38]);
		expect(frames.map((frame) => beatOfInstant(beats, frame, tempo))).toEqual([0.25, 0.75]);
	});
});
