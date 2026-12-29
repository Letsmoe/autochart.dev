import { describe, expect, it } from 'vitest';
import { difficultyNames } from '#lib/level/index.ts';
import {
	densityAt,
	densityLabel,
	densityOf,
	densityPosition,
	densityScale,
	difficultiesIn
} from './density';

describe('density', () => {
	it('is the usual one in the middle of the scale, and stays within what the generator knows', () => {
		for (const name of difficultyNames) {
			expect(densityAt(name, 0)).toBe(densityOf(name));
			expect(densityAt(name, -1)).toBeGreaterThanOrEqual(1);
			expect(densityAt(name, 1)).toBeLessThanOrEqual(11);
		}
	});

	it('gives every step of the scale back', () => {
		const steps = Array.from({ length: 41 }, (_, index) => (index - 20) * densityScale.step);
		for (const name of difficultyNames) {
			for (const step of steps) {
				expect(densityPosition(name, densityAt(name, step))).toBeCloseTo(step, 5);
			}
		}
	});

	it('is told in words', () => {
		expect([-1, -0.3, 0, 0.3, 1].map(densityLabel)).toEqual([
			'Far fewer notes',
			'Fewer notes',
			'What fits',
			'More notes',
			'Many more notes'
		]);
	});

	it('lists the chosen difficulties from easy to hard', () => {
		expect(difficultiesIn({ Expert: 3.5, Easy: 6 })).toEqual(['Easy', 'Expert']);
	});
});
