import { describe, expect, it } from 'vitest';
import { linePath, ticksFor } from '#lib/components/rankings/weekChartScale.ts';
import type { HandResults } from '#lib/server/rankings/handResults.ts';
import {
	improvementRules,
	improvementsOf,
	weeksOf,
	type PlaySample
} from '#lib/server/rankings/progressRules.ts';
import { progressRangeOf } from '#lib/shared/rankings/progress.ts';

const day = 86_400_000;
/** A Wednesday. */
const now = new Date('2026-12-30T12:00:00Z');

function daysAgo(days: number): Date {
	return new Date(now.getTime() - days * day);
}

function hands(leftAccuracy: number, rightAccuracy: number): HandResults {
	return { leftNotes: 100, leftAccuracy, rightNotes: 100, rightAccuracy };
}

function play(age: number, changes: Partial<PlaySample> = {}): PlaySample {
	const sample = { playedAt: daysAgo(age), accuracy: 0.9, stars: 4.5, notesPerSecond: 3 };
	return { ...sample, ...changes };
}

/** `count` plays in each half of the 3 months, a little uneven, oldest first. */
function halves(
	earlier: Partial<PlaySample>,
	later: Partial<PlaySample>,
	count: number = improvementRules.fewestPlaysPerSide
): PlaySample[] {
	const uneven = (index: number) => ((index % 3) - 1) * 0.001;
	const side = (age: number, changes: Partial<PlaySample>) =>
		Array.from({ length: count }, (_, index) =>
			play(age - index, { accuracy: 0.9 + uneven(index), ...changes })
		);
	return [...side(70, earlier), ...side(20, later)];
}

function sentences(samples: PlaySample[]): string[] {
	return improvementsOf(samples, '3months', now);
}

const moreAccurate = 'You are more accurate on levels of similar difficulty.';

describe('what improved', () => {
	it('says that accuracy rose on levels of similar stars', () => {
		expect(sentences(halves({ accuracy: 0.88 }, { accuracy: 0.92 }))).toEqual([moreAccurate]);
	});

	it('does not compare easy levels with hard ones', () => {
		const samples = halves({ accuracy: 0.8, stars: 8.5 }, { accuracy: 0.97, stars: 2.5 });
		expect(sentences(samples)).toEqual([]);
	});

	it('needs enough plays on both sides', () => {
		const few = improvementRules.fewestPlaysPerSide - 1;
		expect(sentences(halves({ accuracy: 0.8 }, { accuracy: 0.95 }, few))).toEqual([]);
	});

	it('ignores a difference that could be chance', () => {
		const samples = halves({}, {}).map((sample, index) => {
			const swing = 0.15 * (1 - 2 * (index % 2));
			const later = Number(index >= improvementRules.fewestPlaysPerSide);
			return { ...sample, accuracy: 0.8 + swing + later * 0.02 };
		});
		expect(sentences(samples)).toEqual([]);
	});

	it('never mentions what got worse', () => {
		const samples = halves(
			{ accuracy: 0.95, stars: 6.5, notesPerSecond: 5, handResults: hands(0.9, 0.9) },
			{ accuracy: 0.85, stars: 3.5, notesPerSecond: 2, handResults: hands(0.8, 0.8) }
		);
		expect(sentences(samples)).toEqual([]);
	});

	it('says that the weaker hand is catching up', () => {
		const left = halves({ handResults: hands(0.8, 0.9) }, { handResults: hands(0.89, 0.9) });
		expect(sentences(left)).toEqual(['Your left hand is catching up.']);
		const right = halves({ handResults: hands(0.9, 0.8) }, { handResults: hands(0.9, 0.89) });
		expect(sentences(right)).toEqual(['Your right hand is catching up.']);
	});

	it('does not praise a gap that closed because the stronger hand got worse', () => {
		const samples = halves({ handResults: hands(0.8, 0.92) }, { handResults: hands(0.8, 0.82) });
		expect(sentences(samples)).toEqual([]);
	});

	it('names harder and faster levels, but says at most two things', () => {
		const harder = halves({ stars: 3.5, notesPerSecond: 2 }, { stars: 5.5, notesPerSecond: 3 });
		expect(sentences(harder)).toEqual([
			'You are getting through harder levels.',
			'You are keeping up with faster levels.'
		]);
		const all = halves(
			{ handResults: hands(0.8, 0.9), accuracy: 0.85, notesPerSecond: 2 },
			{ handResults: hands(0.89, 0.9), accuracy: 0.9, notesPerSecond: 3 }
		);
		expect(sentences(all)).toEqual(['Your left hand is catching up.', moreAccurate]);
	});
});

describe('the weeks', () => {
	it('keeps a week without plays as a gap', () => {
		const weeks = weeksOf([play(15), play(1, { accuracy: 0.8 })], '4weeks', now);
		expect(weeks.map(({ weekStart }) => weekStart)).toEqual([
			'2026-12-07',
			'2026-12-14',
			'2026-12-21',
			'2026-12-28'
		]);
		expect(weeks.map(({ playCount }) => playCount)).toEqual([0, 1, 0, 1]);
		expect(weeks[2]).toEqual({ weekStart: '2026-12-21', playCount: 0 });
		expect(weeks[3].accuracy).toBe(0.8);
	});

	it('starts with the first play for everything, and leaves older plays out of a range', () => {
		const samples = [play(200), play(2)];
		expect(weeksOf(samples, 'all', now).length).toBeGreaterThan(28);
		expect(weeksOf(samples, '3months', now)).toHaveLength(13);
		expect(weeksOf([play(200)], '4weeks', now)).toEqual([]);
	});

	it('weighs the hands by their notes, and has none without them', () => {
		const few = { leftNotes: 0, leftAccuracy: 0, rightNotes: 10, rightAccuracy: 0.5 };
		const samples = [play(1, { handResults: hands(0.8, 0.9) }), play(1, { handResults: few })];
		const [week] = weeksOf(samples, '4weeks', now).slice(-1);
		expect(week.leftAccuracy).toBeCloseTo(0.8);
		expect(week.rightAccuracy).toBeCloseTo((0.9 * 100 + 0.5 * 10) / 110);
		expect(weeksOf([play(1)], '4weeks', now)[3].leftAccuracy).toBeUndefined();
	});

	it('knows its ranges', () => {
		expect(progressRangeOf('all')).toBe('all');
		expect(progressRangeOf('nonsense')).toBe('3months');
	});
});

describe('the chart', () => {
	it('puts round numbers around the values', () => {
		const shares = { leastSpan: 0.04, most: 1 };
		expect(ticksFor([0.86, 0.93], shares)).toEqual([0.85, 0.9, 0.95]);
		expect(ticksFor([0.999], shares)).toEqual([0.96, 0.98, 1]);
		expect(ticksFor([4.6, 4.8], { leastSpan: 1, most: Infinity })).toEqual([4, 4.5, 5, 5.5]);
	});

	it('breaks the line at a gap', () => {
		const point = (x: number) => ({ x, y: 1 });
		expect(linePath([point(0), point(1), undefined, point(3)])).toBe('M0.0 1.0L1.0 1.0M3.0 1.0');
	});
});
