/** What the hands do to each other, and bombs to both. */
import type { Bomb, Note } from '#lib/level/index.ts';
import { angleBetween, cutAngle } from '#lib/rating/swings.ts';
import type { Hint } from './hint';
import {
	handName,
	isSamePlace,
	sameMomentSeconds,
	wayBetween,
	type Check,
	type Timed
} from './judgedLevel';

/** What rounding may add. */
const slack = 0.01;
const clapCells = 3;
const clapDegrees = 45;
/** How far a note in a cut's way may be, in cells, and how far beside it, in degrees. */
const waysIn = [
	{ cells: 1, degrees: 45 },
	{ cells: 2, degrees: 15 }
];
/** How long before and after its note a saber is still on its way. */
const windUpSeconds = 0.2;
const followSeconds = 0.35;

interface Cell {
	x: number;
	y: number;
}

function cellsBetween(first: Cell, second: Cell): number {
	return Math.hypot(second.x - first.x, second.y - first.y);
}

/** Whether the cut of the first note goes on towards the other place. */
function headsFor(note: Note, place: Cell, degrees: number): boolean {
	const angle = cutAngle(note);
	return angle !== undefined && angleBetween(angle, wayBetween(note, place)) <= degrees + slack;
}

function isClap(left: Note, right: Note): boolean {
	return (
		cellsBetween(left, right) < clapCells &&
		headsFor(left, right, clapDegrees) &&
		headsFor(right, left, clapDegrees)
	);
}

/** Whether the saber passes the other note before it reaches its own. */
function isInWay(note: Note, other: Note): boolean {
	const angle = cutAngle(note);
	if (angle === undefined) {
		return false;
	}
	const distance = cellsBetween(note, other);
	const aside = angleBetween(angle, wayBetween(other, note));
	return waysIn.some(({ cells, degrees }) => distance <= cells + slack && aside <= degrees + slack);
}

function pairHint(first: Note, second: Note): Hint | undefined {
	if (isSamePlace(first, second)) {
		return undefined;
	}
	const common = { beat: first.beat, objects: { notes: [first, second] } };
	if (isClap(first, second)) {
		return { ...common, rule: 'handClap', message: 'Both sabers swing into each other.' };
	}
	const [blocked] = [first, second].filter((note) => {
		const [other] = [first, second].filter((candidate) => candidate !== note);
		return isInWay(note, other);
	});
	if (blocked === undefined) {
		return undefined;
	}
	const message = `${handName(blocked)} hand: a note of the other hand is in the way.`;
	return { ...common, rule: 'blockedPath', message };
}

/** At most one hint for a moment. */
function momentHint(moment: Timed<Note>[]): Hint[] {
	const notes = moment.map(({ item }) => item);
	for (const first of notes) {
		for (const second of notes) {
			if (first.color >= second.color) {
				continue;
			}
			const hint = pairHint(first, second);
			if (hint !== undefined) {
				return [hint];
			}
		}
	}
	return [];
}

export const togetherInTime: Check = ({ notes }) => {
	const moments: Timed<Note>[][] = [];
	for (const note of notes) {
		const latest = moments.at(-1);
		if (latest !== undefined && note.seconds - latest[0].seconds < sameMomentSeconds) {
			latest.push(note);
			continue;
		}
		moments.push([note]);
	}
	return moments.flatMap(momentHint);
};

/** Whether the bomb lies where the saber comes from or goes to around the note, `gap` seconds after it. */
export function isInSwing(note: Note, bomb: Bomb, gap: number): boolean {
	const angle = cutAngle(note);
	if (angle === undefined || gap < -windUpSeconds || gap > followSeconds) {
		return false;
	}
	let way = angle;
	if (gap < 0) {
		way += 180;
	}
	const distance = cellsBetween(note, bomb);
	const aside = angleBetween(way, wayBetween(note, bomb));
	return distance > slack && distance < 1.5 && aside < 22.5;
}

export const bombsInSwings: Check = (level) => {
	let first = 0;
	return level.bombs.flatMap(({ item: bomb, seconds }): Hint[] => {
		while (first < level.notes.length && level.notes[first].seconds < seconds - followSeconds) {
			first++;
		}
		for (let index = first; index < level.notes.length; index++) {
			const { item: note, seconds: noteSeconds } = level.notes[index];
			if (noteSeconds > seconds + windUpSeconds) {
				break;
			}
			if (isInSwing(note, bomb, seconds - noteSeconds) && level.isSameSide(note.beat, bomb.beat)) {
				const message = `${handName(note)} hand: the swing goes through a bomb.`;
				const objects = { notes: [note], bombs: [bomb] };
				return [{ rule: 'bombInSwing', beat: bomb.beat, message, objects }];
			}
		}
		return [];
	});
};
