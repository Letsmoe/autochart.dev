/**
 * One field of one element or group over the song. Its value at any beat follows from the cues alone; what was
 * found for the last beat only makes the next one quicker.
 */
import { countUpTo, followPath, goToValue } from './stepValues';
import { roomFor, type Step, type Track } from './tracks';

/** Cues that change a field, seen from one copy or member. Those of its own come first, then those of groups. */
export interface Source {
	track: Track;
	/** Its place in the order in which a delay goes, and how many there are. */
	rank: number;
	count: number;
}

interface Begun {
	step: Step;
	start: number;
	/** Where it stands: the source, and its place there. Of steps that begin together, the last one counts. */
	source: number;
	index: number;
}

/**
 * The numbers of a lane lie next to each other, as there are tens of thousands of lanes to read for every picture:
 * of the running step when it began, how long a run is and all runs are; until when no other step begins; between
 * which beats the value stays; and then the value now, the one the running step came from, and the one at rest.
 */
const [startAt, runAt, lengthAt, nextAt, stillFromAt, stillUntilAt, headNumbers] = [
	0, 1, 2, 3, 4, 5, 6
];

function startOf({ beat, delay }: Step, { rank, count }: Source): number {
	if (delay < 0) {
		return beat - delay * (count - 1 - rank);
	}
	return beat + delay * rank;
}

export class Lane {
	/** Whether it has a value at all: a colour or a place only a cue gives has none before. */
	isSet: boolean;
	readonly numbers: Float64Array;
	/** Where in `numbers` the value at the last beat is that was asked for. */
	readonly nowAt: number;
	readonly fromAt: number;
	private readonly at: number;
	private readonly restAt: number;
	private readonly hasRest: boolean;
	/** The step that the value at `fromAt` belongs to. */
	private fromOf: Step | undefined;
	private hasFrom = false;
	private running: Begun | undefined;
	private view: Float64Array | undefined;

	constructor(
		readonly width: number,
		rest: Float64Array | undefined,
		private readonly sources: Source[]
	) {
		const { numbers, at } = roomFor(headNumbers + 3 * width);
		this.numbers = numbers;
		this.at = at;
		this.nowAt = at + headNumbers;
		this.fromAt = this.nowAt + width;
		this.restAt = this.fromAt + width;
		this.hasRest = rest !== undefined;
		this.isSet = this.hasRest;
		numbers[at + nextAt] = -Infinity;
		numbers[at + stillFromAt] = Infinity;
		if (rest !== undefined) {
			numbers.set(rest, this.restAt);
			numbers.set(rest, this.nowAt);
		}
	}

	get isChanging(): boolean {
		return this.sources.length > 0;
	}

	/** The value at the last beat that was asked for, as a list that goes on changing with it. */
	get now(): Float64Array {
		if (this.view === undefined) {
			this.view = this.numbers.subarray(this.nowAt, this.nowAt + this.width);
		}
		return this.view;
	}

	/** The value of a field of one number, or the first of several. */
	get first(): number {
		return this.numbers[this.nowAt];
	}

	/** Writes the three numbers of a place, a rotation or a size. */
	writeTriple(target: Float64Array): Float64Array {
		target[0] = this.numbers[this.nowAt];
		target[1] = this.numbers[this.nowAt + 1];
		target[2] = this.numbers[this.nowAt + 2];
		return target;
	}

	/** Returns whether the value may have changed. A calm lane is at once where it is going. */
	update(beat: number, isCalm: boolean): boolean {
		const { numbers, at } = this;
		if (beat >= numbers[at + stillFromAt] && beat < numbers[at + stillUntilAt]) {
			return false;
		}
		const hasBegun = this.running !== undefined && beat >= numbers[at + startAt];
		if (!hasBegun || beat >= numbers[at + nextAt]) {
			this.find(beat);
		}
		numbers[at + stillFromAt] = beat;
		numbers[at + stillUntilAt] = numbers[at + nextAt];
		if (this.running === undefined) {
			this.toRest();
			return true;
		}
		this.isSet = true;
		let since = beat - numbers[at + startAt];
		if (isCalm) {
			since = Infinity;
		}
		if (since < numbers[at + lengthAt]) {
			numbers[at + stillUntilAt] = -Infinity;
			this.prepare(this.running);
		}
		this.goOn(this.running.step, numbers[at + runAt], since);
		return true;
	}

	/** Makes the lane find its value anew, for another way of viewing. */
	forget(): void {
		this.numbers[this.at + stillUntilAt] = -Infinity;
	}

	private copyValue(from: number, to: number): void {
		for (let part = 0; part < this.width; part++) {
			this.numbers[to + part] = this.numbers[from + part];
		}
	}

	private toRest(): void {
		this.isSet = this.hasRest;
		this.copyValue(this.restAt, this.nowAt);
	}

	/** No other step begins before `beat`, as far as is known. */
	private limitNext(beat: number): void {
		const { numbers, at } = this;
		numbers[at + nextAt] = Math.min(numbers[at + nextAt], beat);
	}

	/** Which step runs at a beat, and until when. */
	private find(beat: number): void {
		const { numbers, at } = this;
		this.running = undefined;
		numbers[at + nextAt] = Infinity;
		for (let source = 0; source < this.sources.length; source++) {
			const begun = this.lastOf(source, beat, Infinity);
			if (
				begun !== undefined &&
				(this.running === undefined || begun.start >= this.running.start)
			) {
				this.running = begun;
			}
		}
		if (this.running !== undefined) {
			const { start, step } = this.running;
			numbers[at + startAt] = start;
			numbers[at + runAt] = step.length;
			numbers[at + lengthAt] = step.length * step.runs;
		}
	}

	/** The last step of a source that has begun at a beat. Of those that begin right then, only the first `end`. */
	private lastOf(source: number, beat: number, end: number): Begun | undefined {
		const { track } = this.sources[source];
		if (track.isEven) {
			return this.lastOfEven(source, beat, end);
		}
		return this.lastOfUneven(source, beat, end);
	}

	private lastOfEven(source: number, beat: number, end: number): Begun | undefined {
		const from = this.sources[source];
		const { steps } = from.track;
		let index = countUpTo(steps.length, beat, (at) => startOf(steps[at], from)) - 1;
		if (index + 1 < steps.length) {
			this.limitNext(startOf(steps[index + 1], from));
		}
		while (index >= end && startOf(steps[index], from) === beat) {
			index--;
		}
		if (index < 0) {
			return undefined;
		}
		return { step: steps[index], start: startOf(steps[index], from), source, index };
	}

	/** With delays that differ, a cue can begin after one that stands behind it. */
	private lastOfUneven(source: number, beat: number, end: number): Begun | undefined {
		const from = this.sources[source];
		const { steps, longestDelay } = from.track;
		const longest = longestDelay * (from.count - 1);
		const count = countUpTo(steps.length, beat, (at) => steps[at].beat);
		if (count < steps.length) {
			this.limitNext(steps[count].beat);
		}
		let last: Begun | undefined;
		for (let index = count - 1; index >= 0; index--) {
			const step = steps[index];
			if (last !== undefined && step.beat + longest <= last.start) {
				break;
			}
			const start = startOf(step, from);
			if (start > beat) {
				this.limitNext(start);
				continue;
			}
			const isBefore = start < beat || index < end;
			if (isBefore && (last === undefined || start > last.start)) {
				last = { step, start, source, index };
			}
		}
		return last;
	}

	/** The step that ran when another one began. */
	private before({ start, source, index }: Begun): Begun | undefined {
		const { numbers, at } = this;
		const next = numbers[at + nextAt];
		let last: Begun | undefined;
		for (let other = 0; other < this.sources.length; other++) {
			let end = Infinity;
			if (other === source) {
				end = index;
			}
			if (other > source) {
				end = 0;
			}
			const begun = this.lastOf(other, start, end);
			if (begun !== undefined && (last === undefined || begun.start >= last.start)) {
				last = begun;
			}
		}
		numbers[at + nextAt] = next;
		return last;
	}

	/** Finds where a step without a path starts from: what the steps before it had made of the field. */
	private prepare(running: Begun): void {
		if (!this.needsFrom(running, undefined)) {
			return;
		}
		const waiting: Begun[] = [];
		let current: Begun | undefined = running;
		while (current !== undefined && this.needsFrom(current, waiting.at(-1))) {
			waiting.push(current);
			current = this.before(current);
		}
		this.begin(current, waiting[waiting.length - 1]);
		for (let index = waiting.length - 2; index >= 0; index--) {
			this.begin(waiting[index + 1], waiting[index]);
		}
	}

	/** Whether a step depends on where it comes from when the one after it begins, and that is not known yet. */
	private needsFrom({ step, start }: Begun, after: Begun | undefined): boolean {
		if (step.points > 0 || this.fromOf === step) {
			return false;
		}
		return after === undefined || after.start - start < step.length * step.runs;
	}

	private begin(previous: Begun | undefined, { step, start }: Begun): void {
		if (previous === undefined) {
			this.copyValue(this.restAt, this.fromAt);
		} else {
			this.goOn(previous.step, previous.step.length, start - previous.start);
			this.copyValue(this.nowAt, this.fromAt);
		}
		this.hasFrom = this.hasRest || previous !== undefined;
		this.fromOf = step;
	}

	/** Writes the value a step has `since` beats after it began. `length` is that of one run. */
	private goOn(step: Step, length: number, since: number): void {
		const run = since / length;
		let share = 1;
		if (length > 0 && run < step.runs) {
			share = step.easing(run - Math.floor(run));
		}
		if (step.points === 0) {
			if (run >= step.runs || !this.hasFrom) {
				share = 1;
			}
			goToValue(this, step, share);
			return;
		}
		let time = share * length;
		if (length <= 0) {
			time = Infinity;
		}
		followPath(this, step, time);
	}
}
