/** Turning notes without making a hand swing the same way twice. */
import {
	CutDirection,
	isDot,
	turnOf,
	type Beatmap,
	type Note,
	type TempoMap
} from '#lib/level/index.ts';
import { cutAngle } from '#lib/rating/swings.ts';
import {
	changeSelected,
	endKey,
	listNames,
	listOf,
	setValues,
	type Edit,
	type Selection
} from './operations';
import { resetSeconds, sameSwing } from './hints/oneHand';

/** The way a note is cut. */
export type Aim = Pick<Note, 'direction' | 'angleOffset'>;

export interface FlowEdit extends Edit {
	/** How many notes were turned besides the selected ones. */
	followerCount: number;
}

/** Notes of one hand closer than this are cut in one swing. */
const oneSwingSeconds = 0.06;

/** Counterclockwise from "to the right". */
const directionByEighth = [
	CutDirection.right,
	CutDirection.upRight,
	CutDirection.up,
	CutDirection.upLeft,
	CutDirection.left,
	CutDirection.downLeft,
	CutDirection.down,
	CutDirection.downRight
];

interface Swing {
	seconds: number;
	notes: Note[];
}

/** The nearest cut direction and what is left to the angle, in degrees counterclockwise from "to the right". */
export function aimAt(angle: number): Aim {
	const eighth = Math.round(angle / 45);
	return {
		direction: directionByEighth[((eighth % 8) + 8) % 8],
		angleOffset: angle - eighth * 45
	};
}

/** Counterclockwise. Dots have no direction, so only their look turns. */
export function turned(note: Note, degrees: number): Aim {
	const angle = cutAngle(note);
	if (angle === undefined) {
		const turn = turnOf(note.direction) + note.angleOffset + degrees;
		return { direction: CutDirection.any, angleOffset: turn % 360 };
	}
	return aimAt(angle + degrees);
}

function swingsOfHand(notes: Note[], color: number, tempo: TempoMap): Swing[] {
	const swings: Swing[] = [];
	for (const note of notes.filter((other) => other.color === color)) {
		const seconds = tempo.seconds(note.beat);
		const latest = swings.at(-1);
		if (latest !== undefined && seconds - latest.seconds < oneSwingSeconds) {
			latest.notes.push(note);
			continue;
		}
		swings.push({ seconds, notes: [note] });
	}
	return swings;
}

/** Collects the new aims of one hand's notes, beginning with those of the selected ones. */
class HandFlow {
	constructor(
		private swings: Swing[],
		private aims: Map<Note, Aim>,
		/** Notes that keep their direction. */
		private fixed: ReadonlySet<Note>
	) {}

	follow(): void {
		const changed = this.swings.flatMap(({ notes }, index) => {
			if (notes.some((note) => this.aims.has(note))) {
				return [index];
			}
			return [];
		});
		changed.forEach((index) => this.keepTogether(this.swings[index].notes));
		for (const index of changed) {
			this.carryOn(index, -1);
			this.carryOn(index, 1);
		}
	}

	private now(note: Note): Note {
		return { ...note, ...this.aims.get(note) };
	}

	/** Notes cut in one swing go on lying along it. */
	private keepTogether(notes: Note[]): void {
		const leaders = notes.filter((note) => this.aims.has(note));
		for (const note of notes) {
			const leader = leaders.find(
				(other) => sameSwing(other, note) && !sameSwing(this.now(other), note)
			);
			if (leader !== undefined && !this.aims.has(note) && !this.fixed.has(note)) {
				this.aims.set(note, this.aims.get(leader) as Aim);
			}
		}
	}

	/** Turns one swing after the other around, until one fits as it is. */
	private carryOn(start: number, step: 1 | -1): void {
		let index = start;
		while (this.breaks(this.swings[index], this.swings[index + step])) {
			index += step;
			for (const note of this.swings[index].notes) {
				if (!isDot(note.direction)) {
					this.aims.set(note, turned(note, 180));
				}
			}
		}
	}

	/** Whether the next swing needs a reset that it did not need before, and may be turned. */
	private breaks(from: Swing, next: Swing | undefined): boolean {
		if (next === undefined || Math.abs(next.seconds - from.seconds) >= resetSeconds) {
			return false;
		}
		if (next.notes.some((note) => this.aims.has(note) || this.fixed.has(note))) {
			return false;
		}
		return from.notes.some((note) =>
			next.notes.some((other) => sameSwing(this.now(note), other) && !sameSwing(note, other))
		);
	}
}

/** The links of a chain lie along its first note, which would no longer fit if it were turned around. */
function chainHeads({ notes, chains }: Beatmap): Set<Note> {
	const keys = new Set(chains.map(({ beat, color, x, y }) => endKey(beat, color, x, y)));
	return new Set(notes.filter(({ beat, color, x, y }) => keys.has(endKey(beat, color, x, y))));
}

/** The selection in a beatmap whose objects have changed but not their number or order. */
function carriedOver(before: Beatmap, after: Beatmap, selection: Selection): Selection {
	return new Set(
		listNames.flatMap((name) => {
			const items = listOf(after, name);
			return listOf(before, name).flatMap((item, index) => {
				if (selection.has(item)) {
					return [items[index]];
				}
				return [];
			});
		})
	);
}

/** Gives each selected note a new aim. Notes around them turn where there would be a new reset. */
export function aimSelected(
	beatmap: Beatmap,
	selection: Selection,
	tempo: TempoMap,
	aimOf: (note: Note) => Aim
): FlowEdit {
	const selected = beatmap.notes.filter((note) => selection.has(note));
	const aims = new Map(selected.map((note) => [note, aimOf(note)]));
	const fixed = chainHeads(beatmap);
	for (const color of new Set(selected.map((note) => note.color))) {
		new HandFlow(swingsOfHand(beatmap.notes, color, tempo), aims, fixed).follow();
	}
	const edit = changeSelected(beatmap, new Set(aims.keys()), (item) => ({
		...item,
		...aims.get(item as Note)
	}));
	return {
		beatmap: edit.beatmap,
		selection: carriedOver(beatmap, edit.beatmap, selection),
		followerCount: aims.size - selected.length
	};
}

/** Like `aimSelected`, for arcs and chains too. */
export function directSelected(
	beatmap: Beatmap,
	selection: Selection,
	tempo: TempoMap,
	direction: number
): FlowEdit {
	const sliders = [...beatmap.arcs, ...beatmap.chains].filter((item) => selection.has(item));
	const directed = setValues(beatmap, new Set(sliders), { direction }).beatmap;
	return aimSelected(directed, carriedOver(beatmap, directed, selection), tempo, () => ({
		direction,
		angleOffset: 0
	}));
}
