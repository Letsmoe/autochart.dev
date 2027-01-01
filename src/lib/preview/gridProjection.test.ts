import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { gridBoxes, gridFieldOfView, type GridCell } from './gridProjection';

const size = { width: 800, height: 400 };

function camera(fieldOfView: number): THREE.PerspectiveCamera {
	const created = new THREE.PerspectiveCamera(fieldOfView, size.width / size.height, 0.05, 250);
	created.position.set(0, 1.85, 1.55);
	created.lookAt(0, 1.51, -1.6);
	created.updateMatrixWorld();
	return created;
}

function cellsOf(columns: number[], rows: number[]): GridCell[] {
	return rows.flatMap((y) => columns.map((x) => ({ x, y, columns: 1, rows: 1 })));
}

function isInSight(fieldOfView: number, cells: GridCell[]): boolean {
	return gridBoxes(camera(fieldOfView), size, cells).every(({ left, top, width, height }) => {
		const isInWidth = left >= -0.01 && left + width <= size.width + 0.01;
		return isInWidth && top >= -0.01 && top + height <= size.height + 0.01;
	});
}

describe('the view of a grid', () => {
	it('is just wide enough for high and for wide grids', () => {
		for (const cells of [cellsOf([1], [0, 5]), cellsOf([-8, 11], [1])]) {
			const needed = gridFieldOfView(camera(50), cells);
			expect(isInSight(needed, cells)).toBe(true);
			expect(isInSight(needed - 1, cells)).toBe(false);
		}
	});
});
