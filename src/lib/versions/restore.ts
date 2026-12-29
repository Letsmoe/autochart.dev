/**
 * The level as it was in a version, made of the objects it has now wherever those are the same. Undo then works
 * as after any edit, and for those who edit the level too only what differs is changed.
 */
import { listNames } from '#lib/editor/operations.ts';
import type { ElementShow } from '#lib/elements/model.ts';
import type { Beatmap, Difficulty, Level, LevelInfo, LevelObject } from '#lib/level/index.ts';
import { keyOf } from '#lib/preview/levelChoice.ts';
import { stableText } from './stableText';

function isSameList<Item>(first: Item[], second: Item[]): boolean {
	return first.length === second.length && first.every((item, index) => item === second[index]);
}

function graftList<Item extends LevelObject>(current: Item[], old: Item[]): Item[] {
	const queues = new Map<string, Item[]>();
	for (const item of current) {
		const text = stableText(item);
		const queue = queues.get(text) || [];
		queue.push(item);
		queues.set(text, queue);
	}
	const result = old.map((item) => queues.get(stableText(item))?.shift() || item);
	if (isSameList(current, result)) {
		return current;
	}
	return result;
}

/** `current` if it says the same as `old`. */
function kept<Value>(current: Value, old: Value): Value {
	if (stableText(current) === stableText(old)) {
		return current;
	}
	return old;
}

/** The record of what the generator wrote comes back with the objects it is about. */
function graftBeatmap(current: Beatmap, old: Beatmap): Beatmap {
	const names = [...listNames, 'bpmEvents' as const];
	const lists = names.map((name) => [name, graftList<LevelObject>(current[name], old[name])]);
	const next = {
		...current,
		...Object.fromEntries(lists),
		unknown: kept(current.unknown, old.unknown)
	} as Beatmap;
	const isUnchanged = [...names, 'unknown' as const].every((name) => next[name] === current[name]);
	if (isUnchanged) {
		return current;
	}
	return next;
}

function settingsText({ beatmap, elements, fileName, ...settings }: Difficulty): string {
	void [beatmap, elements, fileName];
	return stableText(settings);
}

function graftDifficulty(
	current: Difficulty | undefined,
	old: Difficulty,
	elements: ElementShow | undefined
): Difficulty {
	if (current === undefined) {
		return withShow(old, elements);
	}
	const beatmap = graftBeatmap(current.beatmap, old.beatmap);
	const isUnchanged = beatmap === current.beatmap && elements === current.elements;
	if (isUnchanged && settingsText(current) === settingsText(old)) {
		return current;
	}
	return withShow({ ...current, ...old, fileName: current.fileName, beatmap }, elements);
}

function withShow(difficulty: Difficulty, elements: ElementShow | undefined): Difficulty {
	const next = { ...difficulty };
	delete next.elements;
	if (elements !== undefined) {
		next.elements = elements;
	}
	return next;
}

/** Difficulties that share a show go on sharing it. */
function showsFor(current: Level) {
	const known = new Map<string, ElementShow>();
	for (const { elements } of current.difficulties) {
		if (elements !== undefined) {
			known.set(stableText(elements), elements);
		}
	}
	return (old: ElementShow | undefined): ElementShow | undefined => {
		if (old === undefined) {
			return undefined;
		}
		const text = stableText(old);
		const show = known.get(text) || old;
		known.set(text, show);
		return show;
	};
}

/** The song and the cover stay those of the level as it is. */
function graftInfo(current: LevelInfo, old: LevelInfo): LevelInfo {
	const { songFileName, coverFileName } = current;
	return kept(current, { ...old, songFileName, coverFileName });
}

export function restored(current: Level, version: Level): Level {
	const showOf = showsFor(current);
	const difficulties = version.difficulties.map((old) => {
		const match = current.difficulties.find((other) => keyOf(other) === keyOf(old));
		return graftDifficulty(match, old, showOf(old.elements));
	});
	const info = graftInfo(current.info, version.info);
	if (info === current.info && isSameList(current.difficulties, difficulties)) {
		return current;
	}
	return { info, difficulties, files: current.files };
}
