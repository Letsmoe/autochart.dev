/**
 * One person's side of a shared level: the state the server has confirmed, and one's own changes on top of it
 * that it has not. Whatever arrives from the server goes underneath one's own changes.
 */
import { LevelError } from '#lib/level/errors.ts';
import { sentForm, type Operation } from './operations';
import { applyOperations, type SharedLevel } from './sharedLevel';

/** As it goes to the server. */
export interface SentChange {
	/** Counts the changes of this browser tab, from 1. */
	sequence: number;
	/** The revision the change was made to. */
	base: number;
	operations: Operation[];
}

/** As it comes from the server. */
export interface ConfirmedChange {
	revision: number;
	/** Who made it, and as which of their changes. */
	client: string;
	sequence: number;
	/** Missing if they are as this browser tab has sent them. */
	operations?: Operation[];
}

interface OpenChange {
	change: SentChange;
	/** The level with everything up to this change. */
	after: SharedLevel;
}

export class SharedSession {
	private open: OpenChange[] = [];
	private sequence = 0;

	constructor(
		readonly client: string,
		private confirmed: SharedLevel,
		public revision: number
	) {}

	/** With one's own changes. */
	get view(): SharedLevel {
		const last = this.open.at(-1);
		if (last === undefined) {
			return this.confirmed;
		}
		return last.after;
	}

	/** What the server has not confirmed. */
	get unconfirmed(): SentChange[] {
		return this.open.map(({ change }) => change);
	}

	/** Takes over a change made to `view`, which led to `after`. */
	add(operations: readonly Operation[], after: SharedLevel): void {
		if (operations.length === 0) {
			return;
		}
		this.sequence += 1;
		const change = {
			sequence: this.sequence,
			base: this.revision,
			operations: operations.map(sentForm)
		};
		this.open.push({ change, after });
	}

	/** Changes from an earlier visit that the server may not have got. */
	resume(changes: SentChange[]): void {
		this.open.push(...changes.map((change) => ({ change, after: this.confirmed })));
		this.sequence = Math.max(this.sequence, ...changes.map(({ sequence }) => sequence));
		this.rebuild();
	}

	receive({ revision, client, sequence, operations }: ConfirmedChange): void {
		if (revision <= this.revision) {
			return;
		}
		this.revision = revision;
		if (client === this.client) {
			// The ones before it were refused
			this.settle(sequence - 1);
		}
		const [first] = this.open;
		const isOwn = client === this.client && first?.change.sequence === sequence;
		if (isOwn && operations === undefined) {
			this.confirmed = first.after;
			this.open.shift();
			return;
		}
		if (isOwn) {
			this.open.shift();
		}
		this.confirmed = applyOperations(this.confirmed, operations || []);
		this.rebuild();
	}

	/** Forgets own changes up to this one: the server has seen them and did not take over those still open. */
	settle(sequence: number): void {
		const left = this.open.filter(({ change }) => change.sequence > sequence);
		if (left.length < this.open.length) {
			this.open = left;
			this.rebuild();
		}
	}

	refuse(sequence: number): void {
		this.open = this.open.filter(({ change }) => change.sequence !== sequence);
		this.rebuild();
	}

	/** Goes on from a newer state, after too much was missed to catch up on. */
	restart(confirmed: SharedLevel, revision: number): void {
		this.confirmed = confirmed;
		this.revision = revision;
		this.rebuild();
	}

	private rebuild(): void {
		let state = this.confirmed;
		for (const open of this.open) {
			state = this.withChange(state, open.change);
			open.after = state;
		}
	}

	/** A change that no longer fits is left out until the server refuses it as well. */
	private withChange(state: SharedLevel, change: SentChange): SharedLevel {
		try {
			return applyOperations(state, change.operations);
		} catch (failure) {
			if (failure instanceof LevelError) {
				return state;
			}
			throw failure;
		}
	}
}
