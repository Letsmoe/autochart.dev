import { describe, expect, it } from 'vitest';
import { TempoMap, type Note } from '#lib/level/index.ts';
import type { MissedNote } from '#lib/shared/rankings/missedNotes.ts';
import { missedSpots } from './missedSpots';

/** At 120 beats a minute a beat is half a second. */
const tempo = new TempoMap(120, []);
const noteAt = (beat: number): Note => ({
	beat,
	x: 1,
	y: 0,
	color: 0,
	direction: 1,
	angleOffset: 0
});

function missedAt(beat: number, missShare: number): MissedNote {
	return { milliseconds: beat * 500, x: 1, y: 0, color: 0, direction: 1, missShare };
}

describe('where players miss', () => {
	it('marks only notes that are still as they were played', () => {
		const moved = { ...noteAt(20), x: 2 };
		const missed = [missedAt(4, 0.6), missedAt(10, 1), missedAt(20, 1)];

		expect(missedSpots([noteAt(4), noteAt(11), moved], tempo, missed)).toEqual([
			{ beat: 4, seconds: 2, missShare: 0.6 }
		]);
	});

	it('joins notes in quick succession and leaves out what is seldom missed', () => {
		const notes = [noteAt(4), noteAt(5), noteAt(6), noteAt(30)];
		const missed = [missedAt(4, 0.4), missedAt(5, 0.8), missedAt(6, 0.5), missedAt(30, 0.2)];

		expect(missedSpots(notes, tempo, missed)).toEqual([{ beat: 4, seconds: 2, missShare: 0.8 }]);
	});

	it('keeps the ten worst places, in the order of time', () => {
		const beats = Array.from({ length: 12 }, (_, index) => index * 4);
		const missed = beats.map((beat, index) => missedAt(beat, 0.3 + index * 0.05));
		const spots = missedSpots(beats.map(noteAt), tempo, missed);

		expect(spots.map(({ beat }) => beat)).toEqual(beats.slice(2));
	});
});
