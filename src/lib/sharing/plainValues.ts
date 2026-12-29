/** Lists of plain values, to which two people can add at the same time. */

function chunksOf(list: readonly unknown[], width: number): unknown[][] {
	return Array.from({ length: Math.ceil(list.length / width) }, (_, index) =>
		list.slice(index * width, (index + 1) * width)
	);
}

function countsOf(chunks: unknown[][]): Map<string, number> {
	const counts = new Map<string, number>();
	for (const chunk of chunks) {
		const key = JSON.stringify(chunk);
		counts.set(key, (counts.get(key) || 0) + 1);
	}
	return counts;
}

/** The entries of `list` without those of `others`, each of which takes one away. */
function without(list: readonly unknown[], others: readonly unknown[], width: number): unknown[] {
	const counts = countsOf(chunksOf(others, width));
	const kept = chunksOf(list, width).filter((chunk) => {
		const key = JSON.stringify(chunk);
		const count = counts.get(key) || 0;
		counts.set(key, count - 1);
		return count <= 0;
	});
	return kept.flat(1);
}

export interface ValueChanges {
	removed: unknown[];
	added: unknown[];
}

export function withValueChanges(
	list: readonly unknown[],
	{ removed, added }: ValueChanges,
	width: number
): unknown[] {
	return [...without(list, removed, width), ...added];
}

/** Undefined if removing and adding at the end does not lead from one list to the other. */
export function valueChanges(
	before: readonly unknown[],
	after: readonly unknown[],
	width: number
): ValueChanges | undefined {
	const changes = {
		removed: without(before, after, width),
		added: without(after, before, width)
	};
	const result = withValueChanges(before, changes, width);
	if (JSON.stringify(result) !== JSON.stringify(after)) {
		return undefined;
	}
	return changes;
}
