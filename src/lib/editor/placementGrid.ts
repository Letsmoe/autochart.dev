/**
 * The grid that notes, bombs and walls are placed on in levels for the Mapping Extensions mod. The level keeps it,
 * so that everybody who works on it has the same one. All measures are in cells of the game's own 4×3 grid.
 */
import {
	columnCount,
	nearestRow,
	roundedCells,
	rowCount,
	type Beatmap,
	type Bomb,
	type Level,
	type Note,
	type Unknown
} from '#lib/level/index.ts';
import type { GridCell } from '#lib/preview/gridProjection.ts';

export interface PlacementGrid {
	columns: number;
	rows: number;
	cellWidth: number;
	cellHeight: number;
	offsetX: number;
	offsetY: number;
}

export interface GridPreset {
	name: string;
	grid: PlacementGrid;
}

interface Limits {
	lowest: number;
	highest: number;
	isWhole: boolean;
}

export const usualGrid: PlacementGrid = {
	columns: columnCount,
	rows: rowCount,
	cellWidth: 1,
	cellHeight: 1,
	offsetX: 0,
	offsetY: 0
};

export const gridLimits: Record<keyof PlacementGrid, Limits> = {
	columns: { lowest: 1, highest: 24, isWhole: true },
	rows: { lowest: 1, highest: 16, isWhole: true },
	cellWidth: { lowest: 0.1, highest: 4, isWhole: false },
	cellHeight: { lowest: 0.1, highest: 4, isWhole: false },
	offsetX: { lowest: -20, highest: 20, isWhole: false },
	offsetY: { lowest: -20, highest: 20, isWhole: false }
};

const gridFields = Object.keys(gridLimits) as (keyof PlacementGrid)[];

export const builtInPresets: GridPreset[] = [
	{ name: '4 × 3', grid: usualGrid },
	{ name: '8 × 3', grid: { ...usualGrid, columns: 8 } },
	{ name: '8 × 6', grid: { ...usualGrid, columns: 8, rows: 6 } },
	{
		name: 'Half steps',
		grid: { ...usualGrid, columns: 7, rows: 5, cellWidth: 0.5, cellHeight: 0.5 }
	}
];

/** In the level's custom data. */
const storedName = '_autoChartGrid';

function limited(name: keyof PlacementGrid, value: unknown): number {
	const { lowest, highest, isWhole } = gridLimits[name];
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		return usualGrid[name];
	}
	const inside = Math.min(highest, Math.max(lowest, value));
	if (isWhole) {
		return Math.round(inside);
	}
	return roundedCells(inside);
}

/** Whatever a file or a field holds, as a grid that can be shown. */
export function checkedGrid(value: Partial<Record<keyof PlacementGrid, unknown>>): PlacementGrid {
	const entries = gridFields.map((name) => [name, limited(name, value[name])]);
	return Object.fromEntries(entries) as PlacementGrid;
}

export function isSameGrid(first: PlacementGrid, second: PlacementGrid): boolean {
	return gridFields.every((name) => first[name] === second[name]);
}

/** Undefined while the level is not meant for the mod. */
export function placementGridOf({ info }: Level): PlacementGrid | undefined {
	const customData = info.unknown._customData as Record<string, unknown> | undefined;
	const stored = customData?.[storedName];
	if (typeof stored !== 'object' || stored === null) {
		return undefined;
	}
	return checkedGrid(stored);
}

export function withPlacementGrid(level: Level, grid: PlacementGrid | undefined): Level {
	const customData = { ...(level.info.unknown._customData as Record<string, unknown> | undefined) };
	delete customData[storedName];
	if (grid !== undefined) {
		customData[storedName] = grid;
	}
	const unknown: Unknown = { ...level.info.unknown, _customData: customData };
	if (Object.keys(customData).length === 0) {
		delete unknown._customData;
	}
	return { ...level, info: { ...level.info, unknown } };
}

/** From the top row to the lowest. The columns lie around the middle, the rows start at the lowest of the game. */
export function cellsOf(grid: PlacementGrid): GridCell[] {
	const { columns, rows, cellWidth, cellHeight, offsetX, offsetY } = grid;
	const middle = (columnCount - 1) / 2;
	const cells = new Map<string, GridCell>();
	for (let row = rows - 1; row >= 0; row--) {
		for (let column = 0; column < columns; column++) {
			const x = roundedCells((column - (columns - 1) / 2) * cellWidth + middle + offsetX);
			const y = nearestRow(row * cellHeight + offsetY);
			// The files cannot tell some of the rows below the lowest apart
			cells.set(`${x}/${y}`, { x, y, columns: cellWidth, rows: cellHeight });
		}
	}
	return [...cells.values()];
}

/** Half a line of the beat grid: what is nearer to one line than to another belongs to it. */
export function toleranceOf(snap: number): number {
	return 0.5 / snap - 0.001;
}

/** The notes and bombs that belong to a line of the beat grid. */
export function objectsAt({ notes, bombs }: Beatmap, beat: number, snap: number): (Note | Bomb)[] {
	const tolerance = toleranceOf(snap);
	return [...notes, ...bombs].filter((object) => Math.abs(object.beat - beat) < tolerance);
}

/** The cells of the grid, and one more for each object that lies in none of them. */
export function cellsWith(grid: PlacementGrid, objects: (Note | Bomb)[]): GridCell[] {
	const cells = new Map(cellsOf(grid).map((cell) => [`${cell.x}/${cell.y}`, cell]));
	for (const { x, y } of objects) {
		if (!cells.has(`${x}/${y}`)) {
			cells.set(`${x}/${y}`, { x, y, columns: 1, rows: 1 });
		}
	}
	return [...cells.values()];
}

export interface WallSpan {
	x: number;
	y: number;
	width: number;
	/** Undefined for as high as usual. */
	height?: number;
}

/** The wall over all cells between two, whose places are those of the notes in their middle. */
export function wallBetween(
	grid: PlacementGrid,
	first: { x: number; y: number },
	second: { x: number; y: number }
): WallSpan {
	const { cellWidth, cellHeight } = grid;
	const x = roundedCells(Math.min(first.x, second.x) + (1 - cellWidth) / 2);
	const width = roundedCells(Math.abs(second.x - first.x) + cellWidth);
	if (first.y === second.y) {
		return { x, y: first.y, width };
	}
	const y = Math.max(0, roundedCells(Math.min(first.y, second.y) + (1 - cellHeight) / 2));
	return { x, y, width, height: roundedCells(Math.abs(second.y - first.y) + cellHeight) };
}
