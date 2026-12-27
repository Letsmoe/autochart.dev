import { describe, expect, it } from 'vitest';
import {
	copiesAt,
	copiesOf,
	plainMoment,
	showOf,
	type CopyMoment
} from '../../../tests/support/elementMoments';
import { curveOf, easingNames } from './easings';
import type { ElementShow } from './model';
import { ShowPlayer } from './showPlayer';

const dot = { id: 'a', kind: 'dot' };

function placesAt(show: ElementShow, beat: number): number[][] {
	return copiesAt(show, beat).map(({ place }) => place);
}

function xAt(show: ElementShow, beats: number[]): number[] {
	return beats.map((beat) => placesAt(show, beat)[0][0]);
}

function byId(copies: CopyMoment[], id: string): CopyMoment {
	return copies.find((copy) => copy.id === id) as CopyMoment;
}

describe('easings', () => {
	it.each(easingNames)('%s goes from 0 to 1', (name) => {
		expect(curveOf(name)(0)).toBeCloseTo(0, 9);
		expect(curveOf(name)(1)).toBeCloseTo(1, 9);
	});

	it('are the curves mappers know', () => {
		// Worked out by hand from the formulas of Heck
		expect(curveOf('inBack')(0.5)).toBeCloseTo(0.125 - 0.5);
		expect(curveOf('outQuad')(0.25)).toBeCloseTo(0.4375);
		expect(curveOf('inOutCubic')(0.75)).toBeCloseTo(0.9375);
		expect(curveOf('inExpo')(0.5)).toBeCloseTo(31 / 1023);
		expect(curveOf('outBounce')(0.5)).toBeCloseTo(0.7, 1);
		expect(curveOf('step')(0.99)).toBe(0);
	});
});

describe('the cues of an element', () => {
	it('take it from place to place and leave the rest alone', () => {
		const show = showOf([
			{
				...dot,
				cues: [
					{ beat: 4, duration: 4, position: [8, 0, 0] },
					{ beat: 10, duration: 2, scale: [3, 3, 3] }
				]
			}
		]);
		expect(xAt(show, [0, 4, 6, 8, 20])).toEqual([0, 0, 4, 8, 8]);
		expect(copiesAt(show, 11)[0].matrix[0]).toBe(2);
	});

	it('start from wherever the one before is', () => {
		const show = showOf([
			{
				...dot,
				cues: [
					{ beat: 0, duration: 8, position: [8, 0, 0] },
					{ beat: 4, duration: 4, position: [0, 0, 0] },
					{ beat: 6, duration: 2, position: [6, 0, 0] }
				]
			}
		]);
		expect(xAt(show, [2, 4, 5, 6, 7, 8])).toEqual([2, 4, 3, 2, 4, 6]);
	});

	it('give the same whether asked for in order or not', () => {
		const cues = Array.from({ length: 40 }, (_, index) => ({
			beat: index * 0.7,
			duration: 2.3,
			delay: [0, 0.4, -0.3][index % 3],
			easing: 'inOutSine',
			position: [index % 7, 0, 0]
		}));
		const show = showOf([{ ...dot, arrangement: { type: 'row', count: 4 }, cues }]);
		const player = new ShowPlayer(show);
		for (let beat = 0; beat < 32; beat += 0.13) {
			player.at(plainMoment(beat));
			expect(copiesOf(player)).toEqual(copiesAt(show, beat));
		}
	});

	it('reach every copy a little later, or the last one first', () => {
		const withDelay = (delay: number) =>
			showOf([
				{
					...dot,
					arrangement: { type: 'row', count: 3, spacing: [0, 0, 0] },
					cues: [{ beat: 4, duration: 1, delay, position: [8, 0, 0] }]
				}
			]);
		expect(placesAt(withDelay(0.5), 5).map(([x]) => x)).toEqual([8, 4, 0]);
		expect(placesAt(withDelay(-0.5), 5).map(([x]) => x)).toEqual([0, 4, 8]);
	});

	it('are at once where they go in a calm view, but light fades', () => {
		const cue = { beat: 4, duration: 4, position: [8, 0, 0], brightness: 0 };
		const [copy] = copiesAt(showOf([{ ...dot, cues: [cue] }]), 5, true);
		expect(copy).toMatchObject({ place: [8, 0, 0], brightness: 0.75 });
	});

	it('go along a path again and again, and share named ones', () => {
		const show = showOf([{ ...dot, cues: [{ beat: 1, repeat: 1, position: { path: 'way' } }] }], {
			paths: {
				way: [
					[0, 0, 0, 0],
					[2, 4, 0, 0],
					[2, 9, 0, 0]
				]
			}
		});
		expect(xAt(show, [0, 2, 4, 4.99, 5, 50])).toEqual([0, 2, 2, 3.98, 9, 9]);
	});

	it('turn the shortest way if wanted', () => {
		const turned = (turn: object) => {
			const cue = { beat: 0, duration: 1, rotation: [0, 270, 0], ...turn };
			return copiesAt(showOf([{ ...dot, cues: [cue] }]), 1 / 3)[0].matrix;
		};
		expect(turned({})[0]).toBeCloseTo(0);
		expect(turned({})[2]).toBeCloseTo(-1);
		expect(turned({ turn: 'short' })[0]).toBeCloseTo(Math.cos(Math.PI / 6));
		expect(turned({ turn: 'short' })[2]).toBeCloseTo(0.5);
	});

	it('blend colours', () => {
		const cue = { beat: 2, duration: 2, color: 'right' };
		const [copy] = copiesAt(showOf([{ ...dot, color: 'left', cues: [cue] }]), 2.5);
		expect(copy.color).toEqual([0.75, 0, 0.25]);
	});
});

describe('the copies of an element', () => {
	it('stand as far apart as said, however large they are', () => {
		const show = showOf([
			{
				...dot,
				scale: [9, 9, 9],
				position: [0, 1, 0],
				arrangement: { type: 'row', count: 3, spacing: [2, 1, -3] }
			}
		]);
		expect(placesAt(show, 0)).toEqual([
			[-2, 1, 0],
			[0, 2, -3],
			[2, 3, -6]
		]);
	});

	it('close a full ring and end a part of one', () => {
		const lastOf = (degrees: number) => {
			const arrangement = { type: 'ring', count: 4, radius: 2, degrees };
			return placesAt(showOf([{ ...dot, arrangement }]), 0)[3].map((part) => Math.round(part) + 0);
		};
		expect(lastOf(360)).toEqual([2, 0, 0]);
		expect(lastOf(180)).toEqual([0, -2, 0]);
	});

	it('come again on the other side of the lane, with left and right swapped if wanted', () => {
		const element = { ...dot, position: [3, 1, -9], color: 'left' };
		const [here, there] = copiesAt(showOf([{ ...element, mirror: 'swapped' }]), 0);
		expect([here.place, there.place]).toEqual([
			[3, 1, -9],
			[-3, 1, -9]
		]);
		expect([here.color, there.color]).toEqual([
			[1, 0, 0],
			[0, 0, 1]
		]);
		expect(copiesAt(showOf([{ ...element, mirror: 'same' }]), 0)[1].color).toEqual([1, 0, 0]);
	});
});

describe('groups', () => {
	const boxes = [
		{ id: 'a', kind: 'box', position: [1, 0, 0], color: 'left' },
		{ id: 'b', kind: 'box', position: [2, 0, 0] }
	];

	it('turn and grow around their pivot and are moved after that', () => {
		const groups = [
			{
				id: 'g',
				members: ['a', 'b'],
				position: [0, 5, 0],
				rotation: [0, 0, 90],
				scale: [2, 2, 2],
				pivot: [1, 0, 0]
			}
		];
		expect(placesAt(showOf(boxes, { groups }), 0)).toEqual([
			[1, 5, 0],
			[1, 7, 0]
		]);
	});

	it('act once each and in the order of the file', () => {
		const groups = [
			{ id: 'turned', members: ['a'], rotation: [0, 0, 90], brightness: 0.5 },
			{ id: 'moved', members: ['turned', 'a'], position: [1, 0, 0], color: 'right' },
			{ id: 'wide', members: ['turned', 'moved'], scale: [3, 1, 1], brightness: 0.5 }
		];
		const [copy] = copiesAt(showOf(boxes, { groups }), 0);
		expect(copy).toMatchObject({ place: [3, 1, 0], brightness: 0.25, color: [0, 0, 0.25] });
	});

	it('change nothing as long as nothing changes them', () => {
		const groups = [{ id: 'g', members: ['a', 'b'], pivot: [9, 9, 9], order: 'random' }];
		expect(copiesAt(showOf(boxes, { groups }), 3)).toEqual(copiesAt(showOf(boxes), 3));
	});

	it('have members for some time, in groups that have them for some time', () => {
		const groups = [
			{ id: 'g', members: ['a', { id: 'b', from: 1, to: 3 }], position: [0, 1, 0] },
			{ id: 'h', members: [{ id: 'g', from: 2 }], position: [0, 10, 0] }
		];
		const show = showOf(boxes, { groups });
		const heights = (beat: number) => placesAt(show, beat).map(([, y]) => y);
		expect([0, 1, 2, 3].map(heights)).toEqual([
			[1, 0],
			[1, 1],
			[11, 11],
			[11, 0]
		]);
	});

	it('move their members one after another', () => {
		const groups = [
			{
				id: 'g',
				members: ['b', 'a'],
				cues: [
					{ beat: 0, duration: 1, delay: 1, each: true, position: [0, 8, 0] },
					{ beat: 0, position: [0, 0, -5] }
				]
			}
		];
		const copies = copiesAt(showOf(boxes, { groups }), 1.5);
		expect(byId(copies, 'a').place).toEqual([0.5, 4, -5]);
		expect(byId(copies, 'b').place).toEqual([0, 8, -5]);
	});
});

describe('the stage in a show', () => {
	it('dims within its bounds and is left alone without cues', () => {
		const cues = [{ beat: 1, duration: 1, easing: 'outBack', brightness: 5, fogDensity: 3 }];
		const { stage } = new ShowPlayer(showOf([], { stage: { cues } }));
		expect([0, 1, 2].map((beat) => stage.brightness(beat))).toEqual([1, 1, 1]);
		expect(stage.value('fogDensity', 0)).toBeUndefined();
		expect(stage.value('fogDensity', 2)).toBe(3);
		expect(new ShowPlayer(showOf([])).stage.brightness(9)).toBe(1);
	});

	it('has parts of which only what is said is changed', () => {
		const show = showOf(
			[
				{ id: 'a', kind: 'stageObject', find: 'Ring', scale: [1, 1, 1] },
				{ id: 'b', kind: 'stageObject', find: 'Logo', brightness: 1 },
				{ id: 'c', kind: 'stageObject', find: 'Laser', duplicates: 2 }
			],
			{ groups: [{ id: 'g', members: ['b', 'c'], position: [1, 0, 0], brightness: 0.5 }] }
		);
		const player = new ShowPlayer(show);
		player.at(plainMoment(0));
		const [ring, logo, laser, duplicate] = player.stage.copies;
		expect(ring.scale).toEqual(new Float64Array([1, 1, 1]));
		expect([ring.position, ring.brightness, ring.color]).toEqual([undefined, undefined, undefined]);
		expect(logo.brightness).toBe(0.5);
		expect([laser.brightness, laser.around[9], duplicate.index]).toEqual([0.5, 1, 1]);
	});
});
