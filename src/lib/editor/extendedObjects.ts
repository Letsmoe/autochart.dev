/** What of a difficulty needs Mapping Extensions, and how to do without the mod. */
import {
	columnCount,
	CutDirection,
	emptyBeatmap,
	extendedCount,
	isDot,
	isPreciseDirection,
	rowCount,
	turnOf,
	type Beatmap,
	type Chain,
	type LevelObject,
	type Note,
	type Wall
} from '#lib/level/index.ts';
import { aimAt, turned } from './flow';
import { changeSelected, listOf, type Edit, type ListName } from './operations';

const placedLists: ListName[] = ['notes', 'bombs', 'walls', 'arcs', 'chains'];
const highestWall = 5;
const downwards = 270;

interface Placed extends LevelObject {
	x: number;
	y: number;
}

function inside(value: number, lowest: number, highest: number): number {
	return Math.min(highest, Math.max(lowest, Math.round(value)));
}

function plainDirection(direction: number): number {
	if (!isPreciseDirection(direction)) {
		return direction;
	}
	if (isDot(direction)) {
		return CutDirection.any;
	}
	return aimAt(downwards + turnOf(direction)).direction;
}

function plainWall(wall: Wall): Wall {
	const width = inside(Math.abs(wall.width), 1, columnCount);
	const y = inside(wall.y, 0, rowCount - 1);
	return {
		...wall,
		x: inside(wall.x, 0, columnCount - width),
		y,
		width,
		height: inside(wall.height, 1, highestWall - y)
	};
}

/** The nearest that the game knows by itself. Two objects may end up in one place. */
function plainObject(item: LevelObject, name: ListName): LevelObject {
	if (name === 'walls') {
		return plainWall(item as Wall);
	}
	const { x, y } = item as Placed;
	const place = { x: inside(x, 0, columnCount - 1), y: inside(y, 0, rowCount - 1) };
	if (name === 'bombs') {
		return { ...item, ...place };
	}
	if (name === 'notes') {
		return { ...item, ...place, ...plainAim(item as Note) };
	}
	const slider = item as Chain & { tailDirection?: number };
	const next = {
		...slider,
		...place,
		direction: plainDirection(slider.direction),
		tailX: inside(slider.tailX, 0, columnCount - 1),
		tailY: inside(slider.tailY, 0, rowCount - 1)
	};
	if (slider.tailDirection !== undefined) {
		next.tailDirection = plainDirection(slider.tailDirection);
	}
	return next;
}

function plainAim(note: Note): Pick<Note, 'direction' | 'angleOffset'> {
	if (!isPreciseDirection(note.direction)) {
		return { direction: note.direction, angleOffset: note.angleOffset };
	}
	const { direction, angleOffset } = turned(note, 0);
	return { direction, angleOffset };
}

function isExtended(item: LevelObject, name: ListName): boolean {
	return extendedCount({ ...emptyBeatmap(), [name]: [item] }) > 0;
}

/** The objects that need the mod, and the difficulty with the nearest to them that does not. */
export function withoutExtended(beatmap: Beatmap): { extended: LevelObject[]; edit: Edit } {
	const extended = placedLists.flatMap((name) =>
		listOf(beatmap, name).filter((item) => isExtended(item, name))
	);
	return { extended, edit: changeSelected(beatmap, new Set(extended), plainObject) };
}
