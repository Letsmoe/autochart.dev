import { describe, expect, it } from 'vitest';
import { CutDirection, emptyBeatmap, type Bomb, type Note } from '#lib/level/index.ts';
import { starsOf } from '#lib/rating/starRating.ts';

const beatsPerMinute = 60;
const seconds = 120;

function chart(notes: Note[], bombs: Bomb[] = []) {
	return {
		characteristic: 'Standard',
		name: 'Expert',
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		environmentIndex: 0,
		colorSchemeIndex: 0,
		fileName: 'Expert.dat',
		unknown: {},
		beatmap: { ...emptyBeatmap(), notes, bombs }
	};
}

/** Hands take turns, and each goes down and up. */
function streamNote(beat: number, index: number): Note {
	const directions = [CutDirection.down, CutDirection.down, CutDirection.up, CutDirection.up];
	const color = index % 2;
	return { beat, x: 1 + color, y: 0, color, direction: directions[index % 4], angleOffset: 0 };
}

function stream(notesPerSecond: number, length = seconds): Note[] {
	return Array.from({ length: notesPerSecond * length }, (_, index) =>
		streamNote(index / notesPerSecond, index)
	);
}

function starsOfNotes(notes: Note[], bombs: Bomb[] = []): number {
	return starsOf(chart(notes, bombs), beatsPerMinute);
}

/** Every note `count` times, `gap` seconds apart. */
function repeated(notes: Note[], count: number, gap: number): Note[] {
	return notes.flatMap((note) =>
		Array.from({ length: count }, (_, index) => ({ ...note, beat: note.beat + index * gap }))
	);
}

describe('starsOf', () => {
	it('gives faster charts more stars', () => {
		const stars = [2, 4, 8, 12, 16].map((speed) => starsOfNotes(stream(speed)));
		expect(stars).toEqual([...stars].sort((first, second) => first - second));
		expect(stars[0]).toBeLessThan(2.5);
		expect(stars[4]).toBeGreaterThan(8);
	});

	it('gives the same stars every time', () => {
		expect(starsOfNotes(stream(6))).toBe(starsOfNotes(stream(6)));
	});

	it('gives nothing without notes and little for a few', () => {
		expect(starsOfNotes([])).toBe(0);
		expect(starsOfNotes([streamNote(0, 0), streamNote(110, 1)])).toBeLessThan(1.5);
	});

	it('gives a short burst less than the same speed for minutes', () => {
		expect(starsOfNotes(stream(10, 8))).toBeLessThan(starsOfNotes(stream(10)) / 1.5);
	});

	it('is not fooled by notes that one swing cuts together', () => {
		const spread = repeated(stream(4), 2, 0.07);
		const dots = spread.map((note) => ({ ...note, direction: CutDirection.any }));
		expect(starsOfNotes(dots)).toBeLessThan(6);
		expect(starsOfNotes(repeated(stream(2), 10, 0))).toBeLessThan(5);
	});

	it('is not fooled by thousands of bombs', () => {
		const bombs = Array.from({ length: 6000 }, (_, index) => ({ beat: index / 50, x: 0, y: 2 }));
		expect(starsOfNotes(stream(2), bombs)).toBeLessThanOrEqual(starsOfNotes(stream(2)) + 0.5);
	});

	it('never goes beyond the hardest charts it knows', () => {
		expect(starsOfNotes(stream(100))).toBeLessThanOrEqual(15);
	});
});
