import { expect, it } from 'vitest';
import { FourierTransform } from './fourierTransform';

const size = 64;

/** The sums as they are defined, one frequency at a time. */
function powerByDefinition(samples: number[], frequency: number): number {
	let [real, imaginary] = [0, 0];
	samples.forEach((sample, index) => {
		const share = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / size);
		const angle = (2 * Math.PI * frequency * index) / size;
		real += sample * share * Math.cos(angle);
		imaginary += sample * share * Math.sin(angle);
	});
	return (4 * (real ** 2 + imaginary ** 2)) / size ** 2;
}

it('finds the same strengths as the definition', () => {
	const samples = Array.from({ length: size }, (_, index) => Math.sin(index ** 1.5) / 2);
	const powers = new Float32Array(size / 2);

	new FourierTransform(size).powers(Float32Array.from(samples), 0, powers);

	powers.forEach((power, frequency) => {
		expect(power).toBeCloseTo(powerByDefinition(samples, frequency), 6);
	});
});

it('takes what lies outside of the samples as silence', () => {
	const powers = new Float32Array(size / 2).fill(1);

	new FourierTransform(size).powers(new Float32Array(size).fill(1), 2 * size, powers);

	expect(Math.max(...powers)).toBe(0);
});
