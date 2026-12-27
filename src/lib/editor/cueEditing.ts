/** Changes to a light element or a group at a moment of the song, and to its cues. */
import { inOrder } from '#lib/elements/choreographies.ts';
import { endOf } from '#lib/elements/cueTiming.ts';
import { channelsOf, plainArrangement } from '#lib/elements/kinds.ts';
import {
	arrangementTargets,
	isGroup,
	isPath,
	pointsOf,
	type Arrangement,
	type ColorPoint,
	type ColorValue,
	type Cue,
	type ElementShow,
	type LightElement,
	type NumberValue,
	type StageCue,
	type Thing,
	type Triple,
	type TripleValue
} from '#lib/elements/model.ts';
import { changedColors, changedNumbers, changedTriples, lastNumber } from '#lib/elements/values.ts';
import {
	colorList,
	shownNames,
	shownValues,
	type ShownName,
	type ShownValues
} from './shownValues';

export type AnyCue = Cue | StageCue;
type AnyShown = ShownValues[ShownName];

const usualDuration = 2;
const usualFade = 0.5;
const usualEasing = 'inOutSine';
/** What the way from beats to seconds and back may lose. */
export const beatTolerance = 1e-4;

function isSame(first: unknown, second: unknown): boolean {
	return JSON.stringify(first) === JSON.stringify(second);
}

function rounded(value: number): number {
	return Number(value.toFixed(3));
}

/** Light cannot be less than none; everything else goes both ways. */
function possible(name: ShownName, value: number): number {
	if (name === 'brightness' || name === 'glow') {
		return Math.max(0, rounded(value));
	}
	return rounded(value);
}

/** One colour if all channels have the same, as a mapper would write it. */
function plainColor(colors: string[]): string | string[] {
	if (colors.every((color) => color === colors[0])) {
		return colors[0];
	}
	return colors;
}

/** A path only changes where it ends. */
function recolored(value: ColorValue, colors: string[], paths: ElementShow['paths']): ColorValue {
	const color = plainColor(colors);
	if (!isPath(value)) {
		return color;
	}
	const points = pointsOf(value, paths) as ColorPoint[];
	return points.map((point, index): ColorPoint => {
		if (index < points.length - 1) {
			return point;
		}
		const [time, , ...way] = point;
		return [time, color, ...way];
	});
}

/**
 * Where a cue has to go so that the thing looks as wanted now. One that is still under way is moved by the
 * difference to what is shown, and a path is moved as a whole.
 */
function corrected(
	name: ShownName,
	target: unknown,
	[shown, wanted]: [AnyShown, AnyShown],
	paths: ElementShow['paths']
): unknown {
	if (name === 'color') {
		return recolored(target as ColorValue, wanted as string[], paths);
	}
	if (typeof wanted === 'number') {
		const by = wanted - (shown as number);
		return changedNumbers(target as NumberValue, paths, (value) => possible(name, value + by));
	}
	const by = (wanted as Triple).map((value, axis) => value - (shown as Triple)[axis]);
	return changedTriples(
		target as TripleValue,
		paths,
		(place) => place.map((value, axis) => rounded(value + by[axis])) as Triple
	);
}

function withRestColors(thing: Thing, colors: string[]): Thing {
	if (isGroup(thing)) {
		return { ...thing, color: colors[0] };
	}
	if (thing.channels === undefined) {
		return { ...thing, color: plainColor(colors) };
	}
	const element = { ...thing };
	delete element.color;
	const channels = channelsOf(thing).map((channel, index) => {
		if (channel.color === colors[index]) {
			return channel;
		}
		return { ...channel, color: colors[index] };
	});
	return { ...element, channels };
}

/** The thing with another value before its first cue. */
export function withRest(thing: Thing, name: ShownName, value: AnyShown): Thing {
	if (name === 'color') {
		return withRestColors(thing, value as string[]);
	}
	if (!arrangementTargets.includes(name)) {
		return { ...thing, [name]: value };
	}
	const { arrangement = plainArrangement } = thing as LightElement;
	const changed: Arrangement = { ...arrangement, [name]: value };
	return { ...thing, arrangement: changed };
}

export function withCue(thing: Thing, old: Cue, next: Cue): Thing {
	const cues = (thing.cues || []).map((cue) => {
		if (cue === old) {
			return next;
		}
		return cue;
	});
	return { ...thing, cues: inOrder(cues) };
}

export function withNewCue(thing: Thing, cue: Cue): Thing {
	return { ...thing, cues: inOrder([...(thing.cues || []), cue]) };
}

/** What a thing looks like at a beat comes from its last cue about it, if there is one. */
export function rulingCue({ cues = [] }: Thing, beat: number, name: ShownName): Cue | undefined {
	return cues.findLast((cue) => cue.beat <= beat && cue[name] !== undefined && cue.each !== true);
}

/** Whether the thing is still on the way to the cue's values, or has just reached them. */
export function isUnderWay(cue: Cue, thing: Thing, beat: number, show: ElementShow): boolean {
	return cue.beat <= beat && beat <= endOf(cue, thing, show) + 2 * beatTolerance;
}

export interface Edited {
	thing: Thing;
	/** The chosen cue as it is now. */
	chosen: Cue | undefined;
}

/** The cue as it has to be for the thing to look as wanted. */
function correctedCue(
	cue: Cue,
	name: ShownName,
	values: [AnyShown, AnyShown],
	paths: ElementShow['paths']
): Cue {
	const target = cue[name];
	if (target !== undefined && cue.each !== true) {
		return { ...cue, [name]: corrected(name, target, values, paths) };
	}
	if (name === 'color') {
		return { ...cue, color: plainColor(values[1] as string[]) };
	}
	return { ...cue, [name]: values[1] };
}

/** Makes the thing look as wanted at a beat, by the chosen cue or by what rules it then. */
export function withShown(
	{ thing, chosen }: Edited,
	wanted: Partial<ShownValues>,
	beat: number,
	show: ElementShow
): Edited {
	const shown = shownValues(thing, beat, show);
	let edited: Edited = { thing, chosen };
	for (const name of shownNames) {
		const value = wanted[name];
		if (value === undefined || isSame(value, shown[name])) {
			continue;
		}
		const owner = edited.chosen || rulingCue(edited.thing, beat, name);
		if (owner === undefined) {
			edited = { ...edited, thing: withRest(edited.thing, name, value) };
			continue;
		}
		const next = correctedCue(owner, name, [shown[name], value], show.paths);
		edited = { thing: withCue(edited.thing, owner, next), chosen: edited.chosen && next };
	}
	return edited;
}

export interface ThingWithCue {
	thing: Thing;
	cue: Cue;
}

/**
 * A cue that arrives at a beat. It takes over what was changed there since `before`, which then keeps its own
 * values up to the cue.
 */
export function withArrival(
	thing: Thing,
	before: Thing,
	beat: number,
	show: ElementShow
): ThingWithCue {
	const shown = shownValues(thing, beat, show);
	const old = shownValues(before, beat, show);
	const changed = shownNames.filter((name) => !isSame(shown[name], old[name]));
	const earlier = (before.cues || []).filter(
		(cue) => cue.beat < beat && changed.some((name) => cue[name] !== undefined)
	);
	const free = Math.max(0, ...earlier.map((cue) => Math.min(beat, endOf(cue, before, show))));
	const duration = Math.min(usualDuration, beat - free);
	let cue: Cue = { beat: beat - duration, duration, easing: usualEasing };
	for (const name of changed) {
		cue = correctedCue(cue, name, [shown[name], shown[name]], show.paths);
	}
	return { thing: withNewCue(before, cue), cue };
}

/** Lights the thing up at a beat, or puts it out. One that lights up for the first time is dark before. */
export function withLightFrom(
	thing: Thing,
	beat: number,
	isLit: boolean,
	show: ElementShow
): ThingWithCue {
	const { cues = [], brightness = 1 } = thing;
	const cue: Cue = { beat, duration: usualFade, easing: usualEasing, brightness: 0 };
	if (!isLit) {
		return { thing: withNewCue(thing, cue), cue };
	}
	const levels = cues
		.filter((earlier) => earlier.beat < beat && earlier.brightness !== undefined)
		.map((earlier) => lastNumber(earlier.brightness as NumberValue, show.paths));
	cue.brightness = levels.findLast((level) => level > 0) || brightness || 1;
	const isFirst = !cues.some((earlier) => earlier.brightness !== undefined);
	if (isFirst) {
		return { thing: withNewCue({ ...thing, brightness: 0 }, cue), cue };
	}
	return { thing: withNewCue(thing, cue), cue };
}

/** Copies of the cues, `times` over, each run `every` beats after the one before. */
export function repeated<Timed extends { beat: number }>(
	cues: Timed[],
	every: number,
	times: number
): Timed[] {
	return Array.from({ length: times }, (_, run) =>
		cues.map((cue) => ({ ...cue, beat: cue.beat + every * (run + 1) }))
	).flat();
}

/** For a thing with other channels, the cue without its colours, and for an element without `each`. */
export function fittingCue(cue: Cue, thing: Thing, { paths }: ElementShow): Cue {
	const fitting = { ...cue };
	if (!isGroup(thing)) {
		delete fitting.each;
	}
	if (fitting.color === undefined) {
		return fitting;
	}
	let hasList = false;
	const channels = colorList(thing, '').length;
	changedColors(fitting.color, paths, (color) => {
		hasList ||= Array.isArray(color) && color.length !== channels;
		return color;
	});
	if (hasList) {
		delete fitting.color;
	}
	return fitting;
}

/** Turns can be told in several ways; this takes the one closest to how the thing stood before. */
export function nearestRotation(rotation: Triple, before: Triple): Triple {
	const [x, y, z] = rotation;
	const ways: Triple[] = [rotation, [180 - x, y + 180, z + 180]];
	const nearest = ways.map(
		(way) =>
			way.map(
				(degrees, axis) => degrees - 360 * Math.round((degrees - before[axis]) / 360)
			) as Triple
	);
	const distance = (way: Triple) =>
		way.reduce((sum, degrees, axis) => sum + Math.abs(degrees - before[axis]), 0);
	if (distance(nearest[1]) < distance(nearest[0]) - 1) {
		return nearest[1];
	}
	return nearest[0];
}
