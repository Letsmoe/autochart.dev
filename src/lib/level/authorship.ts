/**
 * How much of a level a person made. A difficulty keeps a record of what the generator wrote for it, in its
 * file's custom data; what differs from the record was edited by hand. Moments are kept in milliseconds of
 * the song, so that another beat grid changes nothing.
 *
 * Objects inserted from a saved pattern are marked if the user did not make them: generated ones (also those of
 * the site's own starter patterns) count as not edited by hand. Those somebody else made are neither the
 * generator's nor the user's, and are left out of the count.
 */
import type { Beatmap, Difficulty, Level } from './model';
import { TempoMap } from './timing';

/** From this share of edits on, a level with generated parts counts as made by a person. */
export const handmadeShareNeeded = 0.1;

/** Who made an object that did not come from the user's own hands. */
export type ObjectSource = 'generated' | 'borrowed';

/** A note, bomb or wall the generator wrote. */
export interface GeneratedObject {
	milliseconds: number;
	/** Stands for everything else about it. */
	shape: number;
}

/** In the custom data of `Info.dat`: what the generator was seeded with. */
export const seedKey = '_autoChartSeed';
/** In a difficulty's custom data: how many moments with notes per second the generator was asked for. */
const densityKey = '_autoChartDensity';
/** In the custom data of a difficulty: moments and shapes by turns. */
const recordKey = 'autoChartGenerated';
const sourceKeys: Record<ObjectSource, string> = {
	generated: 'autoChartPatternGenerated',
	borrowed: 'autoChartPatternBorrowed'
};

/** In the same custom data: which shared patterns were inserted, each with its objects as in the record. */
const patternUsesKey = 'autoChartPatternUses';
/** From this share of its objects on, a pattern counts as still being in the level. */
const patternShareNeeded = 0.5;

interface PatternUse {
	pattern: string;
	objects: number[];
}

const toleranceMilliseconds = 4;

export function customData(level: Level): Record<string, unknown> {
	const data = level.info.unknown._customData;
	if (typeof data !== 'object' || data === null) {
		return {};
	}
	return data as Record<string, unknown>;
}

export function seedOf(level: Level): number | undefined {
	const seed = customData(level)[seedKey];
	if (typeof seed !== 'number') {
		return undefined;
	}
	return seed;
}

function difficultyData(beatmap: Beatmap): Record<string, unknown> {
	const data = beatmap.unknown.customData;
	if (typeof data !== 'object' || data === null) {
		return {};
	}
	return data as Record<string, unknown>;
}

function shapeOf(kind: number, values: number[]): number {
	return values.reduce((shape, value) => shape * 32 + (Math.trunc(value) & 31), kind);
}

export function objectsOf(beatmap: Beatmap, beatsPerMinute: number): GeneratedObject[] {
	const tempo = new TempoMap(beatsPerMinute, beatmap.bpmEvents);
	const at = (beat: number, shape: number) => ({
		milliseconds: Math.round(tempo.seconds(beat) * 1000),
		shape
	});
	return [
		...beatmap.notes.map(({ beat, color, x, y, direction }) =>
			at(beat, shapeOf(1, [color, x, y, direction]))
		),
		...beatmap.bombs.map(({ beat, x, y }) => at(beat, shapeOf(2, [x, y]))),
		...beatmap.walls.map(({ beat, x, y, width, height }) =>
			at(beat, shapeOf(3, [x, y, width, height]))
		)
	];
}

function entriesOf(beatmap: Beatmap, key: string): GeneratedObject[] | undefined {
	const packed = difficultyData(beatmap)[key];
	if (!Array.isArray(packed) || packed.some((value) => typeof value !== 'number')) {
		return undefined;
	}
	return unpackObjects(packed as number[]);
}

/** Moments and shapes by turns. */
export function packObjects(objects: GeneratedObject[]): number[] {
	return objects.flatMap(({ milliseconds, shape }) => [milliseconds, shape]);
}

export function unpackObjects(numbers: number[]): GeneratedObject[] {
	return Array.from({ length: Math.floor(numbers.length / 2) }, (_, index) => ({
		milliseconds: numbers[index * 2],
		shape: numbers[index * 2 + 1]
	}));
}

function withEntries(beatmap: Beatmap, key: string, entries: GeneratedObject[]): Beatmap {
	const data = { ...difficultyData(beatmap), [key]: packObjects(entries) };
	return { ...beatmap, unknown: { ...beatmap.unknown, customData: data } };
}

export function requestedDensity(difficulty: Difficulty): number | undefined {
	const data = difficulty.unknown._customData as Record<string, unknown> | undefined;
	const density = data?.[densityKey];
	if (typeof density !== 'number') {
		return undefined;
	}
	return density;
}

export function withRequestedDensity(difficulty: Difficulty, density: number): Difficulty {
	const data = difficulty.unknown._customData as Record<string, unknown> | undefined;
	const customData = { ...data, [densityKey]: density };
	return { ...difficulty, unknown: { ...difficulty.unknown, _customData: customData } };
}

/** Undefined for a difficulty the generator had nothing to do with. */
export function recordOf(beatmap: Beatmap): GeneratedObject[] | undefined {
	return entriesOf(beatmap, recordKey);
}

export function withRecord(beatmap: Beatmap, record: GeneratedObject[]): Beatmap {
	return withEntries(beatmap, recordKey, record);
}

/** Remembers that the objects of `inserted` in this difficulty were not made by the user. */
export function withSource(
	beatmap: Beatmap,
	source: ObjectSource,
	inserted: GeneratedObject[]
): Beatmap {
	if (inserted.length === 0) {
		return beatmap;
	}
	const key = sourceKeys[source];
	return withEntries(beatmap, key, [...(entriesOf(beatmap, key) || []), ...inserted]);
}

function isPatternUse(value: unknown): value is PatternUse {
	if (typeof value !== 'object' || value === null) return false;
	const { pattern, objects } = value as Partial<PatternUse>;
	return (
		typeof pattern === 'string' &&
		Array.isArray(objects) &&
		objects.every((number) => typeof number === 'number')
	);
}

function patternUsesOf(beatmap: Beatmap): PatternUse[] {
	const uses = difficultyData(beatmap)[patternUsesKey];
	if (!Array.isArray(uses)) return [];
	return uses.filter(isPatternUse);
}

/** Remembers that the objects of `inserted` came from the shared pattern with this id. */
export function withPatternUse(
	beatmap: Beatmap,
	pattern: string,
	inserted: GeneratedObject[]
): Beatmap {
	if (inserted.length === 0) {
		return beatmap;
	}
	const uses = [...patternUsesOf(beatmap), { pattern, objects: packObjects(inserted) }];
	const data = { ...difficultyData(beatmap), [patternUsesKey]: uses };
	return { ...beatmap, unknown: { ...beatmap.unknown, customData: data } };
}

/** The shared patterns of which enough is left in the level. */
export function patternIdsIn(level: Level): string[] {
	const ids = level.difficulties.flatMap(({ beatmap }) => {
		const uses = patternUsesOf(beatmap);
		if (uses.length === 0) return [];
		const objects = objectsOf(beatmap, level.info.beatsPerMinute);
		const isLeft = (use: PatternUse) => {
			const inserted = unpackObjects(use.objects);
			const missing = notIn(inserted, objects).length;
			return inserted.length - missing >= Math.max(1, inserted.length * patternShareNeeded);
		};
		return uses.filter(isLeft).map(({ pattern }) => pattern);
	});
	return [...new Set(ids)];
}

/** For a level that is just as the generator wrote it. */
export function recordGenerated(level: Level): Level {
	const difficulties = level.difficulties.map((difficulty) => {
		const { beatmap } = difficulty;
		const record = objectsOf(beatmap, level.info.beatsPerMinute);
		return { ...difficulty, beatmap: withRecord(beatmap, record) };
	});
	return { ...level, difficulties };
}

/** Generated by AutoChart's mod, which keeps no record: nobody can tell what was edited since. */
function lacksRecords(level: Level): boolean {
	const hasRecord = ({ beatmap }: Difficulty) => recordOf(beatmap) !== undefined;
	return seedOf(level) !== undefined && !level.difficulties.some(hasRecord);
}

/** Makes sure that edits from now on can be told from what the generator wrote. */
export function recordIfGenerated(level: Level): Level {
	if (lacksRecords(level)) {
		return recordGenerated(level);
	}
	return level;
}

/** The objects that are not in the record, each of whose entries stands for one of them. */
function notIn(objects: GeneratedObject[], record: GeneratedObject[]): GeneratedObject[] {
	const momentsOf = new Map<number, number[]>();
	for (const { milliseconds, shape } of record) {
		const moments = momentsOf.get(shape) || [];
		moments.push(milliseconds);
		momentsOf.set(shape, moments);
	}
	momentsOf.forEach((moments) => moments.sort((first, second) => first - second));
	const nextOf = new Map<number, number>();
	const inOrder = [...objects].sort((first, second) => first.milliseconds - second.milliseconds);
	return inOrder.filter(({ milliseconds, shape }) => {
		const moments = momentsOf.get(shape) || [];
		let next = nextOf.get(shape) || 0;
		while (moments[next] < milliseconds - toleranceMilliseconds) {
			next += 1;
		}
		const isFound = moments[next] <= milliseconds + toleranceMilliseconds;
		nextOf.set(shape, next + Number(isFound));
		return !isFound;
	});
}

/**
 * Who made the object, if not the user by hand: `generated` also for what the generator wrote into this
 * difficulty and nobody changed.
 */
export function sourceOf(
	beatmap: Beatmap,
	beatsPerMinute: number,
	object: Partial<Beatmap>
): ObjectSource | undefined {
	const empty = { notes: [], bombs: [], walls: [], bpmEvents: beatmap.bpmEvents };
	const objects = objectsOf({ ...beatmap, ...empty, ...object }, beatsPerMinute);
	const written = [
		...(recordOf(beatmap) || []),
		...(entriesOf(beatmap, sourceKeys.generated) || [])
	];
	if (objects.length > 0 && notIn(objects, written).length === 0) {
		return 'generated';
	}
	const borrowed = entriesOf(beatmap, sourceKeys.borrowed) || [];
	if (objects.length > 0 && notIn(objects, borrowed).length === 0) {
		return 'borrowed';
	}
	return undefined;
}

/** `edits` counts an object that was changed once. `size` leaves out what somebody else made. */
function editsOf(beatmap: Beatmap, beatsPerMinute: number) {
	const objects = objectsOf(beatmap, beatsPerMinute);
	const record = recordOf(beatmap) || [];
	const changed = notIn(objects, record);
	const notGenerated = notIn(changed, entriesOf(beatmap, sourceKeys.generated) || []);
	const byHand = notIn(notGenerated, entriesOf(beatmap, sourceKeys.borrowed) || []);
	const own = objects.length - (notGenerated.length - byHand.length);
	const untouched = objects.length - changed.length;
	const inserted = changed.length - notGenerated.length;
	return {
		edits: Math.max(own - inserted, record.length) - untouched,
		size: Math.max(own, record.length)
	};
}

/** The share of all notes, bombs and walls that a person placed, changed or removed, from 0 to 1. */
export function handmadeShare(level: Level): number {
	if (lacksRecords(level)) {
		return 0;
	}
	let [edits, size] = [0, 0];
	for (const { beatmap } of level.difficulties) {
		const counted = editsOf(beatmap, level.info.beatsPerMinute);
		edits += counted.edits;
		size += counted.size;
	}
	if (size === 0) {
		return 1;
	}
	return edits / size;
}

/** Whether the level carries the label for generated levels. */
export function isAiGenerated(level: Level): boolean {
	return handmadeShare(level) < handmadeShareNeeded;
}

/** The notes, bombs and walls of each difficulty. */
export function chartsOf(level: Level): GeneratedObject[][] {
	return level.difficulties.map(({ beatmap }) => objectsOf(beatmap, level.info.beatsPerMinute));
}

/** `edits` counts an object that was changed once. */
function differencesFrom(objects: GeneratedObject[], source: GeneratedObject[]) {
	const untouched = objects.length - notIn(objects, source).length;
	const size = Math.max(objects.length, source.length);
	return { edits: size - untouched, size };
}

/** Compared with the source that is closest to the chart. */
function editsAgainst(objects: GeneratedObject[], sources: GeneratedObject[][]) {
	const counted = sources.map((source) => differencesFrom(objects, source));
	counted.sort((first, second) => first.edits - second.edits);
	return counted[0] || differencesFrom(objects, []);
}

/** The share of all objects that differ from what the charts were copied from, from 0 to 1. */
export function changedShare(charts: GeneratedObject[][], sources: GeneratedObject[][]): number {
	let [edits, size] = [0, 0];
	for (const objects of charts) {
		const counted = editsAgainst(objects, sources);
		edits += counted.edits;
		size += counted.size;
	}
	if (size === 0) {
		return 1;
	}
	return edits / size;
}
