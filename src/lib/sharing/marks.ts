/**
 * The ids of objects in a shared level. They are kept under a symbol, so that `{ ...note, beat }` is still the
 * same note, while files and requests never contain them.
 */

const markKey = Symbol('mark');

export interface Mark {
	id: string;
	/** Decides between objects at one beat, and in lists that are not sorted by beat. */
	order: number;
}

export type Entry = object & { [markKey]?: Mark; beat?: number; id?: unknown };

const byIds = new WeakMap<readonly Entry[], ReadonlyMap<string, Entry>>();
const sessionName = crypto.randomUUID().replaceAll('-', '').slice(0, 10);
let created = 0;

/** Not given to anything else, also not by others. */
export function newMarkId(): string {
	created += 1;
	return `${sessionName}${created.toString(36)}`;
}

export function markOf(entry: object): Mark | undefined {
	return (entry as Entry)[markKey];
}

/** For an object of a shared level, which always has one. */
export function idOfEntry(entry: object): string {
	const mark = markOf(entry);
	if (mark === undefined) {
		throw new Error('This object is not a part of a shared level');
	}
	return mark.id;
}

export function setMark<Item extends object>(entry: Item, mark: Mark): Item {
	(entry as Entry)[markKey] = mark;
	return entry;
}

/** The objects of a list by their ids. */
export function entriesById(list: readonly Entry[]): ReadonlyMap<string, Entry> {
	const known = byIds.get(list);
	if (known !== undefined) {
		return known;
	}
	const result = new Map(list.map((entry) => [idOfEntry(entry), entry]));
	byIds.set(list, result);
	return result;
}

function compareOrder(first: Mark, second: Mark): number {
	if (first.order !== second.order) {
		return first.order - second.order;
	}
	return Number(first.id > second.id) - Number(first.id < second.id);
}

function compareEntries(first: Entry, second: Entry, isTimed: boolean): number {
	if (isTimed && first.beat !== second.beat) {
		return Number(first.beat) - Number(second.beat);
	}
	return compareOrder(markOf(first) as Mark, markOf(second) as Mark);
}

/** Puts a list into the order that everybody sees. */
export function sortEntries(list: Entry[], isTimed: boolean): Entry[] {
	const isSorted = list.every(
		(entry, index) => index === 0 || compareEntries(list[index - 1], entry, isTimed) <= 0
	);
	if (isSorted) {
		return list;
	}
	return list.sort((first, second) => compareEntries(first, second, isTimed));
}

/** `count` numbers between two others, either of which may be missing. */
function ordersBetween(count: number, low: number | undefined, high: number | undefined): number[] {
	let [start, step] = [0, 1];
	if (low !== undefined) {
		start = low + 1;
	}
	if (high !== undefined && low === undefined) {
		start = high - count;
	}
	if (high !== undefined && low !== undefined) {
		step = (high - low) / (count + 1);
		start = low + step;
	}
	return Array.from({ length: count }, (_, index) => start + index * step);
}

/** Gives a list numbers that rise, and changes as few of them as it can. */
class Arrangement {
	private readonly marks: (Mark | undefined)[];
	/** Whether the object was there before, in which case others hold on to it as it is. */
	private readonly isOld: boolean[];

	constructor(
		private readonly list: Entry[],
		private readonly ids: string[],
		known: ReadonlyMap<string, Entry> | undefined
	) {
		this.marks = list.map((entry, index) => {
			const order = markOf(entry)?.order;
			if (order === undefined) {
				return undefined;
			}
			return { id: ids[index], order };
		});
		this.isOld = list.map((entry, index) => known?.get(ids[index]) === entry);
	}

	private give(index: number, order: number): Mark {
		const mark = { id: this.ids[index], order };
		const current = markOf(this.list[index]);
		if (current?.id === mark.id && current.order === order) {
			return mark;
		}
		if (this.isOld[index]) {
			this.list[index] = { ...this.list[index] };
		}
		setMark(this.list[index], mark);
		return mark;
	}

	/** The next one that was there before and can keep its number. */
	private nextOld(first: number, end: number, low: Mark | undefined): number {
		for (let index = first; index < end; index += 1) {
			if (this.isOld[index] && isAbove(this.marks[index], low)) {
				return index;
			}
		}
		return end;
	}

	/** The next one after `low` that can keep its number, up to the one at `old`. */
	private nextKept(first: number, old: number, low: Mark | undefined, high: Mark | undefined) {
		for (let index = first; index < old; index += 1) {
			const mark = this.marks[index];
			if (isAbove(mark, low) && (high === undefined || compareOrder(mark, high) < 0)) {
				return index;
			}
		}
		return old;
	}

	private fill(first: number, end: number, low: Mark | undefined, high: Mark | undefined): void {
		const orders = ordersBetween(end - first, low?.order, high?.order);
		orders.forEach((order, offset) => this.give(first + offset, order));
	}

	/** For the objects from `first` to `end`. */
	arrange(first: number, end: number): void {
		let low: Mark | undefined;
		let old = this.nextOld(first, end, low);
		let index = first;
		while (index < end) {
			if (index > old) {
				old = this.nextOld(index, end, low);
			}
			const next = this.nextKept(index, old, low, this.markBefore(old, end));
			const high = this.markBefore(next, end);
			this.fill(index, next, low, high);
			if (high !== undefined) {
				low = this.give(next, high.order);
			}
			index = next + 1;
		}
	}

	private markBefore(index: number, end: number): Mark | undefined {
		if (index >= end) {
			return undefined;
		}
		return this.marks[index];
	}
}

function isAbove(mark: Mark | undefined, low: Mark | undefined): mark is Mark {
	return mark !== undefined && (low === undefined || compareOrder(low, mark) < 0);
}

/** The ids for a list that came from `known`. Copies of an object get an id of their own. */
function idsFor(list: Entry[], known: ReadonlyMap<string, Entry>): string[] {
	const taken = new Set<string>();
	for (const entry of list) {
		const id = markOf(entry)?.id;
		if (id !== undefined && known.get(id) === entry) {
			taken.add(id);
		}
	}
	return list.map((entry) => {
		const id = markOf(entry)?.id;
		if (id !== undefined && known.get(id) === entry) {
			return id;
		}
		if (id === undefined || !known.has(id) || taken.has(id)) {
			return newMarkId();
		}
		taken.add(id);
		return id;
	});
}

/** The ids for a list that is new as a whole. Those that are there are kept, for others may use the objects too. */
function idsForNew(list: Entry[]): string[] {
	const taken = new Set<string>();
	return list.map((entry) => {
		let id = markOf(entry)?.id;
		if (id === undefined || taken.has(id)) {
			id = newMarkId();
		}
		taken.add(id);
		return id;
	});
}

export interface ListRules {
	isTimed: boolean;
	ids?: 'own' | 'given';
}

/**
 * Makes sure that every object of the list has an id and stays in its place when the list is sorted. `known` is
 * what the list held before, if it is not new.
 */
export function markEntries(
	list: Entry[],
	known: ReadonlyMap<string, Entry> | undefined,
	rules: ListRules
): void {
	const arrangement = new Arrangement(list, idsOf(list, known, rules), known);
	arrangeAll(list, arrangement, rules.isTimed);
	// Between two objects with the same number, there is none left for a third one
	sortEntries(list, rules.isTimed);
}

function idsOf(
	list: Entry[],
	known: ReadonlyMap<string, Entry> | undefined,
	{ ids }: ListRules
): string[] {
	if (ids === 'own') {
		return list.map(({ id }) => String(id));
	}
	if (ids === 'given') {
		return list.map(idOfEntry);
	}
	if (known === undefined) {
		return idsForNew(list);
	}
	return idsFor(list, known);
}

function arrangeAll(list: Entry[], arrangement: Arrangement, isTimed: boolean): void {
	let first = 0;
	for (let index = 1; index <= list.length; index += 1) {
		const goesOn = index < list.length && (!isTimed || list[index].beat === list[first].beat);
		if (!goesOn) {
			arrangement.arrange(first, index);
			first = index;
		}
	}
}
