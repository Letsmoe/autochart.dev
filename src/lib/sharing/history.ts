/** Undo and redo in a level that others edit too. Only one's own changes are taken back. */
import { LevelError } from '#lib/level/errors.ts';
import { isSame } from './json';
import type { Entry } from './marks';
import { inverted, type Operation, type SetOperation } from './operations';
import { packed } from './packing';
import { levelShape, type Shape } from './shapes';
import {
	applyOperations,
	currentValue,
	orderAt,
	sharedTempo,
	type SharedLevel
} from './sharedLevel';

const maxSteps = 500;

interface Step {
	joinKey: string;
	/** What takes the changes of the step back, the latest first. */
	batches: Operation[][];
}

/** What something at this place consists of. */
function shapeAt(path: string[]): Shape {
	let shape: Shape = levelShape;
	for (const name of path) {
		if (shape.kind === 'entries') {
			shape = shape.entry;
			continue;
		}
		if (shape.kind === 'fields') {
			shape = shape.fields[name] || { kind: 'value' };
		}
	}
	return shape;
}

function hasContent(shared: SharedLevel, path: string[], content: unknown): boolean {
	const entry = currentValue(shared, path) as Entry | undefined;
	return entry !== undefined && isSame(packed(shapeAt(path), entry), content);
}

/** Whether what an operation takes back is still as one left it. If not, somebody else has worked on it since. */
function isStillOwn(shared: SharedLevel, operation: Operation): boolean {
	switch (operation.kind) {
		case 'set':
			return isSame(currentValue(shared, operation.path), operation.was);
		case 'remove':
			return hasContent(shared, operation.path, operation.content);
		case 'order':
			return orderAt(shared, operation.path) === operation.was;
		case 'tempo':
			return isSame(sharedTempo(shared), operation.was);
		case 'add':
		case 'values':
			return true;
	}
}

function isPlain(operations: Operation[]): boolean {
	return operations.every(({ kind }) => kind === 'set');
}

function byPath(operations: Operation[]): Map<string, SetOperation> {
	return new Map(
		(operations as SetOperation[]).map((operation) => [JSON.stringify(operation.path), operation])
	);
}

/** One drag changes the same fields over and over; the first values are enough to go back to. */
function joined(later: Operation[], [last, ...earlier]: Operation[][]): Operation[][] {
	if (!isPlain(later) || !isPlain(last)) {
		return [later, last, ...earlier];
	}
	const result = byPath(later);
	for (const [key, operation] of byPath(last)) {
		const { was } = result.get(key) || operation;
		result.set(key, { ...operation, was });
	}
	return [[...result.values()], ...earlier];
}

export class SharedHistory {
	private past: Step[] = [];
	private future: Step[] = [];

	get canUndo(): boolean {
		return this.past.length > 0;
	}

	get canRedo(): boolean {
		return this.future.length > 0;
	}

	/** Changes with the same non-empty key in a row are taken back in one step. */
	push(operations: readonly Operation[], joinKey: string): void {
		if (operations.length === 0) {
			return;
		}
		this.future = [];
		const last = this.past.at(-1);
		if (last !== undefined && joinKey !== '' && last.joinKey === joinKey) {
			last.batches = joined(inverted(operations), last.batches);
			return;
		}
		this.past.push({ joinKey, batches: [inverted(operations)] });
		if (this.past.length > maxSteps) {
			this.past.shift();
		}
	}

	/** What to do to take the last step back, as far as nobody else has changed the same since. */
	undo(shared: SharedLevel): Operation[] {
		return this.take(shared, this.past, this.future);
	}

	redo(shared: SharedLevel): Operation[] {
		return this.take(shared, this.future, this.past);
	}

	private take(shared: SharedLevel, from: Step[], to: Step[]): Operation[] {
		let operations: Operation[] = [];
		while (operations.length === 0 && from.length > 0) {
			const { batches } = from.pop() as Step;
			const taken = this.fittingParts(shared, batches);
			operations = taken.flat();
			if (operations.length > 0) {
				to.push({ joinKey: '', batches: taken.map(inverted).reverse() });
			}
		}
		return operations;
	}

	/** Nothing if the step no longer fits, as when a difficulty of the same name has been added since. */
	private fittingParts(shared: SharedLevel, batches: Operation[][]): Operation[][] {
		try {
			return this.ownParts(shared, batches);
		} catch (failure) {
			if (failure instanceof LevelError) {
				return [];
			}
			throw failure;
		}
	}

	private ownParts(shared: SharedLevel, batches: Operation[][]): Operation[][] {
		let state = shared;
		return batches.map((batch) => {
			const operations = batch.filter((operation) => isStillOwn(state, operation));
			state = applyOperations(state, operations);
			return operations;
		});
	}
}
