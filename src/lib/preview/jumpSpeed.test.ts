import { describe, expect, it } from 'vitest';
import { TempoMap, type JumpSpeedEvent } from '#lib/level/index.ts';
import { jumpSpeedChange, withJumpSpeed } from './jumpSpeed';

const tempo = new TempoMap(60);

function event(beat: number, change: number, easing = -1, usePrevious = 0): JumpSpeedEvent {
	return { beat, change, easing, usePrevious };
}

describe('the jump speed over a level', () => {
	it('is the usual one without events', () => {
		expect(jumpSpeedChange([], tempo, 5)).toBe(0);
	});

	it('changes at once, or on the way to the event', () => {
		const events = [event(4, 2), event(8, 6, 0), event(12, -2, 1)];
		const at = (seconds: number) => jumpSpeedChange(events, tempo, seconds);
		expect([0, 3.9, 4, 6, 8, 20].map(at)).toEqual([0, 0, 2, 4, 6, -2]);
		// Slowly at first
		expect(at(10)).toBeCloseTo(4);
	});

	it('keeps the speed before for events that say so', () => {
		const events = [event(4, 2), event(8, 9, 0, 1), event(12, 0, 0)];
		expect(jumpSpeedChange(events, tempo, 7)).toBe(2);
		expect(jumpSpeedChange(events, tempo, 8)).toBe(2);
		expect(jumpSpeedChange(events, tempo, 10)).toBe(1);
	});

	it('leaves the time of the jump and never stands still', () => {
		const jump = { speed: 10, halfSeconds: 0.5 };
		expect(withJumpSpeed(jump, 3)).toEqual({ speed: 13, halfSeconds: 0.5 });
		expect(withJumpSpeed(jump, -20).speed).toBe(1);
	});
});
