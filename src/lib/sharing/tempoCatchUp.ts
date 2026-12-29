/** Changes that were made on the beat grid a level had before somebody chose another one. */
import { TempoMap } from '#lib/level/index.ts';
import { isTree, type Tree } from './json';
import { idOfEntry } from './marks';
import type { AddOperation, Operation, Path, SetOperation, Tempo } from './operations';
import { levelShape, type EntriesShape, type Shape } from './shapes';
import { currentValue, type SharedLevel } from './sharedLevel';

type Convert = (beat: number) => number;

export interface TempoChange {
	/** The revision that came of it. */
	revision: number;
	from: Tempo;
	to: Tempo;
}

const moments = ['beat', 'tailBeat'];
const lengths = ['duration', 'delay'];

function mapOf(tempo: Tempo, difficultyId: string): TempoMap {
	return new TempoMap(tempo.beatsPerMinute, tempo.eventsOf[difficultyId] || tempo.events);
}

/** To six digits, since a delay is added up for every copy. */
function converter({ from, to }: TempoChange, difficultyId: string): Convert {
	const before = mapOf(from, difficultyId);
	const after = mapOf(to, difficultyId);
	return (beat) => Math.round(after.beat(before.seconds(beat)) * 1_000_000) / 1_000_000;
}

function convertedLength(length: number, beat: number, convert: Convert): number {
	return Math.sign(length) * (convert(beat + Math.abs(length)) - convert(beat));
}

function convertedTimes(entry: Tree, convert: Convert): Tree {
	const beat = Number(entry.beat);
	const result = { ...entry };
	for (const name of moments.filter((moment) => typeof entry[moment] === 'number')) {
		result[name] = convert(Number(entry[name]));
	}
	for (const name of lengths.filter((length) => typeof entry[length] === 'number')) {
		result[name] = convertedLength(Number(entry[name]), beat, convert);
	}
	return result;
}

function convertedEntry(shape: EntriesShape, content: unknown, convert: Convert): unknown {
	if (!isTree(content)) {
		return content;
	}
	const nested = convertedContent(shape.entry, content, convert) as Tree;
	if (!shape.isTimed) {
		return nested;
	}
	return convertedTimes(nested, convert);
}

function convertedContent(shape: Shape, content: unknown, convert: Convert): unknown {
	if (shape.kind === 'entries' && Array.isArray(content)) {
		return (content as [string, number, unknown][]).map(([id, order, entry]) => [
			id,
			order,
			convertedEntry(shape, entry, convert)
		]);
	}
	if (shape.kind !== 'fields' || !isTree(content)) {
		return content;
	}
	const result = { ...content };
	for (const [name, inner] of Object.entries(shape.fields)) {
		if (name in content) {
			result[name] = convertedContent(inner, content[name], convert);
		}
	}
	return result;
}

/** The list that holds what the path names, if it names an object. */
function listShapeOf(path: Path): EntriesShape | undefined {
	let shape: Shape = levelShape;
	for (const name of path.slice(0, -1)) {
		if (shape.kind === 'entries') {
			shape = shape.entry;
		} else if (shape.kind === 'fields') {
			shape = shape.fields[name] || { kind: 'value' };
		}
	}
	if (shape.kind !== 'entries') {
		return undefined;
	}
	return shape;
}

/** The difficulty by whose tempo the beats at a path are counted. */
function difficultyAt([root, id]: Path, shared: SharedLevel): string {
	if (root === 'difficulties') {
		return id;
	}
	const { difficulties } = shared.tree;
	const user = difficulties.find(({ showId }) => showId === id) || difficulties[0];
	return idOfEntry(user);
}

function convertedAdd(
	operation: AddOperation,
	change: TempoChange,
	shared: SharedLevel
): AddOperation {
	const { path, content } = operation;
	const shape = listShapeOf(path);
	const convert = converter(change, difficultyAt(path, shared));
	if (shape === undefined) {
		return operation;
	}
	const converted = convertedEntry(shape, content, convert);
	const isDifficulty = path.length === 2 && path[0] === 'difficulties';
	if (isDifficulty && isTree(converted) && isTree(converted.beatmap)) {
		converted.beatmap.bpmEvents = change.to.events;
	}
	return { ...operation, content: converted };
}

function convertedSet(
	operation: SetOperation,
	change: TempoChange,
	shared: SharedLevel
): SetOperation {
	const { path, to } = operation;
	const name = path[path.length - 1];
	const isTimed = listShapeOf(path.slice(0, -1))?.isTimed;
	if (!isTimed || typeof to !== 'number' || ![...moments, ...lengths].includes(name)) {
		return operation;
	}
	const difficultyId = difficultyAt(path, shared);
	const convert = converter(change, difficultyId);
	if (moments.includes(name)) {
		return { ...operation, to: convert(to) };
	}
	const entry = currentValue(shared, path.slice(0, -1)) as { beat: number } | undefined;
	if (entry === undefined) {
		return operation;
	}
	const back = converter({ ...change, from: change.to, to: change.from }, difficultyId);
	return { ...operation, to: convertedLength(to, back(entry.beat), convert) };
}

/** The operations as they would have been made on the new grid. */
export function caughtUp(
	operations: Operation[],
	change: TempoChange,
	shared: SharedLevel
): Operation[] {
	return operations.map((operation) => {
		if (operation.kind === 'add') {
			return convertedAdd(operation, change, shared);
		}
		if (operation.kind === 'set') {
			return convertedSet(operation, change, shared);
		}
		return operation;
	});
}
