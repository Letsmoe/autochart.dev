/** Finds out what was changed between two states of a level, which share what stayed the same. */
import { isSame, type Tree } from './json';
import { entriesById, markEntries, markOf, sortEntries, type Entry, type Mark } from './marks';
import type { PathOperation, Path } from './operations';
import { packed } from './packing';
import { valueChanges } from './plainValues';
import type { EntriesShape, FieldsShape, Shape, ValuesShape } from './shapes';

/** Gives everything within the value an id that has none yet. */
export function markAll(shape: Shape, value: unknown): void {
	if (shape.kind === 'fields') {
		for (const [name, inner] of Object.entries(shape.fields)) {
			markAll(inner, (value as Tree | undefined)?.[name]);
		}
	}
	if (shape.kind !== 'entries' || value === undefined) {
		return;
	}
	const list = value as Entry[];
	markEntries(list, undefined, shape);
	if (Object.keys(shape.entry.fields).length > 0) {
		list.forEach((entry) => markAll(shape.entry, entry));
	}
}

/** Puts all lists within a value that is new as a whole into the order that everybody sees. */
export function sortAll(shape: Shape, value: unknown): void {
	if (value === undefined) {
		return;
	}
	if (shape.kind === 'fields') {
		for (const [name, inner] of Object.entries(shape.fields)) {
			sortAll(inner, (value as Tree)[name]);
		}
	}
	if (shape.kind === 'entries') {
		sortEntries(value as Entry[], shape.isTimed).forEach((entry) => sortAll(shape.entry, entry));
	}
}

class Differences {
	readonly operations: PathOperation[] = [];

	compare(shape: Shape, path: Path, before: unknown, after: unknown): void {
		if (before === after) {
			return;
		}
		switch (shape.kind) {
			case 'fields':
				this.compareFields(shape, path, (before || {}) as Tree, (after || {}) as Tree);
				return;
			case 'entries':
				this.compareEntries(shape, path, (before || []) as Entry[], (after || []) as Entry[]);
				return;
			case 'values':
				this.compareValues(shape, path, before, after);
				return;
			case 'value':
				this.compareValue(path, before, after);
		}
	}

	private compareFields(shape: FieldsShape, path: Path, before: Tree, after: Tree): void {
		for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
			const inner = shape.fields[name] || { kind: 'value' };
			this.compare(inner, [...path, name], before[name], after[name]);
		}
	}

	private compareValue(path: Path, was: unknown, to: unknown): void {
		if (!isSame(was, to)) {
			this.operations.push({ kind: 'set', path, to, was });
		}
	}

	private compareValues(shape: ValuesShape, path: Path, before: unknown, after: unknown): void {
		const changes =
			Array.isArray(after) &&
			after.length > 0 &&
			valueChanges((before || []) as unknown[], after, shape.width);
		if (!changes) {
			this.compareValue(path, before, after);
			return;
		}
		if (changes.removed.length + changes.added.length > 0) {
			this.operations.push({ kind: 'values', path, ...changes });
		}
	}

	private compareEntries(shape: EntriesShape, path: Path, before: Entry[], after: Entry[]): void {
		const known = entriesById(before);
		const orders = new Map([...known].map(([id, entry]) => [id, (markOf(entry) as Mark).order]));
		markEntries(after, known, shape);
		const left = new Set(known.keys());
		for (const entry of after) {
			const { id, order } = markOf(entry) as Mark;
			const old = known.get(id);
			left.delete(id);
			if (old === undefined) {
				this.addEntry(shape, [...path, id], entry);
				continue;
			}
			const was = orders.get(id) as number;
			if (was !== order) {
				this.operations.push({ kind: 'order', path: [...path, id], to: order, was });
			}
			this.compare(shape.entry, [...path, id], old, entry);
		}
		left.forEach((id) => this.removeEntry(shape, [...path, id], known.get(id) as Entry));
	}

	private addEntry(shape: EntriesShape, path: Path, entry: Entry): void {
		markAll(shape.entry, entry);
		const content = packed(shape.entry, entry);
		this.operations.push({ kind: 'add', path, order: (markOf(entry) as Mark).order, content });
	}

	private removeEntry(shape: EntriesShape, path: Path, entry: Entry): void {
		const content = packed(shape.entry, entry);
		this.operations.push({ kind: 'remove', path, order: (markOf(entry) as Mark).order, content });
	}
}

/** Also gives the new objects in `after` their ids. */
export function differences(shape: Shape, before: unknown, after: unknown): PathOperation[] {
	const found = new Differences();
	found.compare(shape, [], before, after);
	return found.operations;
}
