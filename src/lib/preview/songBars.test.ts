import { describe, expect, it } from 'vitest';
import { barCount, followed, SongBars, stepsPerSecond } from './songBars';

const sampleRate = 48_000;
const hertzPerBar = 375;

function finished(samples: Float32Array): SongBars {
	const bars = new SongBars(samples, sampleRate);
	while (!bars.isDone) {
		bars.workOn();
	}
	return bars;
}

function levelsAt(bars: SongBars, seconds: number): Float32Array {
	const levels = new Float32Array(barCount);
	bars.read(seconds, levels);
	return levels;
}

/** Silent but for a tone between two moments. */
function toneSong(hertz: number, from: number, to: number): Float32Array {
	return Float32Array.from({ length: 2 * sampleRate }, (_, index) => {
		const seconds = index / sampleRate;
		if (seconds < from || seconds >= to) {
			return 0;
		}
		return 0.5 * Math.sin(2 * Math.PI * hertz * seconds);
	});
}

describe('the bars of a song', () => {
	const bar = 10;
	const bars = finished(toneSong(bar * hertzPerBar, 0.5, 1));

	it('lie flat in silence', () => {
		expect(Math.max(...levelsAt(finished(new Float32Array(sampleRate)), 0.5))).toBe(0);
	});

	it('show a tone where its frequency is', () => {
		const levels = levelsAt(bars, 0.9);
		expect(levels[bar]).toBeGreaterThan(1);
		expect(levels[bar]).toBeGreaterThan(4 * levels[bar + 6]);
		expect(levels[bar]).toBeGreaterThan(4 * levels[bar - 6]);
	});

	it('jump up at once and sink slowly', () => {
		const loud = levelsAt(bars, 0.9)[bar];
		expect(levelsAt(bars, 0.5 + 2 / stepsPerSecond)[bar]).toBeGreaterThan(loud * 0.8);
		const sinking = levelsAt(bars, 1.1)[bar];
		expect(sinking).toBeGreaterThan(loud * 0.3);
		expect(sinking).toBeLessThan(loud * 0.8);
		expect(levelsAt(bars, 1.9)[bar]).toBeLessThan(loud * 0.05);
	});

	it('are the same for a moment, whatever was shown before', () => {
		const first = levelsAt(bars, 0.777);
		levelsAt(bars, 1.8);
		levelsAt(bars, 0.1);
		expect(levelsAt(bars, 0.777)).toEqual(first);
	});

	it('stay at the ends outside of the song', () => {
		expect(levelsAt(bars, -3)).toEqual(levelsAt(bars, 0));
		expect(levelsAt(bars, 99)).toEqual(levelsAt(bars, 2));
	});
});

it('takes small rises over gradually', () => {
	expect(followed(1, 1.05)).toBeLessThan(1.05);
	expect(followed(1, 1.05)).toBeGreaterThan(1);
	expect(followed(1, 1.5)).toBe(1.5);
});
