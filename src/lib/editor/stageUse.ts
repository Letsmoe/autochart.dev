/** Putting a saved stage into a level, for all its difficulties. */
import { copyCount, showLimits, type ElementShow, type NamedPath } from '#lib/elements/model.ts';
import { showOf, withShow } from '#lib/elements/showFiles.ts';
import type { Difficulty, Level } from '#lib/level/index.ts';
import { previewContent } from '#lib/preview/levelChoice.ts';
import { stageColorNames, type StageContent } from '#lib/stages/stageContent.ts';
import { renamedShow, stageElementId, stageIdOf } from '#lib/stages/stageIds.ts';
import { colorOfHex, withColors, withStage } from './stageChoice';

/** `replace` takes over stage, colours and light elements; `add` only puts the elements beside one's own. */
export type StageUse = 'replace' | 'add';

export interface UsedStage {
	id: string;
	content: StageContent;
}

function uniquePart(): string {
	return crypto.randomUUID().slice(0, 8);
}

/** Under ids of its own that name the stage it is of. */
function incomingShow({ id, content }: UsedStage): ElementShow {
	return renamedShow(content.show, (sourceId) =>
		stageElementId(stageIdOf(sourceId) || id, uniquePart())
	);
}

function replaced(level: Level, { content }: UsedStage, show: ElementShow): Level {
	const staged = withStage(level, content.environmentName);
	const current = previewContent(staged, staged.difficulties[0]).colors;
	const changes = Object.fromEntries(
		stageColorNames.map((name) => [name, colorOfHex(content.colors[name])])
	);
	const colored = withColors(staged, current, changes);
	return withShow(colored, colored.difficulties, show);
}

/** Gives the added paths names that are still free, and changes the cues that use them. */
function withFreePaths(added: ElementShow, taken: ElementShow['paths']): ElementShow {
	const names = new Map<string, string>();
	for (const name of Object.keys(added.paths).filter((name) => name in taken)) {
		names.set(name, `${name.slice(0, 80)} ${uniquePart()}`);
	}
	const renamed = (value: unknown) => {
		const path = (value as Partial<NamedPath>)?.path;
		if (path === undefined || !names.has(path)) {
			return value;
		}
		return { path: names.get(path) };
	};
	const withNames = <Owner extends object>(owner: Owner): Owner =>
		Object.fromEntries(
			Object.entries(owner).map(([name, value]) => [name, renamed(value)])
		) as Owner;
	const paths = Object.entries(added.paths).map(([name, points]): [string, typeof points] => [
		names.get(name) || name,
		points
	]);
	return {
		elements: added.elements.map((element) => ({
			...element,
			cues: element.cues?.map(withNames)
		})),
		groups: added.groups.map((group) => ({ ...group, cues: group.cues?.map(withNames) })),
		stage: added.stage,
		paths: Object.fromEntries(paths)
	};
}

/** Parts of the game's stage only mean something on the stage they were made for. */
function fitting(added: ElementShow, isSameStage: boolean): ElementShow {
	if (isSameStage) {
		return added;
	}
	const elements = added.elements.filter(({ kind }) => kind !== 'stageObject');
	const kept = new Set(elements.map(({ id }) => id));
	const groups = added.groups.flatMap((group) => {
		const members = group.members.filter(
			(member) => typeof member !== 'string' || kept.has(member)
		);
		if (members.length === 0) {
			return [];
		}
		kept.add(group.id);
		return [{ ...group, members }];
	});
	return { ...added, elements, groups };
}

/** The show with the added one; the cues of the whole stage stay the level's. */
function joined(show: ElementShow, added: ElementShow): ElementShow {
	const free = withFreePaths(added, show.paths);
	return {
		elements: [...show.elements, ...free.elements],
		groups: [...show.groups, ...free.groups],
		paths: { ...show.paths, ...free.paths },
		stage: show.stage
	};
}

/** Difficulties that have the same show go on having the same one. */
function addedTo(level: Level, { content }: UsedStage, show: ElementShow): Level {
	const joinedShows = new Map<ElementShow, ElementShow>();
	const withAdded = (difficulty: Difficulty) => {
		const before = showOf(difficulty);
		const isSameStage =
			previewContent(level, difficulty).environmentName === content.environmentName;
		const next = joinedShows.get(before) || joined(before, fitting(show, isSameStage));
		joinedShows.set(before, next);
		return { ...difficulty, elements: next };
	};
	return { ...level, difficulties: level.difficulties.map(withAdded) };
}

function assertRoom(level: Level): void {
	for (const difficulty of level.difficulties) {
		const { elements } = showOf(difficulty);
		const copies = elements.reduce((sum, element) => sum + copyCount(element), 0);
		if (copies > showLimits.copies) {
			throw new Error(`A light show has at most ${showLimits.copies} elements, copies included.`);
		}
	}
}

/** Throws if the level would hold too many elements. */
export function withSavedStage(level: Level, stage: UsedStage, use: StageUse): Level {
	const show = incomingShow(stage);
	if (use === 'replace') {
		return replaced(level, stage, show);
	}
	const next = addedTo(level, stage, show);
	assertRoom(next);
	return next;
}
