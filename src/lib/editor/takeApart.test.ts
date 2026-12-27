import { describe, expect, it } from 'vitest';
import { applied } from '#lib/elements/affine.ts';
import { newElement } from '#lib/elements/kinds.ts';
import { rowsOf } from '#lib/elements/matrices.ts';
import { shapeKinds, type ElementShow, type ShapeKind, type Triple } from '#lib/elements/model.ts';
import { shapeOf } from '#lib/elements/shapes.ts';
import { piecesOf } from '#lib/elements/shapePieces.ts';
import { copiesAt, showOf, type CopyMoment } from '../../../tests/support/elementMoments';
import { canBeTakenApart, takenApart, type TakenApart } from './takeApart';

function counter(): () => string {
	let number = 0;
	return () => `new-${++number}`;
}

function apart(show: ElementShow, id = 'a'): TakenApart {
	const taken = takenApart(show, id, counter()) as TakenApart;
	// What comes out has to be fit for a file
	showOf(taken.show.elements, { groups: taken.show.groups, paths: taken.show.paths });
	return taken;
}

function withoutIds(copies: CopyMoment[]) {
	return copies.map(({ matrix, brightness, color }) => [...matrix, brightness, ...color]);
}

function expectSame(before: ElementShow, after: ElementShow, beats: number[]): void {
	for (const beat of beats) {
		const [old, next] = [withoutIds(copiesAt(before, beat)), withoutIds(copiesAt(after, beat))];
		expect(next).toHaveLength(old.length);
		old.forEach((numbers, copy) =>
			numbers.forEach((value, index) => expect(next[copy][index]).toBeCloseTo(value, 2))
		);
	}
}

/** The lowest and highest x, y and z. */
function boundsOf(places: Triple[]): number[] {
	return [Math.min, Math.max].flatMap((most) =>
		[0, 1, 2].map((axis) => most(...places.map((place) => place[axis])))
	);
}

function cornersOfCopy({ matrix }: CopyMoment): Triple[] {
	return [-0.5, 0.5].flatMap((x) =>
		[-0.5, 0.5].flatMap((y) =>
			[-0.5, 0.5].map((z) => applied(rowsOf(new Float64Array(matrix), 0), [x, y, z]))
		)
	);
}

function cornersOfShape(kind: ShapeKind): Triple[] {
	const { glow, body } = shapeOf(kind);
	const numbers = [...glow.positions, ...body.positions];
	return Array.from(
		{ length: numbers.length / 3 },
		(_, corner) => numbers.slice(corner * 3, corner * 3 + 3) as Triple
	);
}

describe('ready-made shapes taken apart', () => {
	it.each(shapeKinds)('leave pieces that reach as far as the %s did', (kind) => {
		const { show, losses } = apart(showOf([{ id: 'a', kind }]));
		expect(losses).toEqual([]);
		const pieces = copiesAt(show, 0);
		expect(pieces.length).toBeLessThan(650);
		const [reached, wanted] = [
			boundsOf(pieces.flatMap(cornersOfCopy)),
			boundsOf(cornersOfShape(kind))
		];
		wanted.forEach((value, index) => expect(Math.abs(reached[index] - value)).toBeLessThan(0.6));
		pieces.forEach(({ matrix }) => expect(matrix.every(Number.isFinite)).toBe(true));
	});

	it('are as few pieces as their light allows', () => {
		const glowing = (keepsSteps: boolean) =>
			piecesOf('neonBar', keepsSteps).filter(({ part }) => part === 'glow');
		expect(glowing(false)).toEqual([
			expect.objectContaining({
				kind: 'cylinder',
				scale: [0.1, expect.closeTo(2.9), 0.1],
				ends: [
					expect.objectContaining({ paint: [1, 0, 0] }),
					expect.objectContaining({ paint: [0, 1, 0] })
				]
			})
		]);
		expect(glowing(true)).toHaveLength(8);
	});

	it('keep their colours, also those of their cues', () => {
		const element = {
			id: 'a',
			kind: 'neonBar',
			color: ['left', '#00ff00'],
			cues: [{ beat: 4, color: ['white', 'right'] }]
		};
		const lit = apart(showOf([element])).show.elements.find(({ cues }) => cues !== undefined);
		expect(lit?.channels?.map(({ color }) => color)).toEqual(['left', '#00ff00']);
		expect(lit?.cues).toEqual([{ beat: 4, color: ['white', 'right'] }]);
	});

	it('let an effect along the shape run through the pieces', () => {
		const channel = { effect: 'sweep', color: 'left', speed: 1 };
		const { show } = apart(showOf([{ id: 'a', kind: 'neonBar', channels: [channel, channel] }]));
		const brightest = (beat: number) => {
			const lit = copiesAt(show, beat).filter(({ color }) => color[0] > 0 && color[1] === 0);
			return lit.toSorted((one, other) => other.color[0] - one.color[0])[0].place[1];
		};
		expect(brightest(0.3)).toBeLessThan(brightest(0.6));
		expect(brightest(0.6)).toBeLessThan(brightest(0.9));
	});

	it('move and fade as a group that stands for them everywhere', () => {
		const cues = [{ beat: 2, duration: 4, position: [4, 0, 0], brightness: 0 }];
		const before = showOf([{ id: 'a', kind: 'cube', position: [0, 2, 0], cues }], {
			groups: [{ id: 'g', members: [{ id: 'a', from: 1 }], position: [0, 0, -5] }]
		});
		const { show, id } = apart(before);
		const group = show.groups.find((one) => one.id === id);
		expect(group).toMatchObject({ position: [0, 2, 0], cues });
		expect(show.groups.at(-1)?.members).toEqual([{ id, from: 1 }]);
	});
});

describe('copies of a piece taken apart', () => {
	const cues = [
		{ beat: 1, duration: 2, position: [3, 1, 0], delay: 1 },
		{ beat: 2, duration: 1, scale: [2, 1, 1], brightness: 0.5, delay: -0.5 },
		{ beat: 3, duration: 2, color: 'right' }
	];
	const bar = { id: 'a', kind: 'bar', position: [2, 1, -8], rotation: [10, 20, 30], color: 'left' };
	const beats = [0, 1.5, 2.6, 3.3, 5, 9];

	it.each([
		{ type: 'row', count: 4, spacing: [1, 0.5, -2], twist: 15 },
		{ type: 'ring', count: 5, radius: 3, degrees: 72 },
		{ type: 'fan', count: 3, degrees: 20 }
	])('stand and move as in a $type', (arrangement) => {
		const before = showOf([{ ...bar, arrangement, cues }]);
		expectSame(before, apart(before).show, beats);
	});

	it('spin together or each by itself', () => {
		const arrangement = { type: 'ring', count: 4, radius: 2, degrees: 90 };
		for (const each of [true, false]) {
			const motion = { type: 'spin', axis: 'x', speed: 0.1, each };
			const before = showOf([{ ...bar, arrangement, motion }]);
			const { show, losses } = apart(before);
			expect(losses).toEqual([]);
			expectSame(before, show, beats);
		}
	});

	it.each(['same', 'swapped'])('are mirrored across the lane, %s', (mirror) => {
		const motion = { type: 'sway', axis: 'z', speed: 0.2, amount: 30 };
		const before = showOf([{ ...bar, kind: 'arc', mirror, motion, cues }]);
		const { show, id } = apart(before);
		expectSame(before, show, beats);
		expect(show.groups.find((group) => group.id === id)?.members).toHaveLength(2);
	});

	it('light up one after the other', () => {
		const channels = [{ effect: 'chase', color: 'left', speed: 0.5, offset: 0.2 }];
		const arrangement = { type: 'row', count: 4 };
		const before = showOf([{ id: 'a', kind: 'box', arrangement, channels }]);
		expectSame(before, apart(before).show, beats);
	});

	it('tell what could not be kept', () => {
		const arrangement = { type: 'ring', count: 4 };
		const motion = { type: 'float', axis: 'y', speed: 0.2, amount: 1, each: true };
		const spreading = [{ beat: 1, radius: 5 }];
		const show = showOf([{ ...bar, arrangement, motion, cues: spreading }]);
		expect(apart(show).losses).toHaveLength(2);
	});
});

it('leaves alone what is a single piece or not made by the site', () => {
	expect(canBeTakenApart(newElement('box', 'a'))).toBe(false);
	expect(canBeTakenApart(newElement('stageObject', 'a'))).toBe(false);
	expect(canBeTakenApart(newElement('ring', 'a'))).toBe(true);
	expect(canBeTakenApart({ id: 'a', kind: 'uploaded', shape: 'abc' })).toBe(false);
	expect(takenApart(showOf([{ id: 'a', kind: 'box' }]), 'a', counter())).toBeUndefined();
});
