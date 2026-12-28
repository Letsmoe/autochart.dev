import { describe, expect, it } from 'vitest';
import { framesPerSecond, rowCount, rowOfHertz, spectrogramOf } from './spectrogram';

const sampleRate = 22_050;

/** Two seconds: silence, and from the first second on a tone. */
function lateTone(hertz: number): Float32Array {
	return Float32Array.from({ length: 2 * sampleRate }, (_, index) => {
		if (index < sampleRate) {
			return 0;
		}
		return 0.5 * Math.sin((2 * Math.PI * hertz * index) / sampleRate);
	});
}

function frameAt({ levels }: { levels: Uint8Array }, seconds: number): number[] {
	const frame = Math.floor(seconds * framesPerSecond);
	return [...levels.subarray(frame * rowCount, (frame + 1) * rowCount)];
}

describe('a spectrogram', () => {
	it.each([110, 440, 3000, 8000])('is brightest at the pitch of a tone of %i Hz', (hertz) => {
		const levels = frameAt(spectrogramOf(lateTone(hertz), sampleRate), 1.5);

		const brightest = levels.indexOf(Math.max(...levels));
		expect(Math.abs(brightest + 0.5 - rowOfHertz(hertz))).toBeLessThan(3);
	});

	it('shows a tone when it begins, not before', () => {
		const spectrogram = spectrogramOf(lateTone(440), sampleRate);

		expect(spectrogram.frameCount).toBe(2 * framesPerSecond);
		expect(Math.max(...frameAt(spectrogram, 0.96))).toBe(0);
		expect(Math.max(...frameAt(spectrogram, 1.03))).toBeGreaterThan(200);
	});

	it('shows silence as silent', () => {
		const { levels } = spectrogramOf(new Float32Array(sampleRate), sampleRate);

		expect(levels.every((level) => level === 0)).toBe(true);
	});
});
