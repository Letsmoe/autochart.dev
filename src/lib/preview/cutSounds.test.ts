import { describe, expect, it } from 'vitest';
import { audibleCuts, loudMoment } from './cutSounds';
import type { Hand, TimedNote } from './timeline';

function note(seconds: number, hand: Hand): TimedNote {
	const plain = { beat: seconds, x: 0, y: 0, color: 0, direction: 1, angleOffset: 0 };
	return { seconds, hand, note: plain };
}

describe('cut sounds', () => {
	it('finds the cut where a sound first gets loud, and at the start of silence', () => {
		expect(loudMoment(new Float32Array([0, 0.1, -0.6, 1]), 2)).toBe(1);
		expect(loudMoment(new Float32Array(4), 2)).toBe(0);
	});

	it('counts notes a hand cuts at once as one cut', () => {
		expect(audibleCuts([note(1, 'left'), note(1, 'left')])).toEqual([
			{ seconds: 1, hand: 'left', isShort: false, volume: 1 }
		]);
	});

	it('shortens the sound of a cut that follows the same hand closely', () => {
		const cuts = audibleCuts([note(1, 'left'), note(1.1, 'left'), note(1.15, 'right')]);
		expect(cuts.map((cut) => cut.isShort)).toEqual([false, true, false]);
	});

	it('quietens both cuts when the hands cut together', () => {
		const [left, right, alone] = audibleCuts([note(1, 'left'), note(1, 'right'), note(2, 'left')]);
		expect(left.volume).toBeLessThan(1);
		expect(right.volume).toBe(left.volume);
		expect(alone.volume).toBe(1);
	});
});
