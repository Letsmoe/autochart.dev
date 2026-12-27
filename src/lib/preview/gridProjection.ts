/** Where the 4×3 grid that notes are cut in lies on the screen. */
import * as THREE from 'three';
import { cellX, hitZ, laneWidth, type Cell } from './noteMotion';

/** A cell of the grid in pixels of the view. */
export interface CellBox extends Cell {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** Heights between the rows, halfway from one row's notes to the next. */
const rowEdges = [0.575, 1.125, 1.65, 2.175];
const rows = [2, 1, 0];
const columns = [0, 1, 2, 3];

export function gridBoxes(
	camera: THREE.Camera,
	{ width, height }: { width: number; height: number }
): CellBox[] {
	const onScreen = (x: number, y: number) => {
		const point = new THREE.Vector3(x, y, hitZ).project(camera);
		return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height };
	};
	const boxOf = (x: number, y: number): CellBox => {
		const topLeft = onScreen(cellX(x) - laneWidth / 2, rowEdges[y + 1]);
		const bottomRight = onScreen(cellX(x) + laneWidth / 2, rowEdges[y]);
		return {
			x,
			y,
			left: topLeft.x,
			top: topLeft.y,
			width: bottomRight.x - topLeft.x,
			height: bottomRight.y - topLeft.y
		};
	};
	return rows.flatMap((y) => columns.map((x) => boxOf(x, y)));
}
