import { describe, expect, it } from 'vitest';
import type { ElementShow, Triple } from '#lib/elements/model.ts';
import { copiesAt, showOf } from '../../../tests/support/elementMoments';
import { fittingCue, repeated, withArrival, withLightFrom } from './cueEditing';
import {
	copiedAlongLine,
	copiedAroundRing,
	dissolvesCleanly,
	grouped,
	thingWith,
	ungrouped,
	withMembers,
	withoutThings
} from './showEditing';

function counter(): () => string {
	let number = 0;
	return () => `new-${++number}`;
}

function matricesAt(show: ElementShow, beat: number): number[][] {
	return copiesAt(show, beat).map(({ matrix }) => matrix);
}

function expectClose(numbers: number[][], wanted: number[][]): void {
	expect(numbers).toHaveLength(wanted.length);
	wanted.flat().forEach((value, index) => expect(numbers.flat()[index]).toBeCloseTo(value, 2));
}

const bar = { id: 'a', kind: 'bar', position: [0, 3, -8] };
const moving = { ...bar, cues: [{ beat: 0, duration: 4, position: [2, 3, -8] }] };

describe('copies along a line', () => {
	it('stand a step apart, with everything their cues do', () => {
		const show = showOf([moving]);
		const line = { count: 3, step: [1, 0, -2] as Triple };
		const copied = copiedAlongLine(show, ['a'], line, counter());
		expect(copied.ids).toHaveLength(3);
		expect(copiesAt(copied.show, 0).map(({ place }) => place)).toEqual([
			[0, 3, -8],
			[1, 3, -10],
			[2, 3, -12]
		]);
		expect(copiesAt(copied.show, 4).map(({ place }) => place)).toEqual([
			[2, 3, -8],
			[3, 3, -10],
			[4, 3, -12]
		]);
	});

	it('take along what is in a group', () => {
		const show = showOf([bar, { ...bar, id: 'b' }], { groups: [{ id: 'g', members: ['a', 'b'] }] });
		const line = { count: 2, step: [5, 0, 0] as Triple };
		const { show: next } = copiedAlongLine(show, ['g', 'a'], line, counter());
		expect(next.elements).toHaveLength(4);
		expect(next.groups).toHaveLength(2);
		expect(new Set(next.elements.map(({ id }) => id)).size).toBe(4);
	});
});

describe('copies around a ring', () => {
	const middle: Triple = [0, 0, 0];

	it('close a whole circle without standing on the first one', () => {
		const ring = { count: 4, middle, degrees: 360, isTurned: true };
		const { show } = copiedAroundRing(showOf([bar]), ['a'], ring, counter());
		expectClose(
			copiesAt(show, 0).map(({ place }) => place),
			[
				[0, 3, -8],
				[-3, 0, -8],
				[0, -3, -8],
				[3, 0, -8]
			]
		);
		// The upper end of the second one points to the left
		expectClose([copiesAt(show, 0)[1].matrix.slice(3, 6)], [[-1, 0, 0]]);
	});

	it('reach from one end of a part of it to the other', () => {
		const ring = { count: 3, middle, degrees: 90, isTurned: false };
		const { show } = copiedAroundRing(showOf([bar]), ['a'], ring, counter());
		const [, , last] = copiesAt(show, 0);
		expectClose([last.matrix], [[1, 0, 0, 0, 1, 0, 0, 0, 1, -3, 0, -8]]);
	});

	it('lean as a whole if they turn in several directions', () => {
		const tumbling = { ...bar, rotation: [30, 40, 0], cues: [{ beat: 2, rotation: [0, 90, 10] }] };
		const ring = { count: 2, middle, degrees: 180, isTurned: true };
		const { show, ids } = copiedAroundRing(showOf([tumbling]), ['a'], ring, counter());
		expect(ids).toHaveLength(2);
		for (const beat of [0, 2]) {
			const [first, second] = matricesAt(show, beat);
			// Half a turn around z turns x and y over
			const turned = first.map((value, index) => value * [-1, -1, 1][index % 3]);
			expectClose([second], [turned]);
		}
	});
});

describe('groups', () => {
	const members = [moving, { ...bar, id: 'b', rotation: [0, 0, 20] }];

	it('go away without a trace if their members can take over what they do', () => {
		const show = showOf(members, {
			groups: [
				{
					id: 'g',
					members: ['a', 'b'],
					position: [1, 2, 3],
					rotation: [0, 0, 90],
					scale: [2, 2, 2],
					pivot: [0, 3, -8],
					brightness: 0.5
				}
			]
		});
		expect(dissolvesCleanly(show, 'g')).toBe(true);
		const next = ungrouped(show, 'g');
		expect(next.groups).toEqual([]);
		for (const beat of [0, 1, 4]) {
			expectClose(matricesAt(next, beat), matricesAt(show, beat));
			expect(copiesAt(next, beat)[0].brightness).toBe(0.5);
		}
	});

	it('are known to leave a trace if they move', () => {
		const cues = [{ beat: 2, position: [1, 0, 0] }];
		const show = showOf(members, { groups: [{ id: 'g', members: ['a', 'b'], cues }] });
		expect(dissolvesCleanly(show, 'g')).toBe(false);
		expect(thingWith(ungrouped(show, 'g'), 'a')).toEqual(thingWith(show, 'a'));
	});

	it('never hold themselves, and stand below what they hold', () => {
		let show = grouped(showOf(members), ['a'], 'inner');
		show = grouped(show, ['inner'], 'outer');
		expect(withMembers(show, 'inner', ['outer'])).toBe(show);
		show = { ...show, groups: [...show.groups, { id: 'late', members: ['b'] }] };
		const next = withMembers(show, 'inner', ['late']);
		expect(next.groups.map(({ id }) => id)).toEqual(['late', 'inner', 'outer']);
		expect(() => showOf(next.elements, { groups: next.groups })).not.toThrow();
	});

	it('go away with their last member', () => {
		const show = grouped(grouped(showOf(members), ['a'], 'inner'), ['inner'], 'outer');
		const next = withoutThings(show, ['a']);
		expect(next.groups).toEqual([]);
		expect(next.elements.map(({ id }) => id)).toEqual(['b']);
	});
});

describe('cues', () => {
	it('arrive at a beat with what was changed, but not before an earlier one is over', () => {
		const show = showOf([moving]);
		const [before] = show.elements;
		const cues = before.cues?.map((cue) => ({ ...cue, position: [5, 3, -8] as Triple }));
		const { thing, cue } = withArrival({ ...before, cues }, before, 5, show);
		expect(cue).toMatchObject({ beat: 4, duration: 1, position: [5, 3, -8] });
		expect(thing.cues).toEqual([before.cues?.[0], cue]);
	});

	it('light a thing up from the dark, and put it out', () => {
		const show = showOf([bar]);
		const lit = withLightFrom(show.elements[0], 4, true, show);
		expect(lit.thing.brightness).toBe(0);
		expect(lit.cue).toMatchObject({ beat: 4, brightness: 1 });
		const dark = withLightFrom(lit.thing, 8, false, show);
		expect(dark.thing.cues?.map(({ brightness }) => brightness)).toEqual([1, 0]);
	});

	it('are repeated and fitted to other things', () => {
		expect(repeated([{ beat: 1 }, { beat: 2 }], 4, 2).map(({ beat }) => beat)).toEqual([
			5, 6, 9, 10
		]);
		const show = showOf([bar]);
		const cue = { beat: 1, each: true, color: ['left', 'right'], brightness: 2 } as const;
		const fitted = fittingCue({ ...cue, color: [...cue.color] }, show.elements[0], show);
		expect(fitted).toEqual({ beat: 1, brightness: 2 });
	});
});
