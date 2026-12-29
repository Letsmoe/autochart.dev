/**
 * What a change to a level consists of. An operation names what it is about by a path: fields by their names and
 * objects by their ids. What was there before is only needed to take the change back and is not sent.
 */
import type { BpmEvent } from '#lib/level/index.ts';

export type Path = string[];

/** A field gets another value; without `to`, it is taken out. */
export interface SetOperation {
	kind: 'set';
	path: Path;
	to?: unknown;
	was?: unknown;
}

/** An object comes into a list. Its content is packed, see `packing.ts`. */
export interface AddOperation {
	kind: 'add';
	path: Path;
	order: number;
	content: unknown;
}

export interface RemoveOperation {
	kind: 'remove';
	path: Path;
	order?: number;
	content?: unknown;
}

/** An object gets another place among those at its beat or in its list. */
export interface OrderOperation {
	kind: 'order';
	path: Path;
	to: number;
	was?: number;
}

/** Plain values leave a list and others are added at its end. */
export interface ValuesOperation {
	kind: 'values';
	path: Path;
	removed: unknown[];
	added: unknown[];
}

export interface Tempo {
	beatsPerMinute: number;
	events: BpmEvent[];
	/** By the ids of the difficulties whose events are others. */
	eventsOf: Record<string, BpmEvent[]>;
}

/** Another beat grid. Everything keeps its moment in the song, also what others are adding just now. */
export interface TempoOperation {
	kind: 'tempo';
	to: Tempo;
	was?: Tempo;
}

export type PathOperation =
	SetOperation | AddOperation | RemoveOperation | OrderOperation | ValuesOperation;
export type Operation = PathOperation | TempoOperation;

/** What takes an operation back. */
export function inverseOf(operation: Operation): Operation {
	switch (operation.kind) {
		case 'set':
			return { ...operation, to: operation.was, was: operation.to };
		case 'add':
			return { ...operation, kind: 'remove' };
		case 'remove':
			return {
				...operation,
				kind: 'add',
				order: Number(operation.order),
				content: operation.content
			};
		case 'order':
			return { ...operation, to: Number(operation.was), was: operation.to };
		case 'values':
			return { ...operation, removed: operation.added, added: operation.removed };
		case 'tempo':
			return { ...operation, to: operation.was as Tempo, was: operation.to };
	}
}

export function inverted(operations: readonly Operation[]): Operation[] {
	return operations.map(inverseOf).reverse();
}

/** As it is sent: without what was there before. */
export function sentForm(operation: Operation): Operation {
	if (operation.kind === 'remove') {
		return { kind: 'remove', path: operation.path };
	}
	if (operation.kind === 'add' || operation.kind === 'values') {
		return operation;
	}
	const sent = { ...operation };
	delete sent.was;
	return sent;
}
