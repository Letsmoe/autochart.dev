import { describe, expect, it } from 'vitest';
import { CutDirection, emptyBeatmap, TempoMap, type Note } from '#lib/level/index.ts';
import { aimAt, aimSelected, directSelected, turned } from './flow';

const { up, down, right, upRight, downRight, downLeft, upLeft, any } = CutDirection;
const tempo = new TempoMap(120);

function note(beat: number, direction: number, color = 0, angleOffset = 0): Note {
	return { beat, x: 1, y: 0, color, direction, angleOffset };
}

function inRow(directions: number[]): Note[] {
	return directions.map((direction, index) => note(index, direction));
}

/** Selects the notes with these numbers and points them that way. */
function directed(notes: Note[], chosen: number[], direction: number) {
	const beatmap = { ...emptyBeatmap(), notes };
	const edit = directSelected(
		beatmap,
		new Set(chosen.map((index) => notes[index])),
		tempo,
		direction
	);
	return { ...edit, directions: edit.beatmap.notes.map((item) => item.direction) };
}

describe('turning a note', () => {
	it('turns the notes before and after it, and those around them', () => {
		const { directions, followerCount, selection, beatmap } = directed(
			inRow([down, up, down, up, down]),
			[2],
			up
		);
		expect(directions).toEqual([up, down, up, down, up]);
		expect(followerCount).toBe(4);
		expect([...selection]).toEqual([beatmap.notes[2]]);
	});

	it('leaves notes alone that still fit', () => {
		const notes = inRow([up, down, up]);
		const { beatmap, followerCount } = directed(notes, [1], downRight);
		expect(followerCount).toBe(0);
		expect(beatmap.notes[0]).toBe(notes[0]);
	});

	it('keeps the slant of the notes that follow', () => {
		expect(directed(inRow([upLeft, down, upRight]), [1], up).directions).toEqual([
			downRight,
			up,
			downLeft
		]);
	});

	it('keeps resets that were there before', () => {
		expect(directed(inRow([down, up, up, down]), [0], up).directions).toEqual([up, down, up, down]);
		expect(directed(inRow([down, down, down]), [1], downLeft).directions).toEqual([
			down,
			downLeft,
			down
		]);
	});

	it('stops at a dot, a long break and the other hand', () => {
		expect(directed(inRow([down, any, down]), [0], up).directions).toEqual([up, any, down]);
		expect(directed([note(0, down), note(4, up)], [0], up).directions).toEqual([up, up]);
		expect(directed([note(0, down), note(1, up, 1)], [0], up).directions).toEqual([up, up]);
	});

	it('does not touch what is selected too', () => {
		expect(directed(inRow([down, up, down]), [0, 1], down).directions).toEqual([down, down, up]);
	});

	it('takes the other notes of the same swing along', () => {
		const notes = [note(0, down), { ...note(0, down), y: 1 }, note(1, up)];
		expect(directed(notes, [0], up).directions).toEqual([up, up, down]);
	});

	it('takes arcs along but leaves the heads of chains', () => {
		const notes = inRow([down, up, down]);
		const end = { color: 0, x: 1, y: 0 };
		const arc = {
			...end,
			beat: 0,
			direction: down,
			headMultiplier: 1,
			tailBeat: 1,
			tailX: 1,
			tailY: 0,
			tailDirection: up,
			tailMultiplier: 1,
			midAnchor: 0
		};
		const chain = {
			...end,
			beat: 2,
			direction: down,
			tailBeat: 2.1,
			tailX: 1,
			tailY: 0,
			slices: 3,
			squish: 1
		};
		const beatmap = { ...emptyBeatmap(), notes, arcs: [arc], chains: [chain] };
		const edit = directSelected(beatmap, new Set([notes[0], arc]), tempo, up);
		expect(edit.beatmap.notes.map(({ direction }) => direction)).toEqual([up, down, down]);
		expect(edit.beatmap.arcs[0]).toMatchObject({ direction: up, tailDirection: down });
		expect(edit.selection).toEqual(new Set([edit.beatmap.notes[0], edit.beatmap.arcs[0]]));
	});
});

describe('angles', () => {
	it('uses the nearest direction', () => {
		expect(aimAt(270)).toEqual({ direction: down, angleOffset: 0 });
		expect(aimAt(-75)).toEqual({ direction: down, angleOffset: 15 });
		expect(turned(note(0, down), 15)).toEqual({ direction: down, angleOffset: 15 });
		expect(turned(note(0, down, 0, 15), 15)).toEqual({ direction: downRight, angleOffset: -15 });
		expect(turned(note(0, right), -45)).toEqual({ direction: downRight, angleOffset: 0 });
		expect(turned(note(0, any), 45)).toEqual({ direction: any, angleOffset: 45 });
	});

	it('follows once the angles make a reset', () => {
		const notes = inRow([down, up]);
		const beatmap = { ...emptyBeatmap(), notes };
		const after = (degrees: number) =>
			aimSelected(beatmap, new Set([notes[0]]), tempo, (item) => turned(item, degrees)).beatmap
				.notes[1].direction;
		expect(after(90)).toBe(up);
		expect(after(105)).toBe(down);
	});
});
