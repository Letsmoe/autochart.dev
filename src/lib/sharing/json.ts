/** Comparing plain values as they would arrive on the other side. */

export type Tree = Record<string, unknown>;

export function isTree(value: unknown): value is Tree {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function areSameLists(first: unknown[], second: unknown[]): boolean {
	return (
		first.length === second.length && first.every((item, index) => isSame(item, second[index]))
	);
}

function definedKeys(tree: Tree): string[] {
	return Object.keys(tree).filter((key) => tree[key] !== undefined);
}

/** A field that is undefined counts as missing. Symbols do not count. */
export function isSame(first: unknown, second: unknown): boolean {
	if (first === second) {
		return true;
	}
	if (Array.isArray(first) && Array.isArray(second)) {
		return areSameLists(first, second);
	}
	if (!isTree(first) || !isTree(second)) {
		return false;
	}
	const keys = definedKeys(first);
	return (
		keys.length === definedKeys(second).length &&
		keys.every((key) => isSame(first[key], second[key]))
	);
}
