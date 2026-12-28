import * as THREE from 'three';
import { expect, it } from 'vitest';
import { BarRows } from './barRows';
import type { PlacedPart } from './stageBatches';

const barsPerRow = 64;

/** A row of bars that stand upright, as long as given. */
function rowOf(length: number): PlacedPart[] {
	const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
	return Array.from({ length: barsPerRow }, (_, index) => {
		const matrix = new THREE.Matrix4().compose(
			new THREE.Vector3(0, 0, -index),
			upright,
			new THREE.Vector3(1, 1, length)
		);
		return { node: 3, matrix, isLamp: false, isBar: true, place: () => {} };
	});
}

function heights(parts: PlacedPart[]): number[] {
	return parts.map(({ matrix }) => matrix.elements[13]);
}

it('lifts each bar with its own frequency', () => {
	const parts = rowOf(60);
	const rows = new BarRows(parts);
	const levels = new Float32Array(barsPerRow);
	rows.move(levels);
	const flat = heights(parts);
	levels[5] = 1;
	expect(rows.move(levels)).toBe(true);
	const risen = heights(parts).map((height, index) => height - flat[index]);
	expect(risen[5]).toBeCloseTo(4);
	expect(risen.filter((rise) => Math.abs(rise) > 0.001)).toHaveLength(1);
	expect(rows.nodes).toEqual([3]);
});

it('leaves bars alone that are in place, and returns to the same place', () => {
	const parts = rowOf(2);
	const rows = new BarRows(parts);
	const levels = new Float32Array(barsPerRow).fill(0.5);
	rows.move(levels);
	const before = heights(parts);
	expect(rows.move(levels)).toBe(false);
	rows.move(new Float32Array(barsPerRow).fill(3));
	rows.move(levels);
	expect(heights(parts)).toEqual(before);
});
