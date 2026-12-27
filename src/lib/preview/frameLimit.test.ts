import { describe, expect, it } from 'vitest';
import { FrameLimit } from './frameLimit';

/** How many frames of ten seconds are drawn on a monitor of the given rate. */
function drawnPerSecond(monitorRate: number): number {
	const limit = new FrameLimit(90);
	const frames = Array.from(
		{ length: monitorRate * 10 },
		(_, index) => 500 + (index * 1000) / monitorRate
	);
	return frames.filter((now) => limit.allows(now)).length / 10;
}

describe('the frame limit', () => {
	it('draws every frame of monitors up to the limit', () => {
		expect(drawnPerSecond(60)).toBe(60);
		expect(drawnPerSecond(75)).toBe(75);
		expect(drawnPerSecond(90)).toBe(90);
	});

	it('meets the limit on faster ones', () => {
		for (const rate of [120, 144, 165, 240]) {
			expect(Math.abs(drawnPerSecond(rate) - 90)).toBeLessThan(2);
		}
	});
});
