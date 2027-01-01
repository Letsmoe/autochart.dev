/**
 * Edits of a beatmap. Each returns a new beatmap in which unchanged lists and objects keep their identity,
 * which makes undo cheap and lets views cache by list.
 */
import {
	columnCount,
	mirroredPrecisely,
	nearestRow,
	roundedCells,
	rowCount,
	turnedPrecisely,
	withOwnColor,
	wallRowCount,
	type Arc,
	type Beatmap,
	type Chain,
	type Color,
	type LevelObject
} from '#lib/level/index.ts';
import { withLanesCarried, withLanesMirrored, type Lane } from './laneEditing';

export type ListName = Exclude<keyof Beatmap, 'unknown' | 'bpmEvents'>;

export const listNames: ListName[] = [
	'notes',
	'bombs',
	'walls',
	'arcs',
	'chains',
	'basicEvents',
	'boostEvents',
	'rotationEvents',
	'colorGroups',
	'rotationGroups',
	'translationGroups',
	'jumpSpeedEvents'
];

/** The selected objects themselves. */
export type Selection = ReadonlySet<LevelObject>;

export interface Edit {
	beatmap: Beatmap;
	selection: Selection;
}

/** What copy keeps: the objects by their list, and the beat they are counted from. */
export interface Clipping {
	firstBeat: number;
	lists: Partial<Record<ListName, LevelObject[]>>;
	/** From where the objects come, if they are from a difficulty that turns. */
	lanes?: Lane[];
}

type Change = (item: LevelObject, list: ListName) => LevelObject | undefined;

const beatTolerance = 0.001;

export function listOf(beatmap: Beatmap, name: ListName): LevelObject[] {
	return beatmap[name];
}

function withList(beatmap: Beatmap, name: ListName, items: LevelObject[]): Beatmap {
	return { ...beatmap, [name]: items };
}

export function sortedByBeat<Item extends LevelObject>(items: Item[]): Item[] {
	return items.sort((first, second) => first.beat - second.beat);
}

/** Changes or removes every selected object; arcs and chains follow the notes they hang on. */
export function changeSelected(beatmap: Beatmap, selection: Selection, change: Change): Edit {
	let result = beatmap;
	const selected = new Set<LevelObject>();
	const moved: [LevelObject, LevelObject | undefined][] = [];
	const changes: [LevelObject, LevelObject | undefined][] = [];
	for (const name of listNames) {
		const items = listOf(result, name);
		if (!items.some((item) => selection.has(item))) {
			continue;
		}
		const changed = items.flatMap((item) => {
			if (!selection.has(item)) {
				return [item];
			}
			const next = change(item, name);
			changes.push([item, next]);
			if (name === 'notes') {
				moved.push([item, next]);
			}
			if (next === undefined) {
				return [];
			}
			selected.add(next);
			return [next];
		});
		result = withList(result, name, sortedByBeat(changed));
	}
	const followed = followNotes(result, moved, selected);
	return { beatmap: withLanesCarried(beatmap, followed, changes), selection: selected };
}

interface NotePlace extends LevelObject {
	x: number;
	y: number;
	color: number;
	direction: number;
}

export function endKey(beat: number, color: number, x: number, y: number): string {
	return `${beat.toFixed(3)}/${color}/${x}/${y}`;
}

function followNotes(
	beatmap: Beatmap,
	moved: [LevelObject, LevelObject | undefined][],
	selected: Set<LevelObject>
): Beatmap {
	const hasAttached = beatmap.arcs.length > 0 || beatmap.chains.length > 0;
	if (moved.length === 0 || !hasAttached) {
		return beatmap;
	}
	const changes = new Map(
		moved.map(([before, after]) => {
			const note = before as NotePlace;
			return [endKey(note.beat, note.color, note.x, note.y), after as NotePlace | undefined];
		})
	);
	return {
		...beatmap,
		arcs: followingArcs(beatmap.arcs, changes, selected),
		chains: followingChains(beatmap.chains, changes, selected)
	};
}

type NoteChanges = Map<string, NotePlace | undefined>;

/** Arcs that were selected themselves have been changed already. */
function followingArcs(arcs: Arc[], changes: NoteChanges, selected: Set<LevelObject>): Arc[] {
	return arcs.flatMap((arc) => {
		const headKey = endKey(arc.beat, arc.color, arc.x, arc.y);
		const tailKey = endKey(arc.tailBeat, arc.color, arc.tailX, arc.tailY);
		if (selected.has(arc) || (!changes.has(headKey) && !changes.has(tailKey))) {
			return [arc];
		}
		let next = arc;
		const head = changes.get(headKey);
		const tail = changes.get(tailKey);
		if (head !== undefined) {
			const { beat, x, y, color, direction } = head;
			next = { ...next, beat, x, y, color, direction };
		}
		if (tail !== undefined) {
			next = { ...next, tailBeat: tail.beat, tailX: tail.x, tailY: tail.y };
			next.tailDirection = tail.direction;
		}
		const lostEnd =
			(changes.has(headKey) && head === undefined) || (changes.has(tailKey) && tail === undefined);
		if (lostEnd) {
			return [];
		}
		return [next];
	});
}

function followingChains(
	chains: Chain[],
	changes: NoteChanges,
	selected: Set<LevelObject>
): Chain[] {
	return chains.flatMap((chain) => {
		const key = endKey(chain.beat, chain.color, chain.x, chain.y);
		if (selected.has(chain) || !changes.has(key)) {
			return [chain];
		}
		const head = changes.get(key);
		if (head === undefined) {
			return [];
		}
		const { beat, x, y, color, direction } = head;
		const tail = {
			tailBeat: chain.tailBeat + beat - chain.beat,
			tailX: roundedCells(chain.tailX + x - chain.x),
			tailY: nearestRow(chain.tailY + y - chain.y)
		};
		return [{ ...chain, beat, x, y, color, direction, ...tail }];
	});
}

export function insert(beatmap: Beatmap, name: ListName, items: LevelObject[]): Edit {
	const all = sortedByBeat([...listOf(beatmap, name), ...items]);
	return { beatmap: withList(beatmap, name, all), selection: new Set(items) };
}

export function remove(beatmap: Beatmap, selection: Selection): Edit {
	return changeSelected(beatmap, selection, () => undefined);
}

export function setValues(beatmap: Beatmap, selection: Selection, values: object): Edit {
	return changeSelected(beatmap, selection, (item) => ({ ...item, ...values }));
}

/** Undefined brings the usual colours back. Only notes and walls have colours of their own. */
export function setOwnColor(beatmap: Beatmap, selection: Selection, color?: Color): Edit {
	return changeSelected(beatmap, selection, (item, name) => {
		if (name !== 'notes' && name !== 'walls') {
			return item;
		}
		return withOwnColor(item, color);
	});
}

function clamp(value: number, highest: number): number {
	return Math.min(highest, Math.max(0, value));
}

interface Placed extends LevelObject {
	x?: number;
	y?: number;
	width?: number;
	tailBeat?: number;
	tailX?: number;
	tailY?: number;
}

/** Anywhere, as far as the files can hold it. */
function freePlace(x: number, y: number, name: ListName): { x: number; y: number } {
	if (name === 'walls') {
		return { x: roundedCells(x), y: Math.max(0, roundedCells(y)) };
	}
	return { x: roundedCells(x), y: nearestRow(y) };
}

/** Moved by beats, columns and rows, within the game's grid unless `isFree`; its tail comes along. */
export function shifted(
	item: Placed,
	name: ListName,
	beats: number,
	columns: number,
	rows: number,
	isFree: boolean
): Placed {
	const next: Placed = { ...item, beat: Math.max(0, item.beat + beats) };
	if (next.tailBeat !== undefined) {
		next.tailBeat += next.beat - item.beat;
	}
	if (item.x === undefined || item.y === undefined) {
		return next;
	}
	let highestX = columnCount - 1;
	if (name === 'walls') {
		highestX = columnCount - (item.width || 1);
	}
	let place = {
		x: clamp(item.x + columns, highestX),
		y: clamp(item.y + rows, rowCount - 1)
	};
	if (isFree) {
		place = freePlace(item.x + columns, item.y + rows, name);
	}
	Object.assign(next, place);
	if (next.tailX !== undefined && next.tailY !== undefined) {
		next.tailX = roundedCells(next.tailX + place.x - item.x);
		next.tailY = nearestRow(next.tailY + place.y - item.y);
	}
	return next;
}

export function move(
	beatmap: Beatmap,
	selection: Selection,
	beats: number,
	columns: number,
	rows: number,
	isFree = false
): Edit {
	return changeSelected(beatmap, selection, (item, name) =>
		shifted(item, name, beats, columns, rows, isFree)
	);
}

/** Moves the selection as it is, so that its first column is this one or the last that leaves room for the rest. */
export function moveToColumn(
	beatmap: Beatmap,
	selection: Selection,
	column: number,
	isFree = false
): Edit {
	const { notes, bombs, walls, arcs, chains } = beatmap;
	const placed = [...notes, ...bombs, ...walls, ...arcs, ...chains].filter((item) =>
		selection.has(item)
	);
	const first = Math.min(...placed.map((item) => item.x));
	const last = Math.max(...placed.map((item) => item.x + ((item as Placed).width || 1) - 1));
	let columns = Math.min(column, columnCount - 1 - (last - first)) - first;
	if (isFree) {
		columns = column - first;
	}
	if (placed.length === 0 || columns === 0) {
		return { beatmap, selection };
	}
	return move(beatmap, selection, 0, columns, 0, isFree);
}

// Left and right of the cut directions swap; the others stay.
const mirroredDirections = [0, 1, 3, 2, 5, 4, 7, 6, 8];
// Up and down swap.
const flippedDirections = [1, 0, 2, 3, 6, 7, 4, 5, 8];
// Clockwise and counterclockwise swap.
const mirroredAnchors = [0, 2, 1];
// Left and right lasers and their speeds.
export const mirroredTypes: Record<number, number> = { 2: 3, 3: 2, 12: 13, 13: 12 };

interface Mirrorable extends Placed {
	color?: number;
	direction?: number;
	tailDirection?: number;
	angleOffset?: number;
	midAnchor?: number;
	height?: number;
	type?: number;
}

function mirroredDirection(direction: number): number {
	const precise = mirroredPrecisely(direction);
	if (precise !== undefined) {
		return precise;
	}
	return mirroredDirections[direction];
}

/** Top and bottom are swapped by a mirror and half a turn. */
function flippedDirection(direction: number): number {
	const precise = mirroredPrecisely(direction);
	if (precise !== undefined) {
		return turnedPrecisely(precise, 180);
	}
	return flippedDirections[direction];
}

function mirrored(item: Mirrorable, name: ListName): Mirrorable {
	const next = { ...item };
	if (name === 'basicEvents' && next.type !== undefined && next.type in mirroredTypes) {
		next.type = mirroredTypes[next.type];
	}
	if (next.x === undefined || name.endsWith('Groups')) {
		return next;
	}
	let width = 1;
	if (name === 'walls' && next.width !== undefined) {
		width = next.width;
	}
	next.x = roundedCells(columnCount - width - next.x);
	if (next.tailX !== undefined) {
		next.tailX = roundedCells(columnCount - 1 - next.tailX);
	}
	if (next.color !== undefined) {
		next.color = 1 - next.color;
	}
	return { ...next, ...reflected(next, mirroredDirection) };
}

/** What any mirror does to the way something is cut. */
function reflected(
	item: Mirrorable,
	directionOf: (direction: number) => number
): Partial<Mirrorable> {
	const next: Partial<Mirrorable> = {};
	if (item.direction !== undefined) {
		next.direction = directionOf(item.direction);
	}
	if (item.tailDirection !== undefined) {
		next.tailDirection = directionOf(item.tailDirection);
	}
	if (item.angleOffset !== undefined) {
		next.angleOffset = 0 - item.angleOffset;
	}
	if (item.midAnchor !== undefined) {
		next.midAnchor = mirroredAnchors[item.midAnchor];
	}
	return next;
}

function flipped(item: Mirrorable, name: ListName): Mirrorable {
	if (item.y === undefined) {
		return item;
	}
	let highestY = rowCount - 1;
	if (name === 'walls') {
		highestY = wallRowCount - (item.height || 1);
	}
	let y = nearestRow(highestY - item.y);
	if (name === 'walls') {
		y = Math.max(0, y);
	}
	const next = { ...item, ...reflected(item, flippedDirection), y };
	if (next.tailY !== undefined) {
		next.tailY = nearestRow(highestY - next.tailY);
	}
	return next;
}

export function mirror(beatmap: Beatmap, selection: Selection): Edit {
	const edit = changeSelected(beatmap, selection, mirrored);
	return { ...edit, beatmap: withLanesMirrored(beatmap, edit.beatmap, selection) };
}

/** Swaps top and bottom. Lights stay as they are. */
export function flip(beatmap: Beatmap, selection: Selection): Edit {
	return changeSelected(beatmap, selection, flipped);
}

export function copy(beatmap: Beatmap, selection: Selection): Clipping | undefined {
	const clipping: Clipping = { firstBeat: Infinity, lists: {} };
	for (const name of listNames) {
		const items = listOf(beatmap, name).filter((item) => selection.has(item));
		if (items.length === 0) {
			continue;
		}
		clipping.lists[name] = items;
		clipping.firstBeat = Math.min(clipping.firstBeat, ...items.map((item) => item.beat));
	}
	if (clipping.firstBeat === Infinity) {
		return undefined;
	}
	return clipping;
}

/** Objects already at a pasted one's place give way to it. */
function placeKey(item: Placed & { type?: number; group?: number }): string {
	return [item.beat.toFixed(3), item.x, item.y, item.type, item.group].join('/');
}

export function paste(beatmap: Beatmap, clipping: Clipping, beat: number): Edit {
	let result = beatmap;
	const selection = new Set<LevelObject>();
	for (const name of listNames) {
		const items = clipping.lists[name];
		if (items === undefined) {
			continue;
		}
		const added = items.map((item) => shifted(item, name, beat - clipping.firstBeat, 0, 0, true));
		const taken = new Set(added.map(placeKey));
		const kept = listOf(result, name).filter((item) => !taken.has(placeKey(item)));
		result = withList(result, name, sortedByBeat([...kept, ...added]));
		added.forEach((item) => selection.add(item));
	}
	return { beatmap: result, selection };
}

/** Every object of the lists between two beats, the first included. */
export function between(
	beatmap: Beatmap,
	names: ListName[],
	firstBeat: number,
	endBeat: number
): LevelObject[] {
	return names.flatMap((name) =>
		listOf(beatmap, name).filter(
			(item) => item.beat >= firstBeat - beatTolerance && item.beat < endBeat - beatTolerance
		)
	);
}
