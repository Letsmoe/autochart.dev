/**
 * What the Mapping Extensions mod adds to the format: places beside the 4×3 grid and between its cells, walls of
 * any size, and cuts at any angle. Worked out from the mod's sources, https://github.com/Kylemc1413/MappingExtensions
 * (MIT). In memory, places and sizes are plain numbers in cells, such as 1.5; only the files have them encoded:
 *
 * - Whole columns and rows from -999 to 999 stay as they are, also outside of the grid.
 * - Anything else is in thousandths of a cell, moved away from the whole numbers by 1000: column 0.5 is 1500 and
 *   column -0.5 is -1500. So 1000 and -1000 are both column 0.
 * - Rows are the same from 0 up, but -1000 is row -2, as the mod forgets to move them. Nothing lies between the
 *   rows -2 and 0 but row -1.
 * - Walls have no rows below 0. Widths are encoded like columns; heights too, but -1000 is a height of 1.
 * - Cut directions from 1000 to 1360 are degrees clockwise from a cut down. Those from 2000 to 2360 turn dots.
 * - Version 2 puts a wall's height and row into its type, see `wallOfType`.
 */
import { isObject } from './json';
import {
	columnCount,
	CutDirection,
	rowCount,
	type Beatmap,
	type Difficulty,
	type Unknown
} from './model';
import { suggestionsOf } from './objectColors';

/** As SongCore and the mod know it. */
export const requirementName = 'Mapping Extensions';
/** Names the mod has besides; levels with only these do not turn it on. */
const requirementPrefix = `${requirementName}-`;

const scale = 1000;
const firstEncoded = 1000;
const arrowBase = 1000;
const dotBase = 2000;
const fullTurn = 360;
/** Higher walls than this are cut off without the mod. */
export const wallRowCount = 5;

/** To the thousandths that the files can hold. */
export function roundedCells(value: number): number {
	return Math.round(value * scale) / scale + 0;
}

function isPlain(value: number): boolean {
	return Number.isInteger(value) && Math.abs(value) < firstEncoded;
}

function isEncoded(value: number): boolean {
	return Math.abs(value) >= firstEncoded;
}

function decoded(value: number, belowZero: number): number {
	if (!isEncoded(value)) {
		return value;
	}
	if (value < 0) {
		return (value + belowZero) / scale;
	}
	return (value - firstEncoded) / scale;
}

/** `belowZero` is what the mod adds to negative values. */
function encoded(value: number, belowZero: number): number {
	if (isPlain(value)) {
		return value;
	}
	const thousandths = Math.round(value * scale);
	if (thousandths < 0) {
		return thousandths - belowZero;
	}
	return thousandths + firstEncoded;
}

const columnsBelowZero = 1000;
const rowsBelowZero = -1000;
const heightsBelowZero = 2000;

export function encodedColumn(column: number): number {
	return encoded(column, columnsBelowZero);
}

export function encodedRow(row: number): number {
	return encoded(nearestRow(row), rowsBelowZero);
}

/** The nearest row that can be written. */
export function nearestRow(row: number): number {
	if (row > -2 && row < 0) {
		return Math.round(row) + 0;
	}
	return roundedCells(row);
}

/** Numbers that a file should not have, such as 0.5, stay as they are. */
type Codec = (value: number) => number;

interface Codecs {
	column: Codec;
	row: Codec;
	width: Codec;
	height: Codec;
}

const decoding: Codecs = {
	column: (value) => decoded(value, columnsBelowZero),
	row: (value) => decoded(value, rowsBelowZero),
	width: (value) => decoded(value, columnsBelowZero),
	height: (value) => decoded(value, heightsBelowZero)
};

const encoding: Codecs = {
	column: encodedColumn,
	row: encodedRow,
	width: encodedColumn,
	height: (value) => encoded(value, heightsBelowZero)
};

/** Objects and lists without such values stay the same ones. */
function converted(beatmap: Beatmap, { column, row, width, height }: Codecs): Beatmap {
	const at = <Item extends { x: number; y: number }>(item: Item) => ({
		x: column(item.x),
		y: row(item.y)
	});
	const tailAt = (item: { tailX: number; tailY: number }) => ({
		tailX: column(item.tailX),
		tailY: row(item.tailY)
	});
	return {
		...beatmap,
		notes: changed(beatmap.notes, at),
		bombs: changed(beatmap.bombs, at),
		walls: changed(beatmap.walls, (wall) => ({
			...at(wall),
			width: width(wall.width),
			height: height(wall.height)
		})),
		arcs: changed(beatmap.arcs, (arc) => ({ ...at(arc), ...tailAt(arc) })),
		chains: changed(beatmap.chains, (chain) => ({ ...at(chain), ...tailAt(chain) }))
	};
}

function changed<Item extends object>(
	items: Item[],
	change: (item: Item) => Partial<Item>
): Item[] {
	let hasChanged = false;
	const result = items.map((item) => {
		const values = change(item);
		const keys = Object.keys(values) as (keyof Item)[];
		if (keys.every((key) => item[key] === values[key])) {
			return item;
		}
		hasChanged = true;
		return { ...item, ...values };
	});
	if (!hasChanged) {
		return items;
	}
	return result;
}

/** From how a file has the places to cells. */
export function withDecodedPlaces(beatmap: Beatmap): Beatmap {
	return converted(beatmap, decoding);
}

/** From cells to how a file has the places, whatever its version. */
export function withEncodedPlaces(beatmap: Beatmap): Beatmap {
	return converted(beatmap, encoding);
}

/** A recorded play has one byte for each, which has to do for the numbers of the file too. */
export function recordedColumn(column: number): number {
	return lastByte(encodedColumn(column));
}

export function recordedRow(row: number): number {
	return lastByte(encodedRow(row));
}

function lastByte(value: number): number {
	return (value << 24) >> 24;
}

const lowestWallType = 1000;
const firstTypeWithRow = 4001;
const highestWallType = 4_005_000;

/**
 * The encoded row and height of a version 2 wall whose type is beyond those of the game: 1000 plus its height in
 * thousandths of a full wall, or 4001 plus 1000 times that height plus its start, of which 750 are a full wall. The
 * mod lets such walls start a third of a row above the floor.
 */
export function wallOfType(type: number): { y: number; height: number } | undefined {
	if (type < lowestWallType || type > highestWallType) {
		return undefined;
	}
	const floor = 1334;
	let share = type - lowestWallType;
	let start = 0;
	if (type >= firstTypeWithRow) {
		share = Math.floor((type - firstTypeWithRow) / scale);
		start = (type - firstTypeWithRow) % scale;
	}
	return {
		y: Math.trunc((start / 750) * wallRowCount * scale) + floor,
		height: share * wallRowCount + firstEncoded
	};
}

/** Degrees clockwise from a cut down, for directions that only the mod knows. */
function degreesOf(direction: number): number | undefined {
	for (const base of [arrowBase, dotBase]) {
		if (direction >= base && direction <= base + fullTurn) {
			return direction - base;
		}
	}
	return undefined;
}

export function isPreciseDirection(direction: number): boolean {
	return degreesOf(direction) !== undefined;
}

/** Whether a note can be cut from any side. */
export function isDot(direction: number): boolean {
	const isTurnedDot = direction >= dotBase && direction <= dotBase + fullTurn;
	return direction === CutDirection.any || isTurnedDot;
}

/** Counterclockwise from a cut down, by cut direction. */
const turns = [180, 0, -90, 90, -135, 135, -45, 45, 0];

/** Degrees counterclockwise by which an arrow that points down is turned, without the note's own offset. */
export function turnOf(direction: number): number {
	const degrees = degreesOf(direction);
	if (degrees !== undefined) {
		return 0 - degrees;
	}
	return turns[direction] || 0;
}

/** For arcs and chains, which have no angle of their own besides the direction. */
export function preciseDirection(turn: number): number {
	const clockwise = ((Math.round(-turn) % fullTurn) + fullTurn) % fullTurn;
	return arrowBase + clockwise;
}

/** For those the mod adds, left and right swapped. */
export function mirroredPrecisely(direction: number): number | undefined {
	const degrees = degreesOf(direction);
	if (degrees === undefined) {
		return undefined;
	}
	return direction - degrees + fullTurn - degrees;
}

/** For those the mod adds. */
export function turnedPrecisely(direction: number, clockwise: number): number {
	const degrees = degreesOf(direction) || 0;
	return direction - degrees + ((degrees + clockwise) % fullTurn);
}

function isInGrid(x: number, y: number): boolean {
	const isWhole = Number.isInteger(x) && Number.isInteger(y);
	return isWhole && x >= 0 && x < columnCount && y >= 0 && y < rowCount;
}

/** The game itself knows walls beside the grid, but puts those of higher rows on the floor. */
export function isPlainWall({ x, y, width, height }: Beatmap['walls'][number]): boolean {
	const isWhole = [x, width, height].every(isPlain);
	return isWhole && Number.isInteger(y) && y >= 0 && y < rowCount && height <= wallRowCount;
}

/** How many objects of a beatmap are not shown or cut as they should be without the mod. */
export function extendedCount({ notes, bombs, walls, arcs, chains }: Beatmap): number {
	const isPlainStart = ({ x, y, direction }: { x: number; y: number; direction: number }) =>
		isInGrid(x, y) && !isPreciseDirection(direction);
	const extended = [
		notes.filter((note) => !isPlainStart(note)),
		bombs.filter(({ x, y }) => !isInGrid(x, y)),
		walls.filter((wall) => !isPlainWall(wall)),
		arcs.filter(
			(arc) =>
				!isPlainStart(arc) ||
				!isInGrid(arc.tailX, arc.tailY) ||
				isPreciseDirection(arc.tailDirection)
		),
		chains.filter((chain) => !isPlainStart(chain) || !isInGrid(chain.tailX, chain.tailY))
	];
	return extended.reduce((sum, { length }) => sum + length, 0);
}

function textList(value: unknown): string[] {
	if (!Array.isArray(value)) {
		return [];
	}
	return value.filter((entry) => typeof entry === 'string');
}

/**
 * The mods without which the game must not start a difficulty. Those of other mods are kept as they were read;
 * Mapping Extensions is among them exactly if something in the difficulty needs it. Both versions of `Info.dat` keep
 * custom data in `unknown`, with the names as `_requirements` in version 2 and as `requirements` in version 4.
 */
export function requirementsOf({
	unknown,
	beatmap
}: Pick<Difficulty, 'unknown' | 'beatmap'>): string[] {
	const names = new Set(
		[unknown._customData, unknown.customData]
			.filter(isObject)
			.flatMap(({ _requirements, requirements }) => [
				...textList(_requirements),
				...textList(requirements)
			])
	);
	const others = [...names].filter(
		(name) => name !== requirementName && !name.startsWith(requirementPrefix)
	);
	if (extendedCount(beatmap) === 0) {
		return others;
	}
	return [...others, requirementName];
}

/** What a version 4 `Info.dat` has as the custom data of a difficulty. */
export function customDataV4(difficulty: Pick<Difficulty, 'unknown' | 'beatmap'>): Unknown {
	const { _customData, customData } = difficulty.unknown;
	const own = { ...(customData as Unknown | undefined), ...(_customData as Unknown | undefined) };
	delete own._requirements;
	delete own.requirements;
	const requirements = requirementsOf(difficulty);
	if (requirements.length > 0) {
		own.requirements = requirements;
	}
	const suggestions = suggestionsOf(own._suggestions || own.suggestions, difficulty.beatmap);
	delete own._suggestions;
	if (suggestions.length > 0) {
		own.suggestions = suggestions;
	}
	return own;
}

/** For a version 2 `Info.dat`. Without requirements, nothing empty is left behind. */
export function withRequirements<Entry extends Pick<Difficulty, 'unknown' | 'beatmap'>>(
	difficulty: Entry
): Entry {
	const requirements = requirementsOf(difficulty);
	const customData = { ...(difficulty.unknown._customData as object | undefined) } as Record<
		string,
		unknown
	>;
	if (requirements.length > 0) {
		customData._requirements = requirements;
	} else {
		delete customData._requirements;
	}
	delete customData.requirements;
	const suggestions = suggestionsOf(
		customData._suggestions || customData.suggestions,
		difficulty.beatmap
	);
	delete customData.suggestions;
	if (suggestions.length > 0) {
		customData._suggestions = suggestions;
	}
	const unknown = { ...difficulty.unknown, _customData: customData };
	if (Object.keys(customData).length === 0) {
		delete (unknown as Record<string, unknown>)._customData;
	}
	return { ...difficulty, unknown };
}
