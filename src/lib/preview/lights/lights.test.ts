import { TempoMap, type ColorBox, type EventGroup, type RotationBox } from '#lib/level/index.ts';
import { describe, expect, it } from 'vitest';
import { eased } from './easing';
import { filteredLamps } from './filter';
import { LampShow } from './lampShow';
import { LightShow } from './lightShow';
import { usualRingMotion } from './motion';

const colors = {
	environmentLeft: '#ff0000',
	environmentRight: '#0000ff',
	environmentWhite: '#ffffff',
	boostLeft: '#00ff00',
	boostRight: '#00ffff',
	boostWhite: '#ffffff'
};

const tempo = new TempoMap(60);

function event(beat: number, type: number, value: number, floatValue = 1) {
	return { beat, type, value, floatValue };
}

const filter = {
	type: 1,
	param0: 1,
	param1: 0,
	reversed: 0,
	chunks: 0,
	randomType: 0,
	seed: 0,
	limit: 0,
	limitAffects: 0
};

const distribution = {
	beatDistribution: 0,
	beatDistributionType: 1,
	valueDistribution: 0,
	valueDistributionType: 1,
	affectsFirst: 0,
	easing: 0
};

function colorStep(beat: number, color: number, brightness: number, transition = 0) {
	const strobe = { strobeFrequency: 0, strobeBrightness: 0, strobeFade: 0 };
	return { beat, color, brightness, transition, ...strobe };
}

function colorEvent(beat: number, box: Partial<ColorBox>): EventGroup<ColorBox> {
	const full = { ...distribution, filter, steps: [colorStep(0, 0, 1)], ...box };
	return { beat, group: 0, boxes: [full] };
}

describe('basic light events', () => {
	const show = new LightShow(
		[event(1, 0, 5), event(3, 0, 8, 0), event(5, 0, 0), event(1, 1, 3)],
		[{ beat: 2, on: true }],
		tempo,
		colors
	);

	it('is dark before the first event and after switching off', () => {
		expect(show.light(0, 0.5)).toEqual([0, 0, 0]);
		expect(show.light(0, 6)).toEqual([0, 0, 0]);
	});

	it('changes to the boost colours', () => {
		expect(show.light(0, 1)).toEqual([1, 0, 0]);
		expect(show.color('left', 2)).toEqual([0, 1, 0]);
	});

	it('moves towards a transition', () => {
		expect(show.light(0, 2.5)[1]).toBeCloseTo(0.25);
	});

	it('lets a fade die out', () => {
		expect(show.light(1, 6)[2]).toBeLessThan(0.01);
	});

	it('lets a flash settle and a fade end after their fixed times', () => {
		const flashes = new LightShow([event(0, 0, 2), event(0, 1, 3)], [], tempo, colors);
		expect(flashes.light(0, 0)[2]).toBeCloseTo(4 / 3);
		expect(flashes.light(0, 0.6)[2]).toBeCloseTo(1);
		expect(flashes.light(1, 1.5)[2]).toBeCloseTo(0);
	});

	it('moves towards a transition from darkness', () => {
		const rising = new LightShow([event(0, 0, 0), event(2, 0, 8)], [], tempo, colors);
		expect(rising.light(0, 1)[0]).toBeCloseTo(0.5);
	});
});

describe('moving parts', () => {
	const show = new LightShow(
		[
			event(1, 8, 1),
			event(1, 9, 1),
			event(20, 9, 1),
			event(0, 12, 2),
			event(0, 13, 2),
			event(10, 12, 0)
		],
		[],
		tempo,
		colors
	);

	it('turns lasers by 20 degrees a second per value, mirrored, until a 0 rests them', () => {
		const turned = show.laserAngle('left', 0, 5) - show.laserAngle('left', 0, 4);
		expect(Math.abs(turned)).toBeCloseTo(40);
		expect(show.laserAngle('right', 0, 5)).toBeCloseTo(-show.laserAngle('left', 0, 5));
		expect(show.laserAngle('left', 0, 11)).toBe(0);
	});

	it('turns the rings by a quarter, each a little further than the last', () => {
		const first = show.ringAngle(0, usualRingMotion, 15);
		const twist = show.ringAngle(1, usualRingMotion, 15) - first;
		expect(show.ringAngle(0, usualRingMotion, 0.5)).toBe(0);
		expect(Math.abs(first)).toBeCloseTo(90);
		expect(Math.abs(twist)).toBeLessThanOrEqual(usualRingMotion.twistDegrees);
		expect(show.ringAngle(2, usualRingMotion, 15) - first).toBeCloseTo(2 * twist);
	});

	it('switches the distance between the rings with every event', () => {
		const distances = { start: 8, near: 3, far: 10 };
		expect(show.ringDistance(distances, usualRingMotion, 0)).toBe(8);
		expect(show.ringDistance(distances, usualRingMotion, 19)).toBeCloseTo(3);
		expect(show.ringDistance(distances, usualRingMotion, 40)).toBeCloseTo(10);
	});
});

describe('lamp filters', () => {
	it('takes sections and every n-th lamp', () => {
		const chunksOf = (changes: object) => filteredLamps({ ...filter, ...changes }, 4).chunks;
		expect(chunksOf({ param0: 2, param1: 1 })).toEqual([[2], [3]]);
		expect(chunksOf({ type: 2, param0: 1, param1: 2 })).toEqual([[1], [3]]);
		expect(chunksOf({ chunks: 2, reversed: 1 })).toEqual([
			[2, 3],
			[0, 1]
		]);
	});
});

describe('limited lamp filters', () => {
	it('spreads over all lamps unless the limit says otherwise', () => {
		const half = { ...filter, limit: 0.5 };
		expect(filteredLamps(half, 4)).toEqual({ chunks: [[0], [1]], delayCount: 4, valueCount: 4 });
		expect(filteredLamps({ ...half, limitAffects: 1 }, 4)).toMatchObject({
			delayCount: 2,
			valueCount: 4
		});
		expect(filteredLamps({ ...half, limitAffects: 2 }, 4)).toMatchObject({
			delayCount: 4,
			valueCount: 2
		});
	});

	it('takes every lamp once in a random order that the seed repeats', () => {
		const random = { ...filter, randomType: 2, seed: 7 };
		const { chunks } = filteredLamps(random, 8);
		expect(chunks.flat().sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
		expect(filteredLamps(random, 8).chunks).toEqual(chunks);
	});
});

describe('group lighting', () => {
	const events = {
		colorGroups: [
			colorEvent(0, {
				beatDistribution: 1,
				beatDistributionType: 2,
				steps: [colorStep(0, 0, 1), colorStep(4, 1, 0.5, 1)]
			})
		],
		rotationGroups: [] as EventGroup<RotationBox>[],
		translationGroups: []
	};

	it('delays each lamp and fades between steps', () => {
		const lamps = new LampShow(new Map([[0, 3]]));
		lamps.update(events);
		expect(lamps.color(0, 2, 1)).toBeUndefined();
		expect(lamps.color(0, 0, 2)).toMatchObject({ share: 0.5, to: { color: 1 } });
		expect(lamps.color(0, 2, 2)).toMatchObject({ share: 0 });
	});

	it('lets a later event take over from steps still to come', () => {
		const lamps = new LampShow(new Map([[0, 3]]));
		lamps.update(events);
		const later = colorEvent(3, { steps: [colorStep(0, 2, 1)] });
		lamps.update({ ...events, colorGroups: [...events.colorGroups, later] });
		expect(lamps.color(0, 0, 10)?.from.color).toBe(2);
	});

	it('switches a strobe between its brightnesses, or glides when it fades', () => {
		const strobe = { ...colorStep(0, 0, 1), strobeFrequency: 1, strobeBrightness: 0 };
		const brightnessAt = (strobeFade: number, beat: number) => {
			const lamps = new LampShow(new Map([[0, 1]]));
			const event = colorEvent(0, { steps: [{ ...strobe, strobeFade }] });
			lamps.update({ ...events, colorGroups: [event] });
			return lamps.color(0, 0, beat)?.from.brightness;
		};
		expect(brightnessAt(0, 0.25)).toBe(1);
		expect(brightnessAt(0, 0.75)).toBe(0);
		expect(brightnessAt(1, 0.25)).toBeCloseTo(0.5);
	});

	it('turns the shortest way unless told otherwise', () => {
		const step = { usePrevious: 0, easing: 0, loops: 0, direction: 0 };
		const box = {
			...distribution,
			filter,
			axis: 0,
			flip: 0,
			steps: [
				{ ...step, beat: 0, degrees: 350 },
				{ ...step, beat: 2, degrees: 10 }
			]
		};
		const lamps = new LampShow(new Map([[0, 1]]));
		lamps.update({ ...events, rotationGroups: [{ beat: 0, group: 0, boxes: [box] }] });
		expect(lamps.rotation(0, 0, 0, 1, 0)).toBe(360);
		expect(lamps.rotation(0, 0, 0, -1, 45)).toBe(45);
	});

	it('eases by the format numbers', () => {
		expect(eased(0, 0.5)).toBe(0.5);
		expect(eased(1, 0.5)).toBe(0.25);
		expect(eased(2, 0.5)).toBe(0.75);
		expect(eased(3, 0.5)).toBe(0.5);
	});
});
