import { describe, expect, it } from 'vitest';
import { densityPath, noteDensity } from './density';

describe('note density', () => {
	it('compares every part of the song with the busiest one', () => {
		expect(noteDensity([0, 1, 2, 9], 10, 2)).toEqual([1, 1 / 3]);
	});

	it('counts notes outside of the song to its ends', () => {
		expect(noteDensity([-1, 10, 12], 10, 2)).toEqual([0.5, 1]);
	});

	it('is flat without notes or without a song', () => {
		expect(noteDensity([], 10, 3)).toEqual([0, 0, 0]);
		expect(noteDensity([1], 0, 2)).toEqual([0, 0]);
	});

	it('draws a bar for every part', () => {
		expect(densityPath([1, 0]).match(/M/g)).toHaveLength(2);
	});
});
