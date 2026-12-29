/**
 * Applies operations to a level. Whatever they do not touch keeps its identity. What they name may be gone by
 * now; then they do nothing, on every side alike.
 */
import { LevelError } from '#lib/level/errors.ts';
import { isSame, type Tree } from './json';
import { entriesById, markOf, setMark, sortEntries, type Entry, type Mark } from './marks';
import type {
	AddOperation,
	OrderOperation,
	Path,
	PathOperation,
	RemoveOperation,
	SetOperation,
	ValuesOperation
} from './operations';
import { assertName, unpackedEntry } from './packing';
import { withValueChanges } from './plainValues';
import type { EntriesShape, FieldsShape } from './shapes';

type Part = ChangingFields | ChangingEntries;

function misplaced(): never {
	throw new LevelError('A change does not fit what it is about.');
}

function isNothing(value: unknown): boolean {
	return Object.keys(value as object).length === 0;
}

class ChangingFields {
	private readonly parts = new Map<string, Part>();
	private readonly values = new Map<string, unknown>();
	private order: number | undefined;

	constructor(
		private readonly shape: FieldsShape,
		private readonly source: Tree
	) {}

	part(name: string): Part {
		const known = this.parts.get(name);
		if (known !== undefined) {
			return known;
		}
		const made = this.newPart(name);
		this.parts.set(name, made);
		return made;
	}

	private newPart(name: string): Part {
		const inner = this.shape.fields[name];
		if (inner?.kind === 'fields') {
			return new ChangingFields(inner, (this.source[name] || {}) as Tree);
		}
		if (inner?.kind === 'entries') {
			return new ChangingEntries(inner, (this.source[name] || []) as Entry[]);
		}
		return misplaced();
	}

	private current(name: string): unknown {
		if (this.values.has(name)) {
			return this.values.get(name);
		}
		return this.source[name];
	}

	set(name: string, value: unknown): void {
		const inner = this.shape.fields[name];
		if (inner?.kind === 'fields' || inner?.kind === 'entries') {
			misplaced();
		}
		if (!isSame(this.current(name), value)) {
			this.values.set(name, value);
		}
	}

	changeValues(name: string, { removed, added }: ValuesOperation): void {
		const inner = this.shape.fields[name];
		if (inner?.kind !== 'values' || !Array.isArray(removed) || !Array.isArray(added)) {
			misplaced();
		}
		const list = (this.current(name) || []) as unknown[];
		this.values.set(name, withValueChanges(list, { removed, added }, inner.width));
	}

	setOrder(order: number): void {
		this.order = order;
	}

	private changes(): Map<string, unknown> {
		const changes = new Map(this.values);
		for (const [name, part] of this.parts) {
			let value: unknown = part.finished();
			if (part.isOptional && isNothing(value)) {
				value = undefined;
			}
			if (value !== this.source[name]) {
				changes.set(name, value);
			}
		}
		return changes;
	}

	get isOptional(): boolean {
		return this.shape.isOptional === true;
	}

	finished(): Tree {
		const changes = this.changes();
		if (changes.size === 0 && this.order === undefined) {
			return this.source;
		}
		const result = { ...this.source };
		for (const [name, value] of changes) {
			result[name] = value;
			if (value === undefined) {
				delete result[name];
			}
		}
		if (this.order !== undefined) {
			setMark(result, { id: (markOf(result) as Mark).id, order: this.order });
		}
		return result;
	}
}

class ChangingEntries {
	private readonly known: ReadonlyMap<string, Entry>;
	/** Undefined for what was removed. */
	private readonly touched = new Map<string, ChangingFields | undefined>();

	constructor(
		private readonly listShape: EntriesShape,
		private readonly source: Entry[]
	) {
		this.known = entriesById(source);
	}

	get isOptional(): boolean {
		return this.listShape.isOptional === true;
	}

	entry(id: string): ChangingFields | undefined {
		if (this.touched.has(id)) {
			return this.touched.get(id);
		}
		const known = this.known.get(id);
		if (known === undefined) {
			return undefined;
		}
		const changing = new ChangingFields(this.listShape.entry, known);
		this.touched.set(id, changing);
		return changing;
	}

	/** Does nothing if it is there already. */
	add(id: string, { order, content }: AddOperation): void {
		if (this.entry(id) !== undefined) {
			return;
		}
		const entry = unpackedEntry(this.listShape, [id, order, content]);
		this.touched.set(id, new ChangingFields(this.listShape.entry, entry));
	}

	remove(id: string): void {
		if (this.entry(id) !== undefined) {
			this.touched.set(id, undefined);
		}
	}

	finished(): Entry[] {
		let isChanged = false;
		const list = this.source.flatMap((entry) => {
			const { id } = markOf(entry) as Mark;
			if (!this.touched.has(id)) {
				return [entry];
			}
			const next = this.touched.get(id)?.finished() as Entry | undefined;
			isChanged ||= next !== entry;
			if (next === undefined) {
				return [];
			}
			return [next];
		});
		for (const [id, added] of this.touched) {
			if (added !== undefined && !this.known.has(id)) {
				isChanged = true;
				list.push(added.finished());
			}
		}
		if (!isChanged) {
			return this.source;
		}
		return sortEntries(list, this.listShape.isTimed);
	}
}

function partIn(part: Part, name: string): Part | undefined {
	if (part instanceof ChangingEntries) {
		return part.entry(name);
	}
	return part.part(name);
}

/** The part of the level that holds what the path names; undefined if that part is gone. */
function holderOf(root: ChangingFields, path: Path): Part | undefined {
	const names = path.slice(0, -1);
	return names.reduce<Part | undefined>((part, name) => part && partIn(part, name), root);
}

function changeField(
	holder: ChangingFields,
	name: string,
	operation: SetOperation | ValuesOperation
): void {
	if (operation.kind === 'set') {
		holder.set(name, operation.to);
		return;
	}
	holder.changeValues(name, operation);
}

function changeEntry(
	holder: ChangingEntries,
	id: string,
	operation: AddOperation | RemoveOperation | OrderOperation
): void {
	if (operation.kind === 'add') {
		holder.add(id, operation);
		return;
	}
	if (operation.kind === 'remove') {
		holder.remove(id);
		return;
	}
	if (!Number.isFinite(operation.to)) {
		misplaced();
	}
	holder.entry(id)?.setOrder(operation.to);
}

function applyOne(root: ChangingFields, operation: PathOperation): void {
	const { path } = operation;
	if (!Array.isArray(path) || path.length === 0) {
		misplaced();
	}
	path.forEach(assertName);
	const holder = holderOf(root, path);
	const name = path[path.length - 1];
	const isField = operation.kind === 'set' || operation.kind === 'values';
	if (holder === undefined) {
		return;
	}
	if (holder instanceof ChangingFields && isField) {
		changeField(holder, name, operation);
		return;
	}
	if (holder instanceof ChangingEntries && !isField) {
		changeEntry(holder, name, operation);
		return;
	}
	misplaced();
}

/** Throws LevelError for operations that nothing in this site makes. */
export function withOperations<Content extends object>(
	shape: FieldsShape,
	content: Content,
	operations: readonly PathOperation[]
): Content {
	const root = new ChangingFields(shape, content as Tree);
	operations.forEach((operation) => applyOne(root, operation));
	return root.finished() as Content;
}

/** What is at a path now, and whether its holder is there at all. */
export function valueAt(content: object, path: Path): unknown {
	let value: unknown = content;
	for (const name of path) {
		if (Array.isArray(value)) {
			value = entriesById(value as Entry[]).get(name);
			continue;
		}
		value = (value as Tree | undefined)?.[name];
	}
	return value;
}
