/** Places as 12 numbers: where a thing's x, y and z axes point, and where its middle is. Made to run often. */
import type { Affine } from './affine';
import type { AxisName, Triple } from './model';

export type Matrix = Float64Array;
/** Long lists of matrices, one after the other. */
export type Numbers = Float64Array | Float32Array;

export const matrixNumbers = 12;
const degree = Math.PI / 180;
/** Closer to straight up or down, the turns around y and z cannot be told apart. */
const steepest = 0.9999999;

export function unmovedMatrix(): Matrix {
	return new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
}

export const unmoved = unmovedMatrix();

/** Turned around z first, then x, then y, and then moved. */
export function writePlace(result: Matrix, position: Numbers, rotation: Numbers): void {
	const [cosX, sinX] = [Math.cos(rotation[0] * degree), Math.sin(rotation[0] * degree)];
	const [cosY, sinY] = [Math.cos(rotation[1] * degree), Math.sin(rotation[1] * degree)];
	const [cosZ, sinZ] = [Math.cos(rotation[2] * degree), Math.sin(rotation[2] * degree)];
	result[0] = cosY * cosZ + sinY * sinX * sinZ;
	result[1] = cosX * sinZ;
	result[2] = cosY * sinX * sinZ - sinY * cosZ;
	result[3] = sinY * sinX * cosZ - cosY * sinZ;
	result[4] = cosX * cosZ;
	result[5] = sinY * sinZ + cosY * sinX * cosZ;
	result[6] = sinY * cosX;
	result[7] = -sinX;
	result[8] = cosY * cosX;
	result[9] = position[0];
	result[10] = position[1];
	result[11] = position[2];
}

/** The angles with which `writePlace` gives these axes, which are a metre long and at right angles. */
export function rotationOf(x: Triple, y: Triple, z: Triple): Triple {
	const sine = Math.min(1, Math.max(-1, -z[1]));
	if (Math.abs(sine) > steepest) {
		return [Math.asin(sine) / degree, Math.atan2(-x[2], x[0]) / degree, 0];
	}
	return [
		Math.asin(sine) / degree,
		Math.atan2(z[0], z[2]) / degree,
		Math.atan2(x[1], y[1]) / degree
	];
}

/** Makes what the matrix places larger, around its own middle. */
export function growMatrix(matrix: Matrix, scale: Numbers): void {
	for (let axis = 0; axis < 3; axis++) {
		matrix[axis * 3] *= scale[axis];
		matrix[axis * 3 + 1] *= scale[axis];
		matrix[axis * 3 + 2] *= scale[axis];
	}
}

/** Moves what the matrix places, along the matrix's own axes. */
export function shiftMatrix(matrix: Matrix, x: number, y: number, z: number): void {
	for (let row = 0; row < 3; row++) {
		matrix[9 + row] += matrix[row] * x + matrix[3 + row] * y + matrix[6 + row] * z;
	}
}

/** The two axes that turn when something turns around the third. */
const turningAxes: Record<AxisName, [number, number]> = { x: [3, 6], y: [6, 0], z: [0, 3] };

/** Turns what the matrix places around one of the matrix's own axes. */
export function turnMatrix(matrix: Matrix, axis: AxisName, degrees: number): void {
	const [first, second] = turningAxes[axis];
	const [cos, sin] = [Math.cos(degrees * degree), Math.sin(degrees * degree)];
	for (let row = 0; row < 3; row++) {
		const [from, to] = [matrix[first + row], matrix[second + row]];
		matrix[first + row] = from * cos + to * sin;
		matrix[second + row] = to * cos - from * sin;
	}
}

/** Writes what `inner` places, placed by `outer`, from `at` on. `result` may not be one of them. */
export function writeProduct(outer: Matrix, inner: Matrix, result: Numbers, at: number): void {
	for (let row = 0; row < 3; row++) {
		const [x, y, z] = [outer[row], outer[row + 3], outer[row + 6]];
		result[at + row] = x * inner[0] + y * inner[1] + z * inner[2];
		result[at + row + 3] = x * inner[3] + y * inner[4] + z * inner[5];
		result[at + row + 6] = x * inner[6] + y * inner[7] + z * inner[8];
		result[at + row + 9] = x * inner[9] + y * inner[10] + z * inner[11] + outer[row + 9];
	}
}

/** The matrix from `at` on row by row. */
export function rowsOf(matrices: Numbers, at: number): Affine {
	const rows: number[] = [];
	for (let row = at; row < at + 3; row++) {
		rows.push(matrices[row], matrices[row + 3], matrices[row + 6], matrices[row + 9]);
	}
	return rows;
}

function axisLength(matrix: Numbers, at: number): number {
	return Math.sqrt(matrix[at] ** 2 + matrix[at + 1] ** 2 + matrix[at + 2] ** 2);
}

/** Square metres a thing one metre large covers, as the mean of what is seen from its three sides. */
export function matrixArea(matrix: Numbers, at: number): number {
	const [x, y, z] = [
		axisLength(matrix, at),
		axisLength(matrix, at + 3),
		axisLength(matrix, at + 6)
	];
	return (x * y + y * z + x * z) / 3;
}
