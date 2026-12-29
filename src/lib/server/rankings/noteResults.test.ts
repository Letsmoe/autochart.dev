import { describe, expect, it } from 'vitest';
import { noteShares } from './noteResults';

function play(userId: string, ...results: number[]) {
	return { userId, noteResults: Uint8Array.from(results) };
}

describe('how often notes are missed', () => {
	it('counts each player once, by the share of their plays', () => {
		const plays = [play('first', 2, 1), play('first', 1, 1), play('second', 2, 1)];

		expect(noteShares(plays, 2)).toEqual([
			{ playerCount: 2, missShare: 0.75 },
			{ playerCount: 2, missShare: 0 }
		]);
	});

	it('leaves out who did not play a note', () => {
		expect(noteShares([play('first', 0), play('second', 2)], 1)).toEqual([
			{ playerCount: 1, missShare: 1 }
		]);
		expect(noteShares([], 1)).toEqual([{ playerCount: 0, missShare: 0 }]);
	});
});
