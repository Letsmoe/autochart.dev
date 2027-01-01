/** Saved patterns: what they hold, their limits, and the checks of the browser and the server. */
import type { ObjectSource } from '#lib/level/authorship.ts';
import type { Arc, Bomb, Chain, Note, Wall } from '#lib/level/model.ts';
import type { ModerationState } from './catalogue';

export const patternLimits = {
	nameLength: 40,
	tagCount: 3,
	tagLength: 20,
	objects: 200,
	beats: 64,
	patternsPerUser: 100
};

type Sourced<Item> = Omit<Item, 'unknown'> & { source?: ObjectSource };

/** Beats count from the pattern's first object. */
export interface PatternContent {
	notes: Sourced<Note>[];
	bombs: Sourced<Bomb>[];
	walls: Sourced<Wall>[];
	arcs: Sourced<Arc>[];
	chains: Sourced<Chain>[];
}

export type PatternList = keyof PatternContent;

export interface Pattern {
	id: string;
	name: string;
	tags: string[];
	content: PatternContent;
	isPublic: boolean;
	/** Taken over from what somebody else shared. */
	isAdopted: boolean;
	/** The id of that one, as far as it is known. */
	adoptedFrom?: string;
	moderation: ModerationState;
}

/** The id under which others may know the pattern. Those kept in the browser and the site's own have none. */
export function sharedIdOf({ id, isAdopted, adoptedFrom }: Pattern): string | undefined {
	if (adoptedFrom) return adoptedFrom;
	if (isAdopted || id.includes('-')) return undefined;
	return id;
}

/** A pattern as everyone sees it once it is shared. */
export interface SharedPattern {
	id: string;
	name: string;
	tags: string[];
	content: PatternContent;
	ownerId: string;
	ownerName: string;
}

export class PatternError extends Error {}

/** Lowest, highest, and whether it has to be a whole number. */
type Range = [number, number, boolean];

const beat: Range = [0, patternLimits.beats, false];
const column: Range = [0, 3, true];
const row: Range = [0, 2, true];
const color: Range = [0, 1, true];
const direction: Range = [0, 8, true];
const multiplier: Range = [0, 10, false];

const fields: Record<PatternList, Record<string, Range>> = {
	notes: { beat, x: column, y: row, color, direction, angleOffset: [-360, 360, false] },
	bombs: { beat, x: column, y: row },
	walls: {
		beat,
		duration: [0, patternLimits.beats, false],
		x: column,
		y: [0, 4, true],
		width: [1, 4, true],
		height: [1, 5, true]
	},
	arcs: {
		beat,
		color,
		x: column,
		y: row,
		direction,
		headMultiplier: multiplier,
		tailBeat: beat,
		tailX: column,
		tailY: row,
		tailDirection: direction,
		tailMultiplier: multiplier,
		midAnchor: [0, 2, true]
	},
	chains: {
		beat,
		color,
		x: column,
		y: row,
		direction,
		tailBeat: beat,
		tailX: column,
		tailY: row,
		slices: [1, 100, true],
		squish: [0.05, 10, false]
	}
};

export const patternLists = Object.keys(fields) as PatternList[];

const unreadable = 'This pattern cannot be saved.';

function isWithin(value: unknown, [lowest, highest, isWhole]: Range): boolean {
	if (typeof value !== 'number' || !(value >= lowest && value <= highest)) return false;
	return !isWhole || Number.isInteger(value);
}

/** Patterns go into any level, also into those without Mapping Extensions. */
const extendable = new Set([
	...['x', 'y', 'width', 'height', 'direction'],
	...['tailX', 'tailY', 'tailDirection']
]);

function refusalOf(name: string, value: unknown): string {
	if (typeof value === 'number' && extendable.has(name)) {
		return 'Patterns cannot hold what needs Mapping Extensions.';
	}
	return unreadable;
}

function parseObject(value: unknown, ranges: Record<string, Range>): object {
	if (typeof value !== 'object' || value === null) throw new PatternError(unreadable);
	const given = value as Record<string, unknown>;
	const entries = Object.entries(ranges).map(([name, range]) => {
		if (!isWithin(given[name], range)) throw new PatternError(refusalOf(name, given[name]));
		return [name, given[name]];
	});
	if (given.source === 'generated' || given.source === 'borrowed') {
		entries.push(['source', given.source]);
	}
	return Object.fromEntries(entries) as object;
}

export function objectCount(content: PatternContent): number {
	return patternLists.reduce((sum, name) => sum + content[name].length, 0);
}

/** Keeps only the known fields. Throws `PatternError`. */
export function parseContent(value: unknown): PatternContent {
	if (typeof value !== 'object' || value === null) throw new PatternError(unreadable);
	const given = value as Record<string, unknown>;
	const lists = patternLists.map((name) => {
		const items = given[name];
		if (!Array.isArray(items)) throw new PatternError(unreadable);
		if (items.length > patternLimits.objects) throw tooLarge();
		return [name, items.map((item) => parseObject(item, fields[name]))];
	});
	const content = Object.fromEntries(lists) as PatternContent;
	const count = objectCount(content);
	if (count === 0) throw new PatternError('A pattern needs notes, bombs or walls.');
	if (count > patternLimits.objects) throw tooLarge();
	return content;
}

function tooLarge(): PatternError {
	return new PatternError(`A pattern holds up to ${patternLimits.objects} objects.`);
}

export function parseName(value: unknown): string {
	if (typeof value === 'string') {
		const name = value.trim().replaceAll(/\s+/g, ' ');
		if (name.length >= 1 && name.length <= patternLimits.nameLength) return name;
	}
	throw new PatternError(`The name needs 1 to ${patternLimits.nameLength} characters.`);
}

export function parseTags(value: unknown): string[] {
	const { tagCount, tagLength } = patternLimits;
	const refusal = `Up to ${tagCount} tags of ${tagLength} characters each.`;
	if (!Array.isArray(value)) throw new PatternError(refusal);
	const entries = value
		.filter((tag) => typeof tag === 'string')
		.map((tag) => tag.trim().toLowerCase().replaceAll(/\s+/g, ' '))
		.filter(Boolean);
	const tags = [...new Set(entries)];
	const isTooLong = tags.some((tag) => tag.length > tagLength);
	if (tags.length > tagCount || isTooLong) throw new PatternError(refusal);
	return tags;
}

/** As a difficulty knows the object. */
export function withoutSource<Item extends { source?: ObjectSource }>(item: Item): Item {
	const bare = { ...item };
	delete bare.source;
	return bare;
}

/** As somebody else's: what its maker did by hand is not the taker's work. */
export function asBorrowed(content: PatternContent): PatternContent {
	const lists = patternLists.map((name) => [
		name,
		content[name].map((item) => ({ ...item, source: item.source || 'borrowed' }))
	]);
	return Object.fromEntries(lists) as PatternContent;
}

export function holdsBorrowed(content: PatternContent): boolean {
	return patternLists.some((name) => content[name].some((item) => item.source === 'borrowed'));
}
