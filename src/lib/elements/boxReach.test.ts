import { describe, expect, it } from 'vitest';
import { BoxReach } from './boxReach';
import { unmovedMatrix } from './matrices';
import type { Triple } from './model';
import type { ShapePart } from './shapeBuilder';

const reach = new BoxReach({ low: [-1, -1, -1], high: [1, 1, 1] });

function triangle(...corners: [Triple, Triple, Triple]): ShapePart {
	return { positions: corners.flat(), normals: [], paints: [], phases: [], indices: [0, 1, 2] };
}

function movedBy(x: number, y: number, z: number): Float64Array {
	const matrix = unmovedMatrix();
	matrix.set([x, y, z], 9);
	return matrix;
}

const small = triangle([0, 0, 0], [0.1, 0, 0], [0, 0.1, 0]);
/** Goes right through the box, with all corners outside. */
const large = triangle([-9, -9, 0], [9, -9, 0], [0, 9, 0]);
/** Around a corner of the box: the bounds of both overlap, but they do not touch. */
const besideCorner = triangle([2.5, 0.5, 0], [0.5, 2.5, 0], [2.5, 2.5, 0]);

describe('what reaches into a box', () => {
	it('is told from the place of every triangle', () => {
		expect(reach.isReachedBy(small, unmovedMatrix(), 0)).toBe(true);
		expect(reach.isReachedBy(small, movedBy(3, 0, 0), 0)).toBe(false);
		expect(reach.isReachedBy(large, unmovedMatrix(), 0)).toBe(true);
		expect(reach.isReachedBy(large, movedBy(0, 0, 2), 0)).toBe(false);
		expect(reach.isReachedBy(besideCorner, unmovedMatrix(), 0)).toBe(false);
		expect(reach.isReachedBy(besideCorner, movedBy(-1.2, -1.2, 0), 0)).toBe(true);
	});

	it('does not depend on what was looked at before', () => {
		expect(reach.isReachedBy(large, unmovedMatrix(), 0)).toBe(true);
		expect(reach.isReachedBy(small, movedBy(3, 0, 0), 0)).toBe(false);
	});

	it('reads the matrix at the given place of a list', () => {
		const matrices = Float64Array.from([...movedBy(5, 0, 0), ...unmovedMatrix()]);

		expect(reach.isReachedBy(small, matrices, 0)).toBe(false);
		expect(reach.isReachedBy(small, matrices, 12)).toBe(true);
	});

	it('is far away when even its bounds are', () => {
		const lopsided = { low: [0, 0, 0] as Triple, high: [4, 1, 1] as Triple };

		expect(reach.isBeyond(lopsided, movedBy(1.5, 0, 0), 0)).toBe(true);
		expect(reach.isBeyond(lopsided, movedBy(-4.5, 0, 0), 0)).toBe(false);
		expect(reach.isBeyond(lopsided, movedBy(-5.5, 0, 0), 0)).toBe(true);
	});
});
