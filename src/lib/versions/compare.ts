/**
 * What was added, removed and changed between two states of a level. Objects are matched by their moment in
 * the song, so that another beat grid alone is not a change of every object.
 */
import { listNames, listOf, type ListName } from '#lib/editor/operations.ts';
import type { Member } from '#lib/elements/model.ts';
import {
	TempoMap,
	type Difficulty,
	type Level,
	type LevelInfo,
	type LevelObject
} from '#lib/level/index.ts';
import { keyOf, labelOf } from '#lib/preview/levelChoice.ts';
import { stableText } from './stableText';

export const listLabels: Record<ListName, string> = {
	notes: 'Notes',
	bombs: 'Bombs',
	walls: 'Walls',
	arcs: 'Arcs',
	chains: 'Chains',
	basicEvents: 'Light events',
	boostEvents: 'Color boosts',
	rotationEvents: 'Lane turns',
	colorGroups: 'Color groups',
	rotationGroups: 'Rotation groups',
	translationGroups: 'Movement groups',
	jumpSpeedEvents: 'Jump speed changes'
};

export interface ChangedObject {
	before: LevelObject;
	after: LevelObject;
}

export interface Changes<Item, Pair> {
	added: Item[];
	removed: Item[];
	changed: Pair[];
}

export interface ListChanges extends Changes<LevelObject, ChangedObject> {
	list: ListName;
}

export interface DifficultyChanges {
	/** As of `keyOf`. */
	key: string;
	label: string;
	status: 'added' | 'removed' | 'kept';
	lists: ListChanges[];
	/** Everything that is not an object of a list, in words. */
	notes: string[];
}

export interface LevelChanges {
	details: string[];
	difficulties: DifficultyChanges[];
}

interface Placed {
	object: LevelObject;
	/** Everything about the object. */
	exact: string;
	/** Where it is. */
	place: string;
	/** When it is and whose, for objects that were moved. */
	moment: string;
}

type Timed = LevelObject & {
	tailBeat?: number;
	duration?: number;
	x?: number;
	y?: number;
	color?: number;
	type?: number;
	group?: number;
};

/** Two places of a list this close are the same moment. */
function hundredths(seconds: number): number {
	return Math.round(seconds * 100);
}

function placed(object: Timed, tempo: TempoMap): Placed {
	const at = (beat: number) => hundredths(tempo.seconds(beat));
	const content: Record<string, unknown> = { ...object, beat: at(object.beat) };
	if (object.tailBeat !== undefined) {
		content.tailBeat = at(object.tailBeat);
	}
	if (object.duration !== undefined) {
		content.duration = at(object.beat + object.duration) - at(object.beat);
	}
	const { x, y, color, type, group } = object;
	return {
		object,
		exact: stableText(content),
		place: stableText([content.beat, x, y, type, group]),
		moment: stableText([content.beat, color, type, group])
	};
}

function queuedBy(items: Placed[], keyName: keyof Omit<Placed, 'object'>): Map<string, Placed[]> {
	const queues = new Map<string, Placed[]>();
	for (const item of items) {
		const queue = queues.get(item[keyName]) || [];
		queue.push(item);
		queues.set(item[keyName], queue);
	}
	return queues;
}

/** Each of `before` stands for at most one of `after`. */
function pairUp(before: Placed[], after: Placed[], keyName: keyof Omit<Placed, 'object'>) {
	const queues = queuedBy(before, keyName);
	const pairs: ChangedObject[] = [];
	const paired = new Set<Placed>();
	const afterLeft = after.filter((item) => {
		const match = queues.get(item[keyName])?.shift();
		if (match === undefined) {
			return true;
		}
		paired.add(match);
		pairs.push({ before: match.object, after: item.object });
		return false;
	});
	return { pairs, before: before.filter((item) => !paired.has(item)), after: afterLeft };
}

export function compareObjects(
	before: Placed[],
	after: Placed[]
): Changes<LevelObject, ChangedObject> {
	const same = pairUp(before, after, 'exact');
	const inPlace = pairUp(same.before, same.after, 'place');
	const moved = pairUp(inPlace.before, inPlace.after, 'moment');
	return {
		added: moved.after.map(({ object }) => object),
		removed: moved.before.map(({ object }) => object),
		changed: [...inPlace.pairs, ...moved.pairs]
	};
}

function hasChanges({ added, removed, changed }: Changes<unknown, unknown>): boolean {
	return added.length + removed.length + changed.length > 0;
}

/** Such as "12 added, 3 removed". */
export function countText({ added, removed, changed }: Changes<unknown, unknown>): string {
	const parts: [number, string][] = [
		[added.length, 'added'],
		[removed.length, 'removed'],
		[changed.length, 'changed']
	];
	const shown = parts.filter(([count]) => count > 0);
	return shown.map(([count, word]) => `${count.toLocaleString('en')} ${word}`).join(', ');
}

function placedList(level: Level, difficulty: Difficulty | undefined, list: ListName): Placed[] {
	if (difficulty === undefined) {
		return [];
	}
	const { beatmap } = difficulty;
	const tempo = new TempoMap(level.info.beatsPerMinute, beatmap.bpmEvents);
	return listOf(beatmap, list).map((object) => placed(object, tempo));
}

interface Thing {
	id: string;
	cues?: LevelObject[];
	members?: Member[];
}

/** Light elements and their groups have ids of their own. */
function compareThings(before: Thing[], after: Thing[]): Changes<Thing, Thing> {
	const known = new Map(before.map((thing) => [thing.id, thing]));
	const present = new Set(after.map((thing) => thing.id));
	const isChanged = (thing: Thing) => {
		const old = known.get(thing.id);
		return old !== undefined && stableText(old) !== stableText(thing);
	};
	return {
		added: after.filter((thing) => !known.has(thing.id)),
		removed: before.filter((thing) => !present.has(thing.id)),
		changed: after.filter(isChanged)
	};
}

function thingsOf(difficulty: Difficulty): Thing[] {
	const show = difficulty.elements;
	if (show === undefined) {
		return [];
	}
	return [...show.elements, ...show.groups];
}

function settingNotes(before: Difficulty, after: Difficulty): string[] {
	const notes: string[] = [];
	const settings = [
		['noteJumpSpeed', 'Note jump speed'],
		['noteJumpOffset', 'Jump offset']
	] as const;
	for (const [name, label] of settings) {
		if (before[name] !== after[name]) {
			notes.push(`${label}: ${before[name]} → ${after[name]}`);
		}
	}
	const things = compareThings(thingsOf(before), thingsOf(after));
	if (hasChanges(things)) {
		notes.push(`Light elements: ${countText(things)}`);
		return notes;
	}
	if (stableText(before.elements) !== stableText(after.elements)) {
		notes.push('Light show changed');
	}
	return notes;
}

interface Side {
	level: Level;
	difficulty: Difficulty | undefined;
}

function statusOf(before: Side, after: Side): DifficultyChanges['status'] {
	if (before.difficulty === undefined) {
		return 'added';
	}
	if (after.difficulty === undefined) {
		return 'removed';
	}
	return 'kept';
}

function difficultyChanges(before: Side, after: Side): DifficultyChanges {
	const either = (after.difficulty || before.difficulty) as Difficulty;
	const lists = listNames
		.map((list) => ({
			list,
			...compareObjects(
				placedList(before.level, before.difficulty, list),
				placedList(after.level, after.difficulty, list)
			)
		}))
		.filter(hasChanges);
	let notes: string[] = [];
	if (before.difficulty !== undefined && after.difficulty !== undefined) {
		notes = settingNotes(before.difficulty, after.difficulty);
	}
	const status = statusOf(before, after);
	return { key: keyOf(either), label: labelOf(either), status, lists, notes };
}

const textDetails = [
	['songName', 'Song name'],
	['songSubName', 'Subtitle'],
	['songAuthorName', 'Artist'],
	['levelAuthorName', 'Mapper'],
	['environmentName', 'Stage']
] as const;

/** Named above, or not a part of a version. */
const otherwiseTold = new Set<string>([
	...textDetails.map(([name]) => name),
	'beatsPerMinute',
	'songFileName',
	'coverFileName'
]);

function remaining(info: LevelInfo): string {
	return stableText(Object.entries(info).filter(([name]) => !otherwiseTold.has(name)));
}

function detailNotes(before: LevelInfo, after: LevelInfo): string[] {
	const notes: string[] = [];
	for (const [name, label] of textDetails) {
		if (before[name] !== after[name]) {
			notes.push(`${label}: “${before[name]}” → “${after[name]}”`);
		}
	}
	if (before.beatsPerMinute !== after.beatsPerMinute) {
		notes.push(`Tempo: ${before.beatsPerMinute} → ${after.beatsPerMinute} BPM`);
	}
	if (remaining(before) !== remaining(after)) {
		notes.push('Other level details changed');
	}
	return notes;
}

/** What happened from `before` to `after`. */
export function compareLevels(before: Level, after: Level): LevelChanges {
	const keys = new Set([...after.difficulties, ...before.difficulties].map(keyOf));
	const difficulties = [...keys].map((key) => {
		const find = (level: Level) => level.difficulties.find((other) => keyOf(other) === key);
		return difficultyChanges(
			{ level: before, difficulty: find(before) },
			{ level: after, difficulty: find(after) }
		);
	});
	const isDifferent = ({ status, lists, notes }: DifficultyChanges) =>
		status !== 'kept' || lists.length + notes.length > 0;
	return {
		details: detailNotes(before.info, after.info),
		difficulties: difficulties.filter(isDifferent)
	};
}
