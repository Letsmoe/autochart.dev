import { describe, expect, it } from 'vitest';
import { emptyBeatmap, TempoMap, type Beatmap } from '#lib/level/index.ts';
import { LaneTurns } from './laneTurns';

const note = (beat: number) => ({ beat, x: 1, y: 0, color: 0, direction: 1, angleOffset: 0 });

/** One beat is one second. */
function turnsIn(beats: number[], degrees: number[]): LaneTurns {
	const beatmap: Beatmap = {
		...emptyBeatmap(),
		notes: beats.map(note),
		rotationEvents: beats.map((beat, index) => ({ beat, late: 0, degrees: degrees[index] }))
	};
	return new LaneTurns(beatmap, new TempoMap(60));
}

describe('the turning player', () => {
	it('faces every object when it arrives', () => {
		const turns = turnsIn([1, 1.25, 4], [30, -60, 45]);
		expect([1, 1.25, 3, 4, 9].map((seconds) => turns.playerAt(seconds))).toEqual([
			30, -30, -30, 15, 15
		]);
	});

	it('turns shortly before, and not before the last object is past', () => {
		const turns = turnsIn([1, 1.25, 4], [30, -60, 45]);
		expect(turns.playerAt(0.4)).toBe(0);
		expect(turns.playerAt(1.125)).toBeCloseTo(0);
		expect(turns.playerAt(3.75)).toBeCloseTo(-7.5);
	});

	it('goes the shorter way around', () => {
		const turns = turnsIn([1, 2], [170, 20]);
		expect(turns.playerAt(1.75)).toBeCloseTo(180);
		expect(turns.playerAt(2)).toBe(190);
	});

	it('stands still in other levels', () => {
		const beatmap = { ...emptyBeatmap(), notes: [note(1)] };
		expect(new LaneTurns(beatmap, new TempoMap(60)).playerAt(1)).toBe(0);
	});
});
