import { describe, expect, it } from 'vitest';
import { beatOf, beatRangeOf } from './beatInput';

describe('typed beats', () => {
	it('reads a beat', () => {
		expect(beatOf(' 12.5 ')).toBe(12.5);
		expect(beatOf('12,5')).toBe(12.5);
		expect(beatOf('')).toBeUndefined();
		expect(beatOf('-3')).toBeUndefined();
		expect(beatOf('1:20')).toBeUndefined();
	});

	it.each([
		['2-4', 2, 4],
		['4 – 2.5', 2.5, 4],
		['3', 3, 4],
		['+6', 10, 16],
		['-2', 8, 10]
	])('reads the range %s', (text, firstBeat, endBeat) => {
		expect(beatRangeOf(text, 10)).toEqual({ firstBeat, endBeat });
	});

	it('knows what is no range', () => {
		expect(beatRangeOf('', 10)).toBeUndefined();
		expect(beatRangeOf('a-b', 10)).toBeUndefined();
		expect(beatRangeOf('1-2-3', 10)).toBeUndefined();
	});
});
