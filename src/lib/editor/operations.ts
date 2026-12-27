/**
 * Edits of a beatmap. Each returns a new beatmap in which unchanged lists and objects keep their identity,
 * which makes undo cheap and lets views cache by list.
 */
import {
	columnCount,
	rowCount,
	type Arc,
	type Beatmap,
	type Chain,
	type LevelObject
} from '#lib/level/index.ts';

export type ListName = Exclude<keyof Beatmap, 'unknown' | 'bpmEvents'>;

export const listNames: ListName[] = [
	'notes',
	'bombs',
	'walls',
	'arcs',
	'chains',
	'basicEvents',
	'boostEvents',
	'colorGroups',
	'rotationGroups',
	'translationGroups'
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
}

type Change = (item: LevelObject, list: ListName) => LevelObject | undefined;

/** Wall rows count from 0 to 4. */
const wallRowCount = 5;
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
	return { beatmap: followNotes(result, moved, selected), selection: selected };
}

interface NotePlace extends LevelObject {
	x: number;
	y: number;
	color: number;
	direction: number;
}

function endKey(beat: number, color: number, x: number, y: number): string {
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
			tailX: chain.tailX + x - chain.x,
			tailY: chain.tailY + y - chain.y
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

function shifted(
	item: Placed,
	name: ListName,
	beats: number,
	columns: number,
	rows: number
): Placed {
	const next: Placed = { ...item, beat: Math.max(0, item.beat + beats) };
	if (next.tailBeat !== undefined) {
		next.tailBeat += next.beat - item.beat;
	}
	if (item.x === undefined || item.y === undefined) {
		return next;
	}
	let highestX = columnCount - 1;
	let highestY = rowCount - 1;
	if (name === 'walls') {
		highestX = columnCount - (item.width || 1);
		highestY = wallRowCount - 1;
	}
	next.x = clamp(item.x + columns, highestX);
	next.y = clamp(item.y + rows, highestY);
	if (next.tailX !== undefined && next.tailY !== undefined) {
		next.tailX += next.x - item.x;
		next.tailY += next.y - item.y;
	}
	return next;
}

export function move(
	beatmap: Beatmap,
	selection: Selection,
	beats: number,
	columns: number,
	rows: number
): Edit {
	return changeSelected(beatmap, selection, (item, name) =>
		shifted(item, name, beats, columns, rows)
	);
}

// Left and right of the cut directions swap; the others stay.
const mirroredDirections = [0, 1, 3, 2, 5, 4, 7, 6, 8];
// Left and right lasers and their speeds.
const mirroredTypes: Record<number, number> = { 2: 3, 3: 2, 12: 13, 13: 12 };

interface Mirrorable extends Placed {
	color?: number;
	direction?: number;
	tailDirection?: number;
	angleOffset?: number;
	type?: number;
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
	next.x = columnCount - width - next.x;
	if (next.tailX !== undefined) {
		next.tailX = columnCount - 1 - next.tailX;
	}
	if (next.color !== undefined) {
		next.color = 1 - next.color;
	}
	if (next.direction !== undefined) {
		next.direction = mirroredDirections[next.direction];
	}
	if (next.tailDirection !== undefined) {
		next.tailDirection = mirroredDirections[next.tailDirection];
	}
	if (next.angleOffset !== undefined) {
		next.angleOffset = 0 - next.angleOffset;
	}
	return next;
}

export function mirror(beatmap: Beatmap, selection: Selection): Edit {
	return changeSelected(beatmap, selection, mirrored);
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
		const added = items.map((item) => shifted(item, name, beat - clipping.firstBeat, 0, 0));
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
