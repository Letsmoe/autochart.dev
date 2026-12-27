/** Placing things in space without three.js, so that the server and the mod's test data can use it. */
import type { AxisName, Triple } from './model';

/** Three rows of four numbers: what a point's x, y, z and 1 are multiplied by. */
export type Affine = readonly number[];

export const unmoved: Affine = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

export function moved([x, y, z]: Triple): Affine {
	return [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
}

export function scaled([x, y, z]: Triple): Affine {
	return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
}

/** Counterclockwise for somebody the axis points at. */
export function turned(axis: AxisName, degrees: number): Affine {
	const cos = Math.cos((degrees * Math.PI) / 180);
	const sin = Math.sin((degrees * Math.PI) / 180);
	if (axis === 'x') {
		return [1, 0, 0, 0, 0, cos, -sin, 0, 0, sin, cos, 0];
	}
	if (axis === 'y') {
		return [cos, 0, sin, 0, 0, 1, 0, 0, -sin, 0, cos, 0];
	}
	return [cos, -sin, 0, 0, sin, cos, 0, 0, 0, 0, 1, 0];
}

function twoCombined(outer: Affine, inner: Affine): Affine {
	const result: number[] = [];
	for (let index = 0; index < 12; index++) {
		const row = index - (index % 4);
		const column = index % 4;
		result.push(
			outer[row] * inner[column] +
				outer[row + 1] * inner[4 + column] +
				outer[row + 2] * inner[8 + column] +
				outer[row + 3] * Number(column === 3)
		);
	}
	return result;
}

/** The last one is applied to a point first. */
export function combined(...steps: Affine[]): Affine {
	return steps.reduce(twoCombined);
}

export function applied(matrix: Affine, [x, y, z]: Triple): Triple {
	const along = (row: number) =>
		matrix[row] * x + matrix[row + 1] * y + matrix[row + 2] * z + matrix[row + 3];
	return [along(0), along(4), along(8)];
}
