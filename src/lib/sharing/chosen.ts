/** Finds chosen objects again in a newer state of the level. */
import type { ElementShow } from '#lib/elements/model.ts';
import type { Difficulty, Level, LevelObject } from '#lib/level/index.ts';
import { listNames, listOf } from '#lib/editor/operations.ts';
import { markOf } from './marks';

/** Undefined for what has no id yet or belongs to a level that nobody else edits. */
export function idIfShared(entry: object): string | undefined {
	return markOf(entry)?.id;
}

export function idsOf(entries: Iterable<object>): Set<string> {
	const ids = [...entries].map(idIfShared);
	return new Set(ids.filter((id) => id !== undefined));
}

function cuesOf({ elements, groups, stage }: ElementShow): LevelObject[] {
	return [...[...elements, ...groups].flatMap(({ cues = [] }) => cues), ...stage];
}

function objectsOf({ beatmap, elements }: Difficulty): LevelObject[] {
	const objects = listNames.flatMap((name) => listOf(beatmap, name));
	if (elements === undefined) {
		return objects;
	}
	return [...objects, ...cuesOf(elements)];
}

/** The objects with the same ids. Those that are gone are left out. */
export function present(chosen: ReadonlySet<LevelObject>, level: Level): ReadonlySet<LevelObject> {
	if (chosen.size === 0) {
		return chosen;
	}
	const ids = idsOf(chosen);
	const isChosen = (item: LevelObject) => ids.has(String(idIfShared(item)));
	return new Set(level.difficulties.flatMap(objectsOf).filter(isChosen));
}
