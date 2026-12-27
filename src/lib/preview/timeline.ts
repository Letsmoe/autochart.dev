/** A difficulty's objects in seconds, converted once per list and reused until the list changes. */
import {
	TempoMap,
	type Arc,
	type Bomb,
	type BpmEvent,
	type Chain,
	type Note,
	type Wall
} from '#lib/level/index.ts';

export type Hand = 'left' | 'right';
export const hands: Hand[] = ['left', 'right'];

export interface TimedNote {
	seconds: number;
	hand: Hand;
	note: Note;
}

export interface TimedBomb {
	seconds: number;
	bomb: Bomb;
}

export interface TimedWall {
	seconds: number;
	endSeconds: number;
	wall: Wall;
}

export interface TimedArc {
	seconds: number;
	endSeconds: number;
	hand: Hand;
	arc: Arc;
}

export interface TimedChain {
	seconds: number;
	endSeconds: number;
	hand: Hand;
	chain: Chain;
}

export function handOf(color: number): Hand {
	if (color === 1) {
		return 'right';
	}
	return 'left';
}

const tempoMaps = new WeakMap<readonly BpmEvent[], Map<number, TempoMap>>();

/** The same map for the same tempo, so that it can key caches. */
export function tempoOf(beatsPerMinute: number, events: readonly BpmEvent[]): TempoMap {
	let known = tempoMaps.get(events);
	if (known === undefined) {
		known = new Map();
		tempoMaps.set(events, known);
	}
	let tempo = known.get(beatsPerMinute);
	if (tempo === undefined) {
		tempo = new TempoMap(beatsPerMinute, events);
		known.set(beatsPerMinute, tempo);
	}
	return tempo;
}

/**
 * A converted copy of a list in time order, kept as long as the list and the tempo stay. Both caches go by
 * identity: an edit has to give a new list, with new objects for the changed items.
 */
export function timedList<Item extends object, Timed extends { seconds: number }>(
	convert: (item: Item, tempo: TempoMap) => Timed
): (items: readonly Item[], tempo: TempoMap) => Timed[] {
	const lists = new WeakMap<readonly Item[], { tempo: TempoMap; timed: Timed[] }>();
	const single = new WeakMap<Item, { tempo: TempoMap; timed: Timed }>();
	const convertOnce = (item: Item, tempo: TempoMap): Timed => {
		const known = single.get(item);
		if (known !== undefined && known.tempo === tempo) {
			return known.timed;
		}
		const timed = convert(item, tempo);
		single.set(item, { tempo, timed });
		return timed;
	};
	return (items, tempo) => {
		const known = lists.get(items);
		if (known !== undefined && known.tempo === tempo) {
			return known.timed;
		}
		const timed = items.map((item) => convertOnce(item, tempo));
		timed.sort((first, second) => first.seconds - second.seconds);
		lists.set(items, { tempo, timed });
		return timed;
	};
}

export const timedNotes = timedList((note: Note, tempo) => ({
	seconds: tempo.seconds(note.beat),
	hand: handOf(note.color),
	note
}));

export const timedBombs = timedList((bomb: Bomb, tempo) => ({
	seconds: tempo.seconds(bomb.beat),
	bomb
}));

export const timedWalls = timedList((wall: Wall, tempo) => ({
	seconds: tempo.seconds(wall.beat),
	endSeconds: tempo.seconds(wall.beat + wall.duration),
	wall
}));

export const timedArcs = timedList((arc: Arc, tempo) => ({
	seconds: tempo.seconds(arc.beat),
	endSeconds: tempo.seconds(arc.tailBeat),
	hand: handOf(arc.color),
	arc
}));

export const timedChains = timedList((chain: Chain, tempo) => ({
	seconds: tempo.seconds(chain.beat),
	endSeconds: tempo.seconds(chain.tailBeat),
	hand: handOf(chain.color),
	chain
}));

/** How many entries of a list in time order have their time at or before the moment. */
export function countUntil<Item>(
	items: readonly Item[],
	moment: number,
	timeOf: (item: Item) => number
): number {
	let low = 0;
	let high = items.length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (timeOf(items[middle]) <= moment) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}
	return low;
}

/** The items of a list in time order that are later than `after` and not later than `until`. */
export function within<Item extends { seconds: number }>(
	items: readonly Item[],
	after: number,
	until: number
): Item[] {
	const secondsOf = (item: Item) => item.seconds;
	return items.slice(countUntil(items, after, secondsOf), countUntil(items, until, secondsOf));
}
