/** Undo and redo over whole states, which share what did not change. */

const maxSteps = 500;

/** What the editor needs of a history, whether somebody edits alone or with others. */
export interface LevelHistory<State> {
	readonly canUndo: boolean;
	readonly canRedo: boolean;
	/**
	 * Changes with the same non-empty key in a row, as of one drag, are undone in one step. Returns the state to
	 * go on with.
	 */
	push(next: State, joinKey?: string): State;
	undo(): State;
	redo(): State;
	/** What was done between two earlier states, done to the current one. */
	carriedOver(from: State, next: State): State;
}

export class History<State> implements LevelHistory<State> {
	private past: State[] = [];
	private future: State[] = [];
	private joinKey = '';

	constructor(private present: State) {}

	get state(): State {
		return this.present;
	}

	get canUndo(): boolean {
		return this.past.length > 0;
	}

	get canRedo(): boolean {
		return this.future.length > 0;
	}

	push(next: State, joinKey = ''): State {
		if (next === this.present) {
			return next;
		}
		if (joinKey === '' || joinKey !== this.joinKey) {
			this.past.push(this.present);
		}
		if (this.past.length > maxSteps) {
			this.past.shift();
		}
		this.joinKey = joinKey;
		this.present = next;
		this.future = [];
		return next;
	}

	/** Nobody else changes anything, so there is nothing that `next` lacks. */
	carriedOver(_from: State, next: State): State {
		return next;
	}

	undo(): State {
		return this.step(this.past, this.future);
	}

	redo(): State {
		return this.step(this.future, this.past);
	}

	private step(from: State[], to: State[]): State {
		const next = from.pop();
		if (next === undefined) {
			return this.present;
		}
		to.push(this.present);
		this.present = next;
		this.joinKey = '';
		return next;
	}
}
