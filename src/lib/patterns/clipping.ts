/** Turning a selection into a pattern, and putting a pattern into a difficulty. */
import {
	copy,
	mirror,
	paste,
	type Clipping,
	type Edit,
	type Selection
} from '#lib/editor/operations.ts';
import {
	objectsOf,
	sourceOf,
	withPatternUse,
	withSource,
	type ObjectSource
} from '#lib/level/authorship.ts';
import { emptyBeatmap, type Beatmap, type LevelObject } from '#lib/level/index.ts';
import {
	patternLists,
	withoutSource,
	type PatternContent,
	type PatternList
} from '#lib/shared/patterns.ts';

type Spanning = LevelObject & { tailBeat?: number };

interface Placed {
	list: PatternList;
	item: LevelObject;
	source: ObjectSource;
}

/** Fine enough for every grid of the editor, and free of the noise of floating point sums. */
function rounded(beat: number): number {
	return Math.round(beat * 100_000) / 100_000;
}

function relative(item: Spanning, firstBeat: number): Spanning {
	const moved: Spanning = { ...item, beat: rounded(item.beat - firstBeat) };
	delete moved.unknown;
	if (item.tailBeat !== undefined) {
		moved.tailBeat = rounded(item.tailBeat - firstBeat);
	}
	return moved;
}

/** Nothing if the selection holds no notes, bombs, walls, arcs or chains. */
export function contentOf(
	beatmap: Beatmap,
	beatsPerMinute: number,
	selection: Selection
): PatternContent | undefined {
	const clipping = copy(beatmap, selection);
	if (clipping === undefined) {
		return undefined;
	}
	const entryOf = (list: PatternList, item: LevelObject) => {
		const source = sourceOf(beatmap, beatsPerMinute, { [list]: [item] });
		const entry = relative(item, clipping.firstBeat);
		if (source === undefined) {
			return entry;
		}
		return { ...entry, source };
	};
	const lists = patternLists.map((list) => [
		list,
		(clipping.lists[list] || []).map((item) => entryOf(list, item))
	]);
	const content = Object.fromEntries(lists) as PatternContent;
	if (patternLists.every((list) => content[list].length === 0)) {
		return undefined;
	}
	return content;
}

/** The pattern's objects as those of a difficulty, without the fields a difficulty does not know. */
function objectsIn(content: PatternContent): Beatmap {
	const lists = patternLists.map((list) => [list, content[list].map(withoutSource)]);
	return { ...emptyBeatmap(), ...(Object.fromEntries(lists) as Partial<Beatmap>) };
}

/** Both keep the order within each list, so an object's source is found by its place. */
function mirrorAll(beatmap: Beatmap): Beatmap {
	const all = new Set<LevelObject>(patternLists.flatMap((list) => beatmap[list]));
	return mirror(beatmap, all).beatmap;
}

/** Records who made what was inserted, for the label of generated levels. */
function withSources(edit: Edit, beatsPerMinute: number, placed: Placed[]): Edit {
	let { beatmap } = edit;
	for (const source of ['generated', 'borrowed'] as const) {
		const only = { ...emptyBeatmap(), bpmEvents: beatmap.bpmEvents };
		for (const entry of placed.filter((candidate) => candidate.source === source)) {
			(only[entry.list] as LevelObject[]).push(entry.item);
		}
		beatmap = withSource(beatmap, source, objectsOf(only, beatsPerMinute));
	}
	return { ...edit, beatmap };
}

/** How a pattern is put into a level. */
export interface Insertion {
	mirrored?: boolean;
	/** The id of the shared pattern it is, so that its page can name the level. */
	sharedId?: string;
}

/** Puts the pattern's first object at `beat`, and selects what it brought. */
export function insertPattern(
	target: Beatmap,
	beatsPerMinute: number,
	content: PatternContent,
	beat: number,
	{ mirrored = false, sharedId }: Insertion = {}
): Edit {
	let pattern = objectsIn(content);
	if (mirrored) {
		pattern = mirrorAll(pattern);
	}
	const lists: Clipping['lists'] = {};
	for (const list of patternLists) {
		lists[list] = pattern[list];
	}
	const edit = paste(target, { firstBeat: 0, lists }, beat);
	// `paste` adds one object for each of the pattern's, list by list in this order
	const added = [...edit.selection];
	const sources = patternLists.flatMap((list) =>
		content[list].map(({ source }) => ({ list, source }))
	);
	const placed = sources.flatMap(({ list, source }, index) => {
		if (source === undefined) {
			return [];
		}
		return [{ list, source, item: added[index] }];
	});
	const marked = withSources(edit, beatsPerMinute, placed);
	if (sharedId === undefined) {
		return marked;
	}
	const bpmEvents = target.bpmEvents;
	const only: Beatmap = { ...emptyBeatmap(), bpmEvents };
	let index = 0;
	for (const list of patternLists) {
		const { length } = content[list];
		(only[list] as LevelObject[]) = added.slice(index, index + length);
		index += length;
	}
	const inserted = objectsOf(only, beatsPerMinute);
	return { ...marked, beatmap: withPatternUse(marked.beatmap, sharedId, inserted) };
}
