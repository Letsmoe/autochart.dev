import { describe, expect, it } from 'vitest';
import { playScales, playVerdict } from '#lib/shared/rankings/playScales.ts';
import type { Measures } from '#lib/shared/rankings/playLimits.ts';

const usual: Measures = {
	cutCount: 375,
	oddCuts: 2,
	timingSpread: 0.019,
	meanCutDistance: 0.05,
	fullSwingShare: 0.88,
	fastestTip: 36,
	usualJerk: 7600,
	headSpread: 0.075
};

function verdictsOf(changes: Measures, accuracy = 0.9): Record<string, string> {
	const scales = playScales({ ...usual, ...changes }, accuracy, []);
	return Object.fromEntries(scales.map(({ name, verdict }) => [name, verdict]));
}

function raisedBy(changes: Measures, accuracy?: number): [string, string][] {
	const verdicts = Object.entries(verdictsOf(changes, accuracy));
	return verdicts.filter(([, verdict]) => verdict !== 'normal');
}

describe('the scales of a play', () => {
	it('find nothing in a usual play', () => {
		expect(raisedBy({})).toEqual([]);
	});

	it("never hold a beginner's numbers against them", () => {
		const beginner = {
			cutCount: 80,
			timingSpread: 0.06,
			meanCutDistance: 0.2,
			fullSwingShare: 0.05,
			fastestTip: 9,
			usualJerk: 900,
			headSpread: 0.02
		};
		expect(raisedBy(beginner, 0.4)).toEqual([]);
	});

	it('leave a very good player alone', () => {
		const expert = {
			timingSpread: 0.012,
			meanCutDistance: 0.012,
			fullSwingShare: 0.97,
			fastestTip: 55,
			usualJerk: 20_000
		};
		expect(raisedBy(expert, 0.97)).toEqual([]);
	});

	it.each([
		['timingSpread', 0.009, 0.007],
		['meanCutDistance', 0.008, 0.005],
		['fastestTip', 70, 90],
		['usualJerk', 400, 200],
		['usualJerk', 35_000, 50_000],
		['headSpread', 0.006, 0.004],
		['oddCuts', 26, 40],
		['nearestPlay', 0.05, 0.03]
	])('tell %s close to the limit from beyond it', (name, close, beyond) => {
		expect(raisedBy({ [name]: close })).toEqual([[name, 'close']]);
		expect(raisedBy({ [name]: beyond })).toEqual([[name, 'unusual']]);
	});

	it('mind full swings only in a nearly perfect play', () => {
		expect(raisedBy({ fullSwingShare: 0.999 }, 0.95)).toEqual([]);
		expect(raisedBy({ fullSwingShare: 0.999 }, 0.99)).toEqual([['fullSwingShare', 'unusual']]);
	});

	it('do not judge the timing of a few cuts', () => {
		expect(raisedBy({ cutCount: 20, oddCuts: 0, timingSpread: 0.002 })).toEqual([]);
	});

	it('cover the whole width without gaps, and hold every value', () => {
		const measures = { ...usual, fastestTip: 500, headSpread: 0 };
		for (const { zones, position } of playScales(measures, 0.9, [usual])) {
			expect(zones[0].from).toBe(0);
			expect(zones.at(-1)?.to).toBe(1);
			zones.slice(1).forEach(({ from }, index) => expect(from).toBeCloseTo(zones[index].to));
			expect(position).toBeGreaterThanOrEqual(0);
			expect(position).toBeLessThanOrEqual(1);
		}
	});
});

it('one harmless sign is worth a look, more are suspicious', () => {
	expect(playVerdict([])).toBe('normal');
	expect(playVerdict(['stillHead'])).toBe('look');
	expect(playVerdict(['stillHead', 'smoothMovement'])).toBe('suspicious');
	expect(playVerdict(['resemblesOther'])).toBe('suspicious');
});
