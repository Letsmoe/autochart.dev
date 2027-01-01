/** Objects of a shared level with their ids as JSON, for requests and the database. */
import { LevelError } from '#lib/level/errors.ts';
import { isTree, type Tree } from './json';
import { markOf, setMark, sortEntries, type Entry, type Mark } from './marks';
import type { EntriesShape, FieldsShape, Shape } from './shapes';

/** Id, order and content. */
type PackedEntry = [string, number, unknown];

const longestName = 200;
const forbiddenNames = ['__proto__', 'constructor', 'prototype'];

export function assertName(name: unknown): asserts name is string {
	if (typeof name !== 'string' || name === '' || name.length > longestName) {
		throw new LevelError('A change names something that cannot be there.');
	}
	if (forbiddenNames.includes(name)) {
		throw new LevelError('A change names something that cannot be there.');
	}
}

function packedEntry(shape: FieldsShape, entry: Entry): PackedEntry {
	const { id, order } = markOf(entry) as Mark;
	return [id, order, packed(shape, entry)];
}

function packedFields(shape: FieldsShape, tree: Tree): Tree {
	const nested = Object.entries(shape.fields).filter(([name]) => tree[name] !== undefined);
	if (nested.length === 0) {
		return tree;
	}
	const result = { ...tree };
	for (const [name, inner] of nested) {
		result[name] = packed(inner, tree[name]);
	}
	return result;
}

export function packed(shape: Shape, value: unknown): unknown {
	if (shape.kind === 'fields') {
		return packedFields(shape, value as Tree);
	}
	if (shape.kind === 'entries') {
		return (value as Entry[]).map((entry) => packedEntry(shape.entry, entry));
	}
	return value;
}

function unpackedFields(shape: FieldsShape, value: unknown): Tree {
	if (!isTree(value)) {
		throw new LevelError('A change does not hold what it should.');
	}
	const result: Tree = {};
	for (const [name, content] of Object.entries(value)) {
		assertName(name);
		result[name] = content;
		if (name in shape.fields) {
			result[name] = unpacked(shape.fields[name], content);
		}
	}
	// Levels from before there was such a list
	for (const [name, inner] of Object.entries(shape.fields)) {
		if (inner.kind === 'entries' && !inner.isOptional && result[name] === undefined) {
			result[name] = [];
		}
	}
	return result;
}

export function unpackedEntry(shape: EntriesShape, [id, order, content]: PackedEntry): Entry {
	assertName(id);
	const entry: Entry = unpackedFields(shape.entry, content);
	if (!Number.isFinite(order) || (shape.isTimed && !Number.isFinite(entry.beat))) {
		throw new LevelError('A change adds something without a place.');
	}
	if (shape.ids === 'own' && entry.id !== id) {
		throw new LevelError('A change adds something under another name than its own.');
	}
	return setMark(entry, { id, order });
}

function unpackedEntries(shape: EntriesShape, value: unknown): Entry[] {
	if (!Array.isArray(value)) {
		throw new LevelError('A change does not hold the list it should.');
	}
	const entries = value.map((entry) => unpackedEntry(shape, entry as PackedEntry));
	if (new Set(entries.map((entry) => markOf(entry)?.id)).size < entries.length) {
		throw new LevelError('A change adds two things with one id.');
	}
	return sortEntries(entries, shape.isTimed);
}

/** Throws LevelError for what cannot have been packed. Whether the values make sense is for `checks.ts`. */
export function unpacked(shape: Shape, value: unknown): unknown {
	if (shape.kind === 'fields') {
		return unpackedFields(shape, value);
	}
	if (shape.kind === 'entries') {
		return unpackedEntries(shape, value);
	}
	if (shape.kind === 'values' && !Array.isArray(value)) {
		throw new LevelError('A change does not hold the list it should.');
	}
	return value;
}
