import { describe, expect, it } from 'vitest';
import { overlaps, phaseAt, shuffled, timeLeft, winnersOf } from './challenges';

const day = (number: number) => new Date(Date.UTC(2030, 0, number));
const times = { mappingStartsAt: day(1), mappingEndsAt: day(8), votingEndsAt: day(12) };

describe('challenge rules', () => {
	it('tells the phase by the clock', () => {
		expect(phaseAt(times, new Date(day(1).getTime() - 1))).toBe('upcoming');
		expect(phaseAt(times, day(1))).toBe('mapping');
		expect(phaseAt(times, day(8))).toBe('voting');
		expect(phaseAt(times, day(12))).toBe('results');
	});

	it('lets one challenge start when another ends', () => {
		const next = { mappingStartsAt: day(12), mappingEndsAt: day(15), votingEndsAt: day(17) };
		expect(overlaps(times, next)).toBe(false);
		expect(overlaps(next, times)).toBe(false);
		expect(overlaps(times, { ...next, mappingStartsAt: day(11) })).toBe(true);
	});

	it('orders entries by the seed and not as they came', () => {
		const entries = Array.from({ length: 20 }, (_, index) => ({ id: `entry${index}` }));
		const order = shuffled(entries, 'mia').map((entry) => entry.id);
		expect(shuffled([...entries].reverse(), 'mia').map((entry) => entry.id)).toEqual(order);
		expect(shuffled(entries, 'ben').map((entry) => entry.id)).not.toEqual(order);
		expect(order).not.toEqual(entries.map((entry) => entry.id));
	});

	it('names everyone with the most votes, and nobody without votes', () => {
		const votes = new Map([
			['first', 2],
			['second', 2],
			['third', 1]
		]);
		expect(winnersOf(votes)).toEqual(['first', 'second']);
		expect(winnersOf(new Map([['first', 0]]))).toEqual([]);
		expect(winnersOf(new Map())).toEqual([]);
	});

	it('says how much time is left', () => {
		expect(timeLeft(day(4), day(1))).toBe('3 days left');
		expect(timeLeft(day(2), day(1))).toBe('1 day left');
		expect(timeLeft(new Date(day(1).getTime() + 5 * 3_600_000), day(1))).toBe('5 hours left');
		expect(timeLeft(new Date(day(1).getTime() + 30_000), day(1))).toBe('less than a minute left');
	});
});
