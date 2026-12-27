/** Places of light elements for three.js, which keeps a fourth number for each column. */
import * as THREE from 'three';
import { matrixNumbers, type Numbers } from '#lib/elements/matrices.ts';

export function writeMatrix(
	target: Float32Array | number[],
	offset: number,
	matrices: Numbers,
	at: number
): void {
	for (let column = 0; column < 4; column++) {
		target[offset + column * 4] = matrices[at + column * 3];
		target[offset + column * 4 + 1] = matrices[at + column * 3 + 1];
		target[offset + column * 4 + 2] = matrices[at + column * 3 + 2];
		target[offset + column * 4 + 3] = Number(column === 3);
	}
}

/** The matrix with this number in a list. */
export function matrixOf(matrices: Numbers, number: number, result = new THREE.Matrix4()) {
	writeMatrix(result.elements, 0, matrices, number * matrixNumbers);
	return result;
}
