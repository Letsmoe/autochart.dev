/** Shared levels from before this site knew turns of the player, as they are in the database. */
import { unknownTurns } from '#lib/level/rotationFormats.ts';
import { isTree, type Tree } from './json';

/** The ids have to be the same for everybody who opens the level. */
function withPackedTurns(beatmap: Tree): Tree {
	if (beatmap.rotationEvents !== undefined || !isTree(beatmap.unknown)) {
		return beatmap;
	}
	const { rotationEvents, ...unknown } = beatmap.unknown;
	const entries = unknownTurns({ rotationEvents }).map((event, index) => [
		`turn${index}`,
		index,
		event
	]);
	return { ...beatmap, unknown, rotationEvents: entries };
}

function withTurnsInEntry(entry: unknown): unknown {
	if (!Array.isArray(entry) || !isTree(entry[2]) || !isTree(entry[2].beatmap)) {
		return entry;
	}
	const [id, order, difficulty] = entry as [unknown, unknown, Tree];
	return [id, order, { ...difficulty, beatmap: withPackedTurns(difficulty.beatmap as Tree) }];
}

export function withEarlierPackedTurns(content: unknown): unknown {
	if (!isTree(content) || !Array.isArray(content.difficulties)) {
		return content;
	}
	return { ...content, difficulties: content.difficulties.map(withTurnsInEntry) };
}
