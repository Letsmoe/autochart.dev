import { describe, expect, it } from 'vitest';
import examples from './swingNetwork.examples.json';
import { pathAt, swingPath } from './swingNetwork';

describe('the network for the saber movement', () => {
	it('gives the same paths as the training code', () => {
		examples.swings.forEach((_, index) => {
			const path = swingPath(examples.swings, index, examples.others, false);
			examples.seconds.forEach((seconds, step) => {
				const expected = examples.paths[index][step];
				pathAt(path, seconds).forEach((value, part) => {
					// Its weights are rounded to 16 bits
					expect(Math.abs(value - expected[part])).toBeLessThan(0.002);
				});
			});
		});
	});
});
