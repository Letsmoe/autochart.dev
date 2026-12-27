import { describe, expect, it } from 'vitest';
import { emptyBeatmap } from '#lib/level/index.ts';
import { cellHeight, cellX, hitZ } from '#lib/preview/noteMotion.ts';
import { passingSeconds, Replay, talliesOf } from '#lib/preview/replay.ts';
import { hands, tempoOf, timedNotes } from '#lib/preview/timeline.ts';
import { chartObjects, mirroredObjects } from '#lib/server/rankings/chartObjects.ts';
import { recordedPlay } from '../support/recordedPlay';

const beatsPerMinute = 120;
const beatmap = {
	...emptyBeatmap(),
	notes: Array.from({ length: 40 }, (_, index) => ({
		beat: 4 + index * 2,
		x: index % 2,
		y: 0,
		color: index % 2,
		direction: 1,
		angleOffset: 0
	}))
};
const objects = chartObjects(
	{
		characteristic: 'Standard',
		name: 'Expert',
		noteJumpSpeed: 16,
		noteJumpOffset: 0,
		environmentIndex: 0,
		colorSchemeIndex: 0,
		fileName: 'Expert.dat',
		unknown: {},
		beatmap
	},
	beatsPerMinute
);
const notes = timedNotes(beatmap.notes, tempoOf(beatsPerMinute, beatmap.bpmEvents));
const head = { ticket: 'ticket', levelHash: 'hash', difficulty: 'Expert' };

function distanceToBlade(replay: Replay, index: number): number {
	const { hand, note } = notes[index];
	const cut = replay.goneAt(notes[index]);
	const { grip, blade } = replay.movements[hand].at(cut);
	const reach = [cellX(note.x) - grip.x, cellHeight(note.y) - grip.y, hitZ - grip.z];
	const along = reach[0] * blade.x + reach[1] * blade.y + reach[2] * blade.z;
	return Math.sqrt(Math.max(0, Math.hypot(...reach) ** 2 - along ** 2));
}

describe('a replay', () => {
	it.each([
		{ name: 'right-handed', isLeftHanded: false, played: objects },
		{ name: 'left-handed', isLeftHanded: true, played: mirroredObjects(objects) }
	])(
		'leads the sabers of a $name player through the notes they cut',
		({ isLeftHanded, played }) => {
			const recording = recordedPlay(played, head, { missed: [5], head: { isLeftHanded } });
			const replay = new Replay(recording, notes);

			expect(hands.map((hand) => replay.cuts[hand].length)).toEqual([20, 19]);
			notes.forEach((_, index) => {
				if (index !== 5) expect(distanceToBlade(replay, index)).toBeLessThan(0.1);
			});
		}
	);

	it('lets a missed note fly past', () => {
		const replay = new Replay(recordedPlay(objects, head, { missed: [5] }), notes);

		expect(replay.goneAt(notes[5])).toBe(notes[5].seconds + passingSeconds);
		expect(replay.goneAt(notes[6])).toBeCloseTo(notes[6].seconds, 1);
	});

	it('looks towards the notes with the eyes of the player', () => {
		const replay = new Replay(recordedPlay(objects, head), notes);
		const { ahead, top } = replay.headAt(10);

		expect(ahead.z).toBeCloseTo(-1);
		expect(top.y).toBeCloseTo(1);
	});

	it('counts the combo and the misses', () => {
		const tallies = talliesOf(recordedPlay(objects, head, { missed: [5] }).events);

		expect(tallies[4]).toMatchObject({ combo: 5, missCount: 0 });
		expect(tallies[5]).toMatchObject({ combo: 0, missCount: 1 });
		expect(tallies.at(-1)).toMatchObject({ combo: 34, missCount: 1 });
	});
});
