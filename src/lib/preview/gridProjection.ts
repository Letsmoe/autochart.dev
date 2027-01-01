/** Where the grid that notes are cut in lies on the screen. */
import * as THREE from 'three';
import { cellHeight, cellX, hitZ, laneWidth, rowSpacing, type Cell } from './noteMotion';

/** A place of a grid and its size, which also counts in cells of the 4×3 grid. */
export interface GridCell extends Cell {
	columns: number;
	rows: number;
}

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

const usualCells: GridCell[] = rows.flatMap((y) =>
	columns.map((x) => ({ x, y, columns: 1, rows: 1 }))
);

/** From the bottom to the top of a cell. Rows of the 4×3 grid are not all the same height. */
function edgesOf({ y, rows: height }: GridCell, isUsual: boolean): [number, number] {
	if (isUsual) {
		return [rowEdges[y], rowEdges[y + 1]];
	}
	return [cellHeight(y) - (height * rowSpacing) / 2, cellHeight(y) + (height * rowSpacing) / 2];
}

/** Degrees from the bottom to the top of the picture that `camera` needs to show all cells. */
export function gridFieldOfView(camera: THREE.PerspectiveCamera, cells: GridCell[]): number {
	let reach = 0;
	for (const cell of cells) {
		const halfWidth = (cell.columns * laneWidth) / 2;
		for (const y of edgesOf(cell, false)) {
			for (const x of [cellX(cell.x) - halfWidth, cellX(cell.x) + halfWidth]) {
				const corner = new THREE.Vector3(x, y, hitZ).applyMatrix4(camera.matrixWorldInverse);
				const sideways = Math.abs(corner.x) / camera.aspect;
				reach = Math.max(reach, Math.abs(corner.y) / -corner.z, sideways / -corner.z);
			}
		}
	}
	return 2 * THREE.MathUtils.radToDeg(Math.atan(reach));
}

/** Without `cells` those of the 4×3 grid. */
export function gridBoxes(
	camera: THREE.Camera,
	{ width, height }: { width: number; height: number },
	cells = usualCells
): CellBox[] {
	const onScreen = (x: number, y: number) => {
		const point = new THREE.Vector3(x, y, hitZ).project(camera);
		return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height };
	};
	return cells.map((cell) => {
		const halfWidth = (cell.columns * laneWidth) / 2;
		const [bottom, top] = edgesOf(cell, cells === usualCells);
		const topLeft = onScreen(cellX(cell.x) - halfWidth, top);
		const bottomRight = onScreen(cellX(cell.x) + halfWidth, bottom);
		return {
			x: cell.x,
			y: cell.y,
			left: topLeft.x,
			top: topLeft.y,
			width: bottomRight.x - topLeft.x,
			height: bottomRight.y - topLeft.y
		};
	});
}
