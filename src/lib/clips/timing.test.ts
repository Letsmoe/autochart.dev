import { describe, expect, it } from 'vitest';
import { PlayTally } from './tally';
import { eased, fadeAt, frameCountOf, sampleCountOf } from './timing';

describe('timing', () => {
	it('makes sound and picture equally long', () => {
		for (const length of [10, 15.5, 29.983]) {
			for (const rate of [30, 60]) {
				const pictureSeconds = frameCountOf(length, rate) / rate;
				expect(sampleCountOf(length, rate)).toBe(Math.round(pictureSeconds * 48_000));
			}
		}
	});

	it('fades in from nothing and out to nothing', () => {
		expect(fadeAt(0, 15)).toBe(0);
		expect(fadeAt(7, 15)).toBe(1);
		expect(fadeAt(15, 15)).toBe(0);
		expect(eased(5, 1, 3)).toBe(1);
		expect(eased(2, 1, 3)).toBe(0.5);
	});
});

describe('PlayTally', () => {
	const cut = (seconds: number, kind = 'cut') => ({
		kind: kind as 'cut' | 'miss',
		isLink: false,
		color: 0,
		x: 0,
		y: 0,
		noteSeconds: seconds,
		seconds,
		saberSpeed: 1,
		cutPoint: [0, 0, 0] as [number, number, number],
		cutDistance: 0,
		beforeRating: 1,
		afterRating: 1
	});

	it('ends at the numbers of the leaderboard and drops the combo on a miss', () => {
		const events = [cut(1), cut(2), cut(3, 'miss'), cut(4)];
		const tally = new PlayTally(events, { score: 5000, accuracy: 0.8 });
		expect(tally.at(0)).toMatchObject({ combo: 0, score: 0 });
		expect(tally.at(2)).toMatchObject({ combo: 2 });
		expect(tally.at(3).combo).toBe(0);
		expect(tally.at(10).score).toBe(5000);
		expect(tally.at(10).accuracy).toBeCloseTo(0.8);
	});
});
