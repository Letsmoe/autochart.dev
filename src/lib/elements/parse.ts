/** Reading an untrusted show. Whatever has no meaning is refused, and unknown fields are left out. */
import { LevelError } from '#lib/level/errors.ts';
import { isObject, type JsonObject } from '#lib/level/json.ts';
import { isLocalPath } from '#lib/level/personal.ts';
import { isEasing, type EasingName } from './easings';
import { channelRange, channelsOf, plainArrangement, plainChannel, stillMotion } from './kinds';
import {
	arrangementTypes,
	axes,
	copyCount,
	cueTargetNames,
	effectTypes,
	elementKinds,
	elementsVersion,
	findPlaces,
	isNamedPath,
	isPiece,
	lightEventTypes,
	looks,
	memberId,
	memberOrders,
	mirrorTypes,
	motionTypes,
	namedColors,
	numberTargets,
	showLimits,
	stageTargets,
	tripleTargets,
	type AnyPath,
	type Arrangement,
	type Channel,
	type Cue,
	type CueTargets,
	type CueTiming,
	type ElementGroup,
	type ElementShow,
	type LightDriver,
	type LightElement,
	type Member,
	type Motion,
	type NamedPath,
	type StageCue,
	type Thing,
	type Triple
} from './model';

const ownColorPattern = /^#[0-9a-f]{6}$/i;
const channelColors = [...namedColors, 'light'];
const targetNames: readonly string[] = cueTargetNames;

type ValueKind = 'number' | 'triple' | 'color';

const targetKinds = new Map<string, ValueKind>([
	...[...numberTargets, ...stageTargets].map((name) => [name, 'number'] as const),
	...tripleTargets.map((name) => [name, 'triple'] as const),
	['color', 'color']
]);
const neverNegative = ['brightness', 'glow'];

/** What a path holds, so that a cue that names it can be checked. */
interface PathShape {
	kind: ValueKind;
	/** Colours in a point that lists one for each channel; 0 if none does. */
	colors: number;
	lowest: number;
}

/** What every part of a show needs to know about the whole. */
interface Context {
	paths: Map<string, PathShape>;
	ids: Set<string>;
}

/** Reads the fields of one element or group, or of the stage, and names it in errors. */
class ThingReader {
	constructor(private readonly place: string) {}

	refuse(problem: string): never {
		throw new LevelError(`${this.place} ${problem}.`);
	}

	object(value: unknown, name: string): JsonObject {
		if (!isObject(value)) {
			this.refuse(`has no ${name}`);
		}
		return value;
	}

	list(value: unknown, name: string): unknown[] {
		if (!Array.isArray(value)) {
			this.refuse(`needs a list of ${name}`);
		}
		return value;
	}

	number(value: unknown, name: string): number {
		if (typeof value !== 'number' || !Number.isFinite(value)) {
			this.refuse(`needs a number as its ${name}`);
		}
		return value;
	}

	inRange(value: unknown, name: string, min: number, max = Infinity): number {
		const number = this.number(value, name);
		if (number < min || number > max) {
			this.refuse(`has a ${name} that is out of range`);
		}
		return number;
	}

	whole(value: unknown, name: string, min: number, max = Number.MAX_SAFE_INTEGER): number {
		const number = this.inRange(value, name, min, max);
		if (!Number.isInteger(number)) {
			this.refuse(`needs a whole number as its ${name}`);
		}
		return number;
	}

	triple(value: unknown, name: string): Triple {
		if (!Array.isArray(value) || value.length !== 3) {
			this.refuse(`needs three numbers as its ${name}`);
		}
		return [this.number(value[0], name), this.number(value[1], name), this.number(value[2], name)];
	}

	oneOf<Choice extends string>(value: unknown, name: string, choices: readonly Choice[]): Choice {
		if (!choices.includes(value as Choice)) {
			this.refuse(`has an unknown ${name}`);
		}
		return value as Choice;
	}

	text(value: unknown, name: string): string {
		if (typeof value !== 'string' || value === '') {
			this.refuse(`needs a ${name}`);
		}
		if (isLocalPath(value)) {
			this.refuse(`has the address of a file as its ${name}`);
		}
		return value;
	}

	name(value: unknown, what: string): string {
		if (typeof value !== 'string' || value.length === 0 || value.length > showLimits.idLength) {
			this.refuse(`needs ${what} of 1 to ${showLimits.idLength} characters`);
		}
		if (isLocalPath(value)) {
			this.refuse(`has the address of a file as ${what}`);
		}
		return value;
	}
}

function readColor(
	reader: ThingReader,
	value: unknown,
	choices = namedColors as readonly string[]
) {
	if (typeof value === 'string' && ownColorPattern.test(value)) {
		return value.toLowerCase();
	}
	return reader.oneOf(value, 'colour', choices);
}

function readColors(reader: ThingReader, value: unknown): string | string[] {
	if (Array.isArray(value) && value.length > 0) {
		return value.map((color) => readColor(reader, color));
	}
	return readColor(reader, value);
}

/** An easing, `"spline"`, both or neither, after the numbers of a point. */
function readWay(reader: ThingReader, words: unknown[]): string[] {
	const easing = words.filter((word) => word !== 'spline' && word !== 'linear');
	if (easing.length > 1 || !easing.every(isEasing)) {
		reader.refuse('has a path with an unknown easing');
	}
	if (words.includes('spline')) {
		return [...easing, 'spline'];
	}
	return easing;
}

/** Entries of a point before the words that say how to get there. */
const pointWidths: Record<ValueKind, number> = { number: 2, triple: 4, color: 2 };

function kindOfPoint(reader: ThingReader, point: unknown[]): ValueKind {
	if (typeof point[1] !== 'number') {
		return 'color';
	}
	const numbers = point.filter((part) => typeof part === 'number').length;
	if (numbers === pointWidths.number) {
		return 'number';
	}
	if (numbers !== pointWidths.triple) {
		reader.refuse('has a point with neither one nor three numbers after its time');
	}
	return 'triple';
}

function readPoint(reader: ThingReader, value: unknown, kind: ValueKind): unknown[] {
	const point = reader.list(value, 'points');
	const width = pointWidths[kind];
	const way = readWay(reader, point.slice(width));
	const time = reader.number(point[0], 'time of a point');
	if (kind === 'color') {
		return [time, readColors(reader, point[1]), ...way];
	}
	return [time, ...point.slice(1, width).map((part) => reader.number(part, 'point')), ...way];
}

function readPath(reader: ThingReader, value: unknown): { path: AnyPath; shape: PathShape } {
	const list = reader.list(value, 'points');
	if (list.length === 0) {
		reader.refuse('has a path without points');
	}
	const kind = kindOfPoint(reader, reader.list(list[0], 'points'));
	const points = list.map((point) => readPoint(reader, point, kind));
	if (points.some((point, index) => index > 0 && Number(point[0]) < Number(points[index - 1][0]))) {
		reader.refuse('has a path that goes back in time');
	}
	return { path: points as AnyPath, shape: shapeOfPath(reader, points, kind) };
}

function shapeOfPath(reader: ThingReader, points: unknown[][], kind: ValueKind): PathShape {
	if (kind !== 'color') {
		const lowest = points.reduce((least, point) => Math.min(least, Number(point[1])), Infinity);
		return { kind, colors: 0, lowest };
	}
	const [colors, ...others] = new Set(points.map((point) => colorsIn(point[1])));
	if (others.length > 0) {
		reader.refuse('has a path with colours for different channels');
	}
	return { kind, colors, lowest: 0 };
}

/** 0 for a single one, which counts for every channel. */
function colorsIn(value: unknown): number {
	if (Array.isArray(value)) {
		return value.length;
	}
	return 0;
}

/** Whether a path or a list of colours suits what a cue changes. */
function checkValue(reader: ThingReader, name: string, shape: PathShape, channels: number): void {
	if (shape.kind !== targetKinds.get(name)) {
		reader.refuse(`has a path that does not fit its ${name}`);
	}
	if (shape.colors > 0 && shape.colors !== channels) {
		reader.refuse(`needs ${channels} colours in a cue, or a single one`);
	}
	if (neverNegative.includes(name) && shape.lowest < 0) {
		reader.refuse(`has a ${name} below 0`);
	}
}

/** `channels` is 0 where colours for single channels make no sense. */
function readTarget(
	reader: ThingReader,
	name: string,
	value: unknown,
	channels: number,
	{ paths }: Context
): unknown {
	if (isNamedPath(value)) {
		const shape = paths.get(value.path);
		if (shape === undefined) {
			reader.refuse('names a path that does not exist');
		}
		checkValue(reader, name, shape, channels);
		return { path: value.path } satisfies NamedPath;
	}
	if (Array.isArray(value) && Array.isArray(value[0])) {
		const { path, shape } = readPath(reader, value);
		checkValue(reader, name, shape, channels);
		return path;
	}
	return readPlainTarget(reader, name, value, channels);
}

function readPlainTarget(
	reader: ThingReader,
	name: string,
	value: unknown,
	channels: number
): unknown {
	const kind = targetKinds.get(name);
	if (kind === 'triple') {
		return reader.triple(value, name);
	}
	if (neverNegative.includes(name)) {
		return reader.inRange(value, name, 0);
	}
	if (kind === 'number') {
		return reader.number(value, name);
	}
	const colors = readColors(reader, value);
	if (Array.isArray(colors)) {
		checkValue(reader, name, { kind: 'color', colors: colors.length, lowest: 0 }, channels);
	}
	return colors;
}

function readTiming(reader: ThingReader, source: JsonObject): CueTiming {
	const timing: CueTiming = { beat: reader.number(source.beat, 'beat of a cue') };
	if (source.duration !== undefined) {
		timing.duration = reader.inRange(source.duration, 'duration of a cue', 0);
	}
	if (source.repeat !== undefined && source.repeat !== 0) {
		timing.repeat = reader.whole(source.repeat, 'number of repeats', 0);
	}
	if (source.easing !== undefined && source.easing !== 'linear') {
		if (!isEasing(source.easing)) {
			reader.refuse('has an unknown easing');
		}
		timing.easing = source.easing satisfies EasingName;
	}
	return timing;
}

/** In the order of their beats, those of one beat as they came. */
function inOrder<Timed extends CueTiming>(cues: Timed[]): Timed[] {
	return cues.sort((first, second) => first.beat - second.beat);
}

function readCue(
	reader: ThingReader,
	source: JsonObject,
	{ channels, isGroup }: { channels: number; isGroup: boolean },
	context: Context
): Cue {
	const cue: Cue = readTiming(reader, source);
	if (source.delay !== undefined && source.delay !== 0) {
		cue.delay = reader.number(source.delay, 'delay');
	}
	if (source.turn !== undefined) {
		cue.turn = reader.oneOf(source.turn, 'way to turn', ['short'] as const);
	}
	if (isGroup && source.each === true) {
		cue.each = true;
	}
	for (const name of Object.keys(source).filter((key) => targetNames.includes(key))) {
		const value = readTarget(reader, name, source[name], channels, context);
		Object.assign(cue, { [name]: value as CueTargets[keyof CueTargets] });
	}
	return cue;
}

type PlacedFields = Partial<
	Pick<ElementGroup, 'position' | 'rotation' | 'scale' | 'brightness' | 'glow'>
>;

/** The fields elements and groups share. A stage object keeps even what is usual, because it says something. */
function readPlaced(reader: ThingReader, source: JsonObject, keepsAll: boolean): PlacedFields {
	const placed: PlacedFields = {};
	const usual = { position: 0, rotation: 0, scale: 1 };
	for (const name of ['position', 'rotation', 'scale'] as const) {
		if (source[name] === undefined) {
			continue;
		}
		const value = reader.triple(source[name], name);
		if (keepsAll || value.some((part) => part !== usual[name])) {
			placed[name] = value;
		}
	}
	for (const name of ['brightness', 'glow'] as const) {
		if (source[name] === undefined) {
			continue;
		}
		const value = reader.inRange(source[name], name, 0);
		if (keepsAll || value !== 1) {
			placed[name] = value;
		}
	}
	return placed;
}

function readCues(
	reader: ThingReader,
	value: unknown,
	owner: { channels: number; isGroup: boolean },
	context: Context
): { cues?: Cue[] } {
	if (value === undefined) {
		return {};
	}
	const cues = reader
		.list(value, 'cues')
		.map((cue) => readCue(reader, reader.object(cue, 'cue'), owner, context));
	if (cues.length === 0) {
		return {};
	}
	return { cues: inOrder(cues) };
}

function readMotion(reader: ThingReader, value: unknown): { motion?: Motion } {
	if (value === undefined) {
		return {};
	}
	const source = { ...stillMotion, ...reader.object(value, 'motion') };
	const type = reader.oneOf(source.type, 'motion', motionTypes);
	if (type === 'still') {
		return {};
	}
	const motion: Motion = {
		type,
		axis: reader.oneOf(source.axis, 'axis', axes),
		speed: reader.number(source.speed, 'motion speed'),
		amount: reader.number(source.amount, 'motion amount'),
		each: source.each !== false
	};
	return { motion };
}

function readArrangement(reader: ThingReader, value: unknown): { arrangement?: Arrangement } {
	if (value === undefined) {
		return {};
	}
	const source = { ...plainArrangement, ...reader.object(value, 'arrangement') };
	const type = reader.oneOf(source.type, 'arrangement', arrangementTypes);
	if (type === 'single') {
		return {};
	}
	const arrangement: Arrangement = {
		type,
		count: reader.whole(source.count, 'number of copies', 1),
		spacing: reader.triple(source.spacing, 'spacing'),
		twist: reader.number(source.twist, 'twist'),
		radius: reader.number(source.radius, 'radius'),
		degrees: reader.number(source.degrees, 'number of degrees')
	};
	return { arrangement };
}

function readDriver(reader: ThingReader, value: unknown): LightDriver {
	if (value === 'always') {
		return value;
	}
	const source = reader.object(value, 'light to follow');
	if (source.group !== undefined) {
		return { group: reader.whole(source.group, 'light group', 0, showLimits.group) };
	}
	return { event: reader.whole(source.event, 'light event', 0, lightEventTypes.length - 1) };
}

function readChannel(reader: ThingReader, value: unknown): Channel {
	const source = { ...plainChannel, ...reader.object(value, 'colour channel') };
	return {
		light: readDriver(reader, source.light),
		color: readColor(reader, source.color, channelColors),
		brightness: reader.inRange(source.brightness, 'brightness', 0),
		rest: reader.inRange(source.rest, 'rest brightness', 0, 1),
		effect: reader.oneOf(source.effect, 'effect', effectTypes),
		speed: reader.number(source.speed, 'effect speed'),
		offset: reader.inRange(source.offset, 'effect offset', 0, 1)
	};
}

function readChannels(
	reader: ThingReader,
	value: unknown,
	[fewest, most]: [number, number]
): Channel[] | undefined {
	if (value === undefined) {
		return undefined;
	}
	const list = reader.list(value, 'colour channels');
	if (list.length < fewest || list.length > most) {
		reader.refuse(`has ${list.length} colour channels, which its kind cannot have`);
	}
	return list.map((channel) => readChannel(reader, channel));
}

function newId(reader: ThingReader, value: unknown, { ids }: Context): string {
	const id = reader.name(value, 'an id');
	if (ids.has(id)) {
		reader.refuse(`has the id of another one, ${id}`);
	}
	ids.add(id);
	return id;
}

function readStageObject(reader: ThingReader, source: JsonObject, context: Context): LightElement {
	const element: LightElement = {
		id: newId(reader, source.id, context),
		kind: 'stageObject',
		...readPlaced(reader, source, true),
		find: reader.text(source.find, 'path to find')
	};
	if (source.where !== undefined && source.where !== 'whole') {
		element.where = reader.oneOf(source.where, 'place in the path', findPlaces);
	}
	if (source.duplicates !== undefined) {
		element.duplicates = reader.whole(source.duplicates, 'number of duplicates', 1);
	}
	if (source.relit === true) {
		element.relit = true;
	}
	if (source.color !== undefined) {
		element.color = readColor(reader, source.color);
	}
	return {
		...element,
		...readCues(reader, source.cues, { channels: 0, isGroup: false }, context)
	};
}

function readElement(value: unknown, index: number, context: Context): LightElement {
	const reader = new ThingReader(`Light element ${index + 1}`);
	const source = reader.object(value, 'content');
	const kind = reader.oneOf(source.kind, 'kind', elementKinds);
	if (kind === 'stageObject') {
		return readStageObject(reader, source, context);
	}
	const channels = readChannels(reader, source.channels, channelRange(kind));
	const { length: channelCount } = channelsOf({ id: '', kind, channels });
	const element: LightElement = {
		id: newId(reader, source.id, context),
		kind,
		...readPlaced(reader, source, false),
		...readArrangement(reader, source.arrangement),
		...readMotion(reader, source.motion)
	};
	if (kind === 'uploaded') {
		element.shape = reader.name(source.shape, 'the id of a shape');
	}
	if (isPiece(kind) && source.look !== undefined && source.look !== 'light') {
		element.look = reader.oneOf(source.look, 'look', looks);
	}
	if (source.mirror !== undefined && source.mirror !== 'none') {
		element.mirror = reader.oneOf(source.mirror, 'mirror', mirrorTypes);
	}
	if (channels !== undefined) {
		element.channels = channels;
	}
	return {
		...element,
		...readElementColor(reader, source.color, channelCount, context),
		...readCues(reader, source.cues, { channels: channelCount, isGroup: false }, context)
	};
}

function readElementColor(
	reader: ThingReader,
	value: unknown,
	channels: number,
	context: Context
): { color?: string | string[] } {
	if (value === undefined) {
		return {};
	}
	if (Array.isArray(value) && Array.isArray(value[0])) {
		reader.refuse('needs a colour, not a path');
	}
	return { color: readTarget(reader, 'color', value, channels, context) as string | string[] };
}

function readMember(reader: ThingReader, value: unknown, { ids }: Context): Member {
	let source: JsonObject = { id: value };
	if (isObject(value)) {
		source = value;
	}
	const { id } = source;
	if (typeof id !== 'string' || !ids.has(id)) {
		reader.refuse('holds something that does not stand above it');
	}
	const member: Member = { id };
	for (const name of ['from', 'to'] as const) {
		if (source[name] !== undefined) {
			member[name] = reader.number(source[name], 'beat of a member');
		}
	}
	if (member.from === undefined && member.to === undefined) {
		return id;
	}
	return member;
}

function readGroup(value: unknown, index: number, context: Context): ElementGroup {
	const reader = new ThingReader(`Group ${index + 1}`);
	const source = reader.object(value, 'content');
	const members = reader
		.list(source.members, 'members')
		.map((member) => readMember(reader, member, context));
	const group: ElementGroup = {
		// Only now, so that it cannot hold itself
		id: newId(reader, source.id, context),
		members,
		...readPlaced(reader, source, false),
		...readMotion(reader, source.motion),
		...readCues(reader, source.cues, { channels: 0, isGroup: true }, context)
	};
	if (source.pivot !== undefined) {
		group.pivot = reader.triple(source.pivot, 'pivot');
	}
	if (source.color !== undefined) {
		group.color = readColor(reader, source.color);
	}
	if (source.order !== undefined && source.order !== 'listed') {
		group.order = reader.oneOf(source.order, 'order', memberOrders);
	}
	if (source.seed !== undefined && source.seed !== 0) {
		group.seed = reader.whole(source.seed, 'seed', 0, showLimits.seed);
	}
	return group;
}

function readStage(value: unknown, context: Context): StageCue[] {
	const reader = new ThingReader('The stage');
	if (value === undefined) {
		return [];
	}
	const { cues = [] } = reader.object(value, 'content');
	const read = (source: JsonObject): StageCue => {
		const cue: StageCue = readTiming(reader, source);
		for (const name of stageTargets.filter((target) => source[target] !== undefined)) {
			Object.assign(cue, { [name]: readTarget(reader, name, source[name], 0, context) });
		}
		return cue;
	};
	return inOrder(reader.list(cues, 'cues').map((cue) => read(reader.object(cue, 'cue'))));
}

function readPaths(value: unknown): { paths: ElementShow['paths']; shapes: Context['paths'] } {
	const reader = new ThingReader('A named path of the light elements');
	const shapes: Context['paths'] = new Map();
	if (value === undefined) {
		return { paths: {}, shapes };
	}
	const paths = Object.entries(reader.object(value, 'content')).map(([name, points]) => {
		const { path, shape } = readPath(reader, points);
		shapes.set(reader.name(name, 'a name'), shape);
		return [name, path] as const;
	});
	return { paths: Object.fromEntries(paths), shapes };
}

function checkCopies(elements: LightElement[]): void {
	const copies = elements.reduce((sum, element) => sum + copyCount(element), 0);
	if (copies > showLimits.copies) {
		throw new LevelError(
			`A light show has at most ${showLimits.copies.toLocaleString('en')} elements, copies included.`
		);
	}
}

/** Counts from the outside in, so that groups in groups cannot take long. */
function checkMemberships(groups: ElementGroup[]): void {
	const above = new Map<string, number>();
	let total = 0;
	for (const { id, members } of groups.toReversed()) {
		const ofMember = (above.get(id) || 0) + 1;
		total += ofMember * members.length;
		if (total > showLimits.memberships) {
			throw new LevelError('The groups of a light show hold too many others.');
		}
		for (const member of members) {
			above.set(memberId(member), (above.get(memberId(member)) || 0) + ofMember);
		}
	}
}

/** Throws LevelError for a file whose content has no meaning or is too much. */
export function parseShow(value: unknown): ElementShow {
	if (!isObject(value) || value.version !== elementsVersion || !Array.isArray(value.elements)) {
		throw new LevelError('The light elements of this level are in an unknown format.');
	}
	const { paths, shapes } = readPaths(value.paths);
	const context: Context = { paths: shapes, ids: new Set() };
	const elements = value.elements.map((element, index) => readElement(element, index, context));
	checkCopies(elements);
	const reader = new ThingReader('The light show');
	const { groups: groupList = [] } = value;
	const groups = reader
		.list(groupList, 'groups')
		.map((group, index) => readGroup(group, index, context));
	checkMemberships(groups);
	return { elements, groups, paths, stage: readStage(value.stage, context) };
}

/**
 * Checks some elements and groups of a show whose others are known to be right, which is faster than reading all
 * of it. Throws LevelError.
 */
export function checkThings(show: ElementShow, changed: ReadonlySet<Thing>): void {
	const { shapes } = readPaths(show.paths);
	const context: Context = { paths: shapes, ids: new Set() };
	const check = (thing: Thing, read: () => void) => {
		if (!changed.has(thing)) {
			context.ids.add(thing.id);
			return;
		}
		read();
	};
	show.elements.forEach((element, index) =>
		check(element, () => readElement(writtenThing(element), index, context))
	);
	checkCopies(show.elements);
	show.groups.forEach((group, index) =>
		check(group, () => readGroup(writtenThing(group), index, context))
	);
	checkMemberships(show.groups);
	readStage({ cues: show.stage }, context);
}

const nestedDefaults = {
	motion: stillMotion,
	arrangement: plainArrangement
} as const;

function withoutUsual<Whole extends object>(value: Whole, usual: Whole): Partial<Whole> {
	const kept = Object.entries(value).filter(
		([name, part]) => JSON.stringify(part) !== JSON.stringify(usual[name as keyof Whole])
	);
	return Object.fromEntries(kept) as Partial<Whole>;
}

function writtenThing(thing: Thing): JsonObject {
	const written: JsonObject = { ...thing };
	for (const [name, usual] of Object.entries(nestedDefaults)) {
		if (isObject(written[name])) {
			written[name] = withoutUsual(written[name], usual as unknown as JsonObject);
		}
	}
	if (Array.isArray(written.channels)) {
		written.channels = written.channels.map((channel: Channel) =>
			withoutUsual(channel, plainChannel)
		);
	}
	return written;
}

/** As in the file, which leaves out whatever has its default. */
export function writtenShow({ elements, groups, paths, stage }: ElementShow): JsonObject {
	const written: JsonObject = {
		version: elementsVersion,
		elements: elements.map(writtenThing)
	};
	if (groups.length > 0) {
		written.groups = groups.map(writtenThing);
	}
	if (Object.keys(paths).length > 0) {
		written.paths = paths;
	}
	if (stage.length > 0) {
		written.stage = { cues: stage };
	}
	return written;
}
