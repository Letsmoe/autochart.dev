/**
 * How the sabers of the preview move: like the person whose play the network in `swingNetwork.ts` learned from. Any
 * moment follows from the notes alone, without the moments before.
 */
import { ownCssColor } from './colors';
import { arcPoint } from './arcCurve';
import { cellHeight, cellX, directionOf, hitZ, smoothStep } from './noteMotion';
import { type NetworkSwing, pathAt, swingPath } from './swingNetwork';
import { countUntil, type Hand, type TimedArc, type TimedNote } from './timeline';

export interface Point {
	x: number;
	y: number;
	z: number;
}

/** A way across the lane. */
interface Flat {
	x: number;
	y: number;
}

export interface Swing extends NetworkSwing {
	/** How long before its moment the note was cut; missing where that is not known. */
	early?: number;
	/** Of its note, if that has a colour of its own. */
	ownColor?: string;
	/** An arc from this swing's note to the next one's. */
	arc?: TimedArc;
}

export interface SaberPose {
	grip: Point;
	/** The way the blade points. */
	blade: Point;
	/** The way the top of the saber faces, at a right angle to the blade. */
	top: Point;
}

export interface SaberMovement {
	at(seconds: number): SaberPose;
}

/** Added to a pose's grip and blade. */
type Correction = Pick<SaberPose, 'grip' | 'blade'>;

const origin: Point = { x: 0, y: 0, z: 0 };

// Notes of one hand closer than this are cut in one motion.
const oneMotionSeconds = 0.06;

/** The game counts a cut when the blade touches the note; it is in the note's middle this much later. */
const cutLagSeconds = 0.011;
const bladeLength = 1;
/** How far beside a note's middle, or an arc, the blade may pass. A person is not exact either. */
const noteSlack = 0.14;
const arcSlack = 0.3;
const correctionSeconds = 0.15;
/** The rest of a correction turns the blade. */
const handShareOfCorrection = 0.4;
/** The share of an arc on which the saber gets onto it, and off it again. */
const joiningShare = 0.2;

const restingRight = [0.28, 1.2, 0, -0.1, 0.45, -0.89, 0, 0.89, 0.45];
/** So long away from any cut the hands start and end settling down. */
const settling = { from: 0.6, until: 1.6 };
const sway = { metres: 0.012, radiansPerSecond: 1.7 };

/** Held in front of the player, and never quite still. */
function restingAt(seconds: number): number[] {
	const swayed = sway.metres * Math.sin(seconds * sway.radiansPerSecond);
	return restingRight.map((value, index) => value + swayed * Number(index % 3 === 1));
}

function blended(from: number[], to: number[], share: number): number[] {
	return from.map((value, index) => value + (to[index] - value) * share);
}

function isStill({ x, y }: Flat): boolean {
	return x === 0 && y === 0;
}

function turnedBy({ x, y }: Flat, degrees: number): Flat {
	const turn = (degrees * Math.PI) / 180;
	return {
		x: x * Math.cos(turn) - y * Math.sin(turn),
		y: x * Math.sin(turn) + y * Math.cos(turn)
	};
}

/** A dot is cut back the way the saber came, or downwards at first. */
function cutDirection(direction: Flat, previous: Swing | undefined): Flat {
	if (!isStill(direction)) {
		return direction;
	}
	if (previous === undefined) {
		return { x: 0, y: -1 };
	}
	return { x: -previous.cutX, y: -previous.cutY };
}

function mean(values: number[]): number {
	return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function motionsOf(notes: TimedNote[]): TimedNote[][] {
	const motions: TimedNote[][] = [];
	notes.forEach((timed, index) => {
		if (index === 0 || timed.seconds - notes[index - 1].seconds >= oneMotionSeconds) {
			motions.push([]);
		}
		motions[motions.length - 1].push(timed);
	});
	return motions;
}

function arrowOf({ note }: TimedNote): Flat {
	return turnedBy(directionOf(note.direction), note.angleOffset);
}

function noteSwings(notes: TimedNote[]): Swing[] {
	const swings: Swing[] = [];
	for (const motion of motionsOf(notes)) {
		const arrow = arrowOf(motion[0]);
		const cut = cutDirection(arrow, swings.at(-1));
		swings.push({
			seconds: motion[0].seconds,
			x: mean(motion.map(({ note }) => cellX(note.x))),
			y: mean(motion.map(({ note }) => cellHeight(note.y))),
			cutX: cut.x,
			cutY: cut.y,
			isDot: isStill(arrow),
			arcOut: false,
			arcIn: false
		});
	}
	return swings;
}

function isAt(swing: Swing, seconds: number): boolean {
	return Math.abs(swing.seconds - seconds) < oneMotionSeconds;
}

/** Arcs may end where no note is; the saber goes there all the same. */
function arcEnds(arcs: TimedArc[], swings: Swing[]): Swing[] {
	const open = arcs.filter(({ endSeconds }) => !swings.some((swing) => isAt(swing, endSeconds)));
	return open.map(({ endSeconds, arc }) => {
		const arrow = directionOf(arc.tailDirection);
		const cut = cutDirection(arrow, undefined);
		return {
			seconds: endSeconds,
			x: cellX(arc.tailX),
			y: cellHeight(arc.tailY),
			cutX: cut.x,
			cutY: cut.y,
			isDot: isStill(arrow),
			arcOut: false,
			arcIn: true
		};
	});
}

/** `notes` and `arcs` are one hand's, in time order. */
export function swingsOf(notes: TimedNote[], arcs: TimedArc[] = []): Swing[] {
	const cuts = noteSwings(notes);
	const swings = [...cuts, ...arcEnds(arcs, cuts)];
	swings.sort((first, second) => first.seconds - second.seconds);
	return swings.map((swing, index) => {
		const next = swings[index + 1];
		const starting = arcs.filter(({ seconds }) => isAt(swing, seconds));
		return {
			...swing,
			arcOut: starting.length > 0,
			arcIn: arcs.some(({ endSeconds }) => isAt(swing, endSeconds)),
			arc: starting.find(({ endSeconds }) => next !== undefined && isAt(next, endSeconds))
		};
	});
}

/** Every note of one hand as it is cut, the dots of one motion in the swing's direction. */
export function cutsOf(notes: TimedNote[], swings: Swing[]): Swing[] {
	return notes.map((timed) => {
		const swing = swings[countUntil(swings, timed.seconds, (candidate) => candidate.seconds) - 1];
		const cut = {
			...swing,
			seconds: timed.seconds,
			x: cellX(timed.note.x),
			y: cellHeight(timed.note.y),
			ownColor: ownCssColor(timed.note)
		};
		const arrow = arrowOf(timed);
		if (!isStill(arrow)) {
			cut.cutX = arrow.x;
			cut.cutY = arrow.y;
		}
		return cut;
	});
}

function mirrored(swings: Swing[]): Swing[] {
	return swings.map((swing) => ({ ...swing, x: -swing.x, cutX: -swing.cutX }));
}

function plus(first: Point, second: Point, factor = 1): Point {
	return {
		x: first.x + second.x * factor,
		y: first.y + second.y * factor,
		z: first.z + second.z * factor
	};
}

function dot(first: Point, second: Point): number {
	return first.x * second.x + first.y * second.y + first.z * second.z;
}

function unit(point: Point): Point {
	return plus(origin, point, 1 / Math.max(1e-6, Math.sqrt(dot(point, point))));
}

/** The pose for a blade of any length and a top that isn't at a right angle to it yet. */
function squaredPose(grip: Point, along: Point, leaning: Point): SaberPose {
	const blade = unit(along);
	return { grip, blade, top: unit(plus(leaning, blade, -dot(leaning, blade))) };
}

function poseFrom([gripX, gripY, gripZ, x, y, z, topX, topY, topZ]: number[]): SaberPose {
	const grip = { x: gripX, y: gripY, z: gripZ };
	return squaredPose(grip, { x, y, z }, { x: topX, y: topY, z: topZ });
}

/** What hand and blade have to move by so that the blade passes a point within the slack. */
function correctionTowards({ grip, blade }: SaberPose, point: Point, slack: number): Correction {
	const reach = plus(point, grip, -1);
	const along = Math.min(bladeLength, Math.max(bladeLength / 2, dot(reach, blade)));
	const missing = plus(reach, blade, -along);
	const distance = Math.sqrt(dot(missing, missing));
	const needed = 1 - slack / Math.max(slack, distance);
	return {
		grip: plus(origin, missing, needed * handShareOfCorrection),
		blade: plus(origin, missing, (needed * (1 - handShareOfCorrection)) / along)
	};
}

function corrected(pose: SaberPose, correction: Correction, share: number): SaberPose {
	const grip = plus(pose.grip, correction.grip, share);
	return squaredPose(grip, plus(pose.blade, correction.blade, share), pose.top);
}

/** The movement of one saber through a level. */
export class SaberPath implements SaberMovement {
	private readonly swings: Swing[];
	private readonly others: Swing[];
	private readonly paths = new Map<number, Float32Array>();
	private readonly corrections = new Map<number, Correction>();
	private readonly side: number;

	constructor(
		swings: Swing[],
		others: Swing[],
		private readonly hand: Hand
	) {
		this.swings = swings;
		this.others = others;
		this.side = 1;
		if (hand === 'left') {
			this.swings = mirrored(swings);
			this.others = mirrored(others);
			this.side = -1;
		}
	}

	at(moment: number): SaberPose {
		const { grip, blade, top } = this.rightHanded(moment);
		const placed = ({ x, y, z }: Point) => ({ x: x * this.side, y, z });
		return { grip: placed(grip), blade: placed(blade), top: placed(top) };
	}

	private rightHanded(moment: number): SaberPose {
		if (this.swings.length === 0) {
			return poseFrom(restingAt(moment));
		}
		return this.onNotes(this.onArc(this.freePose(moment), moment), moment);
	}

	private countUntil(moment: number): number {
		return countUntil(this.swings, moment, (swing) => swing.seconds);
	}

	private pathOf(index: number): Float32Array {
		let path = this.paths.get(index);
		if (path === undefined) {
			path = swingPath(this.swings, index, this.others, this.hand === 'right');
			this.paths.set(index, path);
		}
		return path;
	}

	private pathPose(index: number, seconds: number): number[] {
		const away = seconds - this.swings[index].seconds;
		const share = (Math.abs(away) - settling.from) / (settling.until - settling.from);
		return blended(pathAt(this.pathOf(index), away), restingAt(seconds), smoothStep(share));
	}

	/** Between two cuts, the paths of both are blended. */
	private freePose(moment: number): SaberPose {
		const seconds = moment + cutLagSeconds;
		const next = this.countUntil(seconds);
		if (next === 0) {
			return poseFrom(this.pathPose(0, seconds));
		}
		const before = this.pathPose(next - 1, seconds);
		if (next === this.swings.length) {
			return poseFrom(before);
		}
		const after = this.pathPose(next, seconds);
		const start = this.swings[next - 1].seconds;
		const share = smoothStep((seconds - start) / (this.swings[next].seconds - start));
		return poseFrom(blended(before, after, share));
	}

	private onNotes(pose: SaberPose, moment: number): SaberPose {
		const next = this.countUntil(moment);
		const nearest = [next - 1, next].filter((index) => this.swings[index] !== undefined);
		return nearest.reduce((led, index) => {
			const away = Math.abs(moment - this.swings[index].seconds);
			const share = smoothStep(1 - away / this.correctionReach(next));
			return corrected(led, this.correctionOf(index), share);
		}, pose);
	}

	private correctionOf(index: number): Correction {
		let correction = this.corrections.get(index);
		if (correction === undefined) {
			const { seconds, x, y } = this.swings[index];
			correction = correctionTowards(this.freePose(seconds), { x, y, z: hitZ }, noteSlack);
			this.corrections.set(index, correction);
		}
		return correction;
	}

	/** Shorter between quick notes, so that one correction ends before the next note. */
	private correctionReach(next: number): number {
		const [before, after] = [this.swings[next - 1], this.swings[next]];
		if (before === undefined || after === undefined) {
			return correctionSeconds;
		}
		return Math.min(correctionSeconds, after.seconds - before.seconds);
	}

	private onArc(pose: SaberPose, moment: number): SaberPose {
		const timed = this.swings[this.countUntil(moment) - 1]?.arc;
		if (timed === undefined) {
			return pose;
		}
		const share = (moment - timed.seconds) / (timed.endSeconds - timed.seconds);
		const joined = smoothStep(Math.min(share, 1 - share) / joiningShare);
		const { x, y } = arcPoint(timed.arc, Math.min(1, Math.max(0, share)));
		const point = { x: x * this.side, y, z: hitZ };
		return corrected(pose, correctionTowards(pose, point, arcSlack), joined);
	}
}
