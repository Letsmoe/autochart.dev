import { describe, expect, it } from 'vitest';
import type { MotionEvent } from './motion';
import {
	EventMotions,
	steadyRate,
	type LaserMotion,
	type PendulumMotion,
	type RingSet
} from './stageMotions';

const rings: RingSet = {
	path: 'Environment.[]Rings',
	step: 2,
	start: 45,
	startStep: 5,
	turn: { event: 8, degrees: 90, twist: 0, twistKind: 1, ringsPerStep: 1, rate: 2 },
	zoom: { event: 9, near: 1, far: 3, rate: 5 }
};
const laser: LaserMotion = { event: 12, number: 0, sign: 1, start: 30 };

function motionsOf(events: Record<number, MotionEvent[]>): EventMotions {
	const none: MotionEvent[] = [];
	return new EventMotions((type) => events[type] || none);
}

describe('steadyRate', () => {
	it('covers in one step of the game what the game covers in it', () => {
		const left = Math.exp(-steadyRate(6) / 30);
		expect(left).toBeCloseTo(1 - 6 / 30, 10);
	});
});

describe('rings', () => {
	it('stand as the stage has them before the first event', () => {
		const motions = motionsOf({});
		expect(motions.ringAngle(rings, 3, 10)).toBe(60);
		expect(motions.ringStep(rings, 10)).toBe(2);
	});

	it('turn by the degrees of an event, the later the further back they are', () => {
		const motions = motionsOf({ 8: [{ seconds: 1, value: 1 }] });
		expect(Math.abs(motions.ringAngle(rings, 0, 60) - 45)).toBeCloseTo(90, 3);
		expect(motions.ringAngle(rings, 10, 1.3)).toBe(95);
		expect(motions.ringAngle(rings, 10, 1.4)).not.toBe(95);
	});

	it('move together with the first zoom and apart with the second', () => {
		const zooms = [1, 30].map((seconds) => ({ seconds, value: 1 }));
		const motions = motionsOf({ 9: zooms });
		expect(motions.ringStep(rings, 29)).toBeCloseTo(1, 3);
		expect(motions.ringStep(rings, 60)).toBeCloseTo(3, 3);
	});
});

describe('pendulums', () => {
	const first: PendulumMotion = { event: 12, sign: 1, degrees: 40, behind: 0 };
	const motions = motionsOf({ 12: [{ seconds: 1, value: 3 }] });

	it('swing within their range, once in 18 seconds for every step of speed', () => {
		const angles = Array.from({ length: 200 }, (_, step) =>
			motions.pendulumAngle(first, 2 + step * 0.05)
		);
		expect(Math.max(...angles)).toBeCloseTo(40, 1);
		expect(Math.min(...angles)).toBeCloseTo(-40, 1);
		expect(motions.pendulumAngle(first, 8)).toBeCloseTo(motions.pendulumAngle(first, 2), 6);
	});

	it('follow the one before them and mirror the other side', () => {
		const second = { ...first, behind: 15 };
		expect(motions.pendulumAngle(second, 3.25)).toBeCloseTo(motions.pendulumAngle(first, 3), 6);
		expect(motions.pendulumAngle({ ...first, sign: -1 }, 3)).toBe(-motions.pendulumAngle(first, 3));
	});

	it('rest level before the first event', () => {
		expect(motions.pendulumAngle(first, 0.5)).toBe(0);
	});
});

describe('lasers', () => {
	it('turn 20 degrees a second for every step of speed', () => {
		const motions = motionsOf({ 12: [{ seconds: 1, value: 3 }] });
		const turned = motions.laserAngle(laser, 3) - motions.laserAngle(laser, 2);
		expect(Math.abs(turned)).toBeCloseTo(60, 6);
	});

	it('return to their rest angle with a speed of 0', () => {
		const events = [
			{ seconds: 1, value: 3 },
			{ seconds: 2, value: 0 }
		];
		expect(motionsOf({ 12: events }).laserAngle(laser, 5)).toBe(30);
	});

	it('mirror each other where a stage turns them alike', () => {
		const events = [{ seconds: 1, value: 2 }];
		const motions = motionsOf({ 12: events, 13: events });
		const left = motions.laserAngle({ ...laser, start: 0, aligned: 0 }, 4);
		const right = motions.laserAngle({ event: 13, number: 5, sign: -1, start: 0, aligned: 0 }, 4);
		expect(left).toBeCloseTo(-right, 6);
	});
});
