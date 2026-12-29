import { describe, expect, it } from 'vitest';
import type { PlayEvent } from '#lib/shared/rankings/recording.ts';
import { fittedSpan, suggestedSpan } from './span';

function events(from: number, until: number, every: number, kind = 'cut'): PlayEvent[] {
	const count = Math.floor((until - from) / every);
	return Array.from(
		{ length: count },
		(_, index) => ({ kind, seconds: from + index * every }) as PlayEvent
	);
}

describe('suggestedSpan', () => {
	it('takes the densest part', () => {
		const played = [...events(0, 40, 2), ...events(40, 55, 0.25), ...events(55, 100, 2)];
		const span = suggestedSpan(played, 100);
		expect(span.length).toBe(15);
		expect(span.start).toBeGreaterThanOrEqual(39);
		expect(span.start).toBeLessThanOrEqual(41);
	});

	it('prefers an unbroken combo to as many notes with misses', () => {
		const broken = [...events(10, 25, 0.5), ...events(10.1, 25, 3, 'miss')];
		const span = suggestedSpan([...broken, ...events(60, 75, 0.5)], 100);
		expect(span.start).toBeGreaterThanOrEqual(59);
	});

	it('takes the whole of a short play', () => {
		expect(suggestedSpan(events(0, 8, 1), 8)).toEqual({ start: 0, length: 8 });
	});

	it('starts at the beginning without any cuts', () => {
		expect(suggestedSpan([], 60)).toEqual({ start: 0, length: 15 });
	});
});

describe('fittedSpan', () => {
	it('keeps the length between 10 and 30 seconds and inside the play', () => {
		expect(fittedSpan({ start: 0, length: 2 }, 100)).toEqual({ start: 0, length: 10 });
		expect(fittedSpan({ start: 95, length: 60 }, 100)).toEqual({ start: 70, length: 30 });
		expect(fittedSpan({ start: -4, length: 20 }, 100)).toEqual({ start: 0, length: 20 });
	});
});
