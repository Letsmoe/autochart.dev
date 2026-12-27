import { describe, expect, it } from 'vitest';
import { drawOwnCutSound, swishSeconds } from './ownCutSound';

const sampleRate = 44_100;
const shape = { seconds: 0.5, fading: 7, pitch: 1 };

function level(samples: Float32Array, fromSeconds: number, toSeconds: number): number {
	const part = samples.slice(fromSeconds * sampleRate, toSeconds * sampleRate);
	return Math.sqrt(part.reduce((sum, sample) => sum + sample ** 2, 0) / part.length);
}

describe('the own cut sound', () => {
	const samples = drawOwnCutSound(sampleRate, shape);

	it('gets loud at the cut and not before', () => {
		expect(level(samples, 0, swishSeconds)).toBeLessThan(
			level(samples, swishSeconds, swishSeconds + 0.05) / 4
		);
	});

	it('rings on instead of ending with the first crack', () => {
		const first = level(samples, swishSeconds, swishSeconds + 0.03);
		expect(level(samples, swishSeconds + 0.08, swishSeconds + 0.12)).toBeGreaterThan(first / 4);
	});

	it('neither clips nor ends with a click', () => {
		expect(samples.every((sample) => Math.abs(sample) < 0.95)).toBe(true);
		expect(samples[samples.length - 1]).toBeCloseTo(0);
	});
});
