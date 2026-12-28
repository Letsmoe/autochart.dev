import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { drawOwnCutSound, swishSeconds } from './ownCutSound';

const sampleRate = 44_100;
const shape = { seconds: 1.1, fading: 1, pitch: 1, answer: 0 };

function level(samples: Float32Array, fromSeconds: number, toSeconds: number): number {
	const part = samples.slice(fromSeconds * sampleRate, toSeconds * sampleRate);
	return Math.sqrt(part.reduce((sum, sample) => sum + sample ** 2, 0) / part.length);
}

/** The same noise in every run. */
function steadyRandom(): () => number {
	let state = 1;
	return () => {
		state = (state * 48_271) % 2_147_483_647;
		return state / 2_147_483_647;
	};
}

describe('the own cut sound', () => {
	let samples = new Float32Array();

	beforeAll(() => {
		vi.spyOn(Math, 'random').mockImplementation(steadyRandom());
		samples = drawOwnCutSound(sampleRate, shape);
	});

	afterAll(() => vi.restoreAllMocks());

	it('gets loud at the cut and not before', () => {
		expect(level(samples, 0, swishSeconds)).toBeLessThan(
			level(samples, swishSeconds, swishSeconds + 0.05) / 2
		);
	});

	it('leads into the cut with a soft swish', () => {
		expect(level(samples, swishSeconds - 0.05, swishSeconds)).toBeGreaterThan(0.01);
	});

	it('drops quickly behind the hit, then goes on quietly in the room', () => {
		const first = level(samples, swishSeconds, swishSeconds + 0.03);
		expect(level(samples, swishSeconds + 0.1, swishSeconds + 0.15)).toBeLessThan(first / 2);
		const room = level(samples, swishSeconds + 0.35, swishSeconds + 0.45);
		expect(room).toBeGreaterThan(first / 40);
		expect(room).toBeLessThan(first / 5);
	});

	it('fades steadily to its end instead of being cut off', () => {
		const parts = [0.2, 0.4, 0.6, 0.8, 1].map((seconds) =>
			level(samples, swishSeconds + seconds, swishSeconds + seconds + 0.1)
		);
		parts.slice(1).forEach((part, index) => expect(part).toBeLessThan(parts[index]));
		expect(parts[4]).toBeLessThan(level(samples, swishSeconds, swishSeconds + 0.03) / 100);
	});

	it('is bright rather than deep', () => {
		const smoothing = 1 - Math.exp((-2 * Math.PI * 800) / sampleRate);
		let deep = 0;
		const deepPart = samples.map((sample) => (deep += (sample - deep) * smoothing));
		const brightPart = samples.map((sample, index) => sample - deepPart[index]);
		const cut = [swishSeconds, swishSeconds + 0.05] as const;
		expect(level(brightPart, ...cut)).toBeGreaterThan(level(deepPart, ...cut));
	});

	it('neither clips nor ends with a click', () => {
		expect(samples.every((sample) => Math.abs(sample) < 0.95)).toBe(true);
		expect(samples[samples.length - 1]).toBeCloseTo(0);
	});
});
