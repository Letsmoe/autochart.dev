/** What one hand cannot do: two swings at once, or the same one twice. */
import type { Note } from '#lib/level/index.ts';
import { angleBetween, cutAngle } from '#lib/rating/swings.ts';
import type { Hint, HintRule } from './hint';
import {
	handName,
	isSamePlace,
	sameMomentSeconds,
	touchingMetres,
	wayBetween,
	type Check,
	type JudgedLevel,
	type Timed
} from './judgedLevel';

/** After a break this long, a hand has drawn back and may swing the same way again. */
export const resetSeconds = 1.8;
const quickRepeatSeconds = 0.6;
const tooFastSeconds = 0.09;
/** How far beside its line a swing still hits a note, in cells. */
const reachOfSwing = 0.5;
/** Notes with a gap between them may lie a little aslant to the cut. */
const windowCells = 2;
const windowDegrees = 27;

/** Whether two cuts in a row swing the same way, which needs a reset in between. */
export function sameSwing(first: Note, second: Note): boolean {
	const [firstAngle, secondAngle] = [cutAngle(first), cutAngle(second)];
	if (firstAngle === undefined || secondAngle === undefined) {
		return false;
	}
	return angleBetween(firstAngle, secondAngle) < 90;
}

/** Whether a cut in this direction, either way, passes through both places. */
function reachesBoth(first: Note, second: Note, angle: number): boolean {
	const distance = Math.hypot(second.x - first.x, second.y - first.y);
	const way = angleBetween(wayBetween(first, second), angle);
	const aslant = Math.min(way, 180 - way);
	if (distance >= windowCells && aslant <= windowDegrees) {
		return true;
	}
	return distance * Math.sin((aslant * Math.PI) / 180) <= reachOfSwing;
}

/** Whether both lie along the way they are cut, and are cut the same way. Dots are cut any way. */
function isOneSwing(first: Note, second: Note, gap: number): boolean {
	const angles = [first, second].flatMap((note) => {
		const angle = cutAngle(note);
		if (angle === undefined) {
			return [];
		}
		// The offset may also turn a note's look only
		return [[angle, angle - note.angleOffset]];
	});
	const lies = (ways: number[]) => ways.some((angle) => reachesBoth(first, second, angle));
	if (angles.length === 2 && !sameSwing(first, second)) {
		return false;
	}
	// Within a slider, the saber may bend from one to the other
	if (gap >= sameMomentSeconds) {
		return angles.length === 0 || angles.some(lies);
	}
	return angles.every(lies);
}

/** The notes of a hand so far, as far as they matter for the next one. */
interface Swing {
	latest: Timed<Note>;
	/** Undefined while only dots have come, which are cut any way. */
	angle: number | undefined;
}

/** A dot is cut the way the hand swings back. */
function swingAfter(before: Swing | undefined, next: Timed<Note>): Swing {
	const angle = cutAngle(next.item);
	if (angle !== undefined || before?.angle === undefined) {
		return { latest: next, angle };
	}
	if (next.seconds - before.latest.seconds >= resetSeconds) {
		return { latest: next, angle: undefined };
	}
	return { latest: next, angle: before.angle + 180 };
}

class HandCheck {
	readonly hints: Hint[] = [];
	private swing: Swing | undefined;

	constructor(private readonly level: JudgedLevel) {}

	add(next: Timed<Note>): void {
		const before = this.swing;
		if (before === undefined) {
			this.swing = swingAfter(undefined, next);
			return;
		}
		const gap = next.seconds - before.latest.seconds;
		if (gap < tooFastSeconds) {
			this.addWithin(before.latest, next, gap);
			this.swing = { latest: next, angle: before.angle ?? cutAngle(next.item) };
			return;
		}
		this.swing = swingAfter(before, next);
		const isRepeated =
			before.angle !== undefined &&
			this.swing.angle !== undefined &&
			angleBetween(before.angle, this.swing.angle) < 90;
		if (isRepeated && gap < quickRepeatSeconds) {
			this.report(
				'sameSwing',
				before.latest,
				next,
				'the same swing twice without time to draw back'
			);
		}
	}

	/** For notes so close that they have to be one swing. */
	private addWithin(before: Timed<Note>, next: Timed<Note>, gap: number): void {
		if (isSamePlace(before.item, next.item)) {
			// Those that touch are reported as such
			if (gap * this.level.speedAt(next.seconds) >= touchingMetres) {
				this.reportFast(before, next, gap);
			}
			return;
		}
		if (isOneSwing(before.item, next.item, gap)) {
			return;
		}
		if (gap < sameMomentSeconds || sameSwing(before.item, next.item)) {
			this.report('oneSwing', before, next, 'notes of one moment that one swing cannot reach');
			return;
		}
		this.reportFast(before, next, gap);
	}

	private reportFast(before: Timed<Note>, next: Timed<Note>, gap: number): void {
		this.report('tooFast', before, next, `two cuts within ${Math.round(gap * 1000)} ms`);
	}

	private report(rule: HintRule, before: Timed<Note>, next: Timed<Note>, text: string): void {
		this.hints.push({
			rule,
			beat: next.item.beat,
			message: `${handName(next.item)} hand: ${text}.`,
			objects: { notes: [before.item, next.item] }
		});
	}
}

export const oneHand: Check = (level) => {
	const hands = new Map<number, HandCheck>();
	for (const note of level.notes) {
		const hand = hands.get(note.item.color) || new HandCheck(level);
		hands.set(note.item.color, hand);
		hand.add(note);
	}
	return [...hands.values()].flatMap(({ hints }) => hints);
};
