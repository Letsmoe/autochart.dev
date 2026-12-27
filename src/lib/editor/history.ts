/** Undo and redo over whole states, which share what did not change. */

const maxSteps = 500;

export class History<State> {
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

	/** Changes with the same non-empty key in a row, as of one drag, are undone in one step. */
	push(next: State, joinKey = ''): void {
		if (next === this.present) {
			return;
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
