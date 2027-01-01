/** What one hand does in a difficulty, as swings with how much each asks of the player. */
import { CutDirection, isDot, isPreciseDirection, turnOf, type Note } from '#lib/level/index.ts';

export interface TimedNote {
	note: Note;
	seconds: number;
}

export interface Swing {
	seconds: number;
	/** Seconds since the hand's swing before. */
	gap: number;
	/** Degrees between this cut and the way the hand would swing back by itself. */
	turn: number;
	/** Grid cells between the notes of this swing and of the one before. */
	distance: number;
	/** Degrees between this cut and a plain cut up or down. */
	tilt: number;
	noteCount: number;
}

interface Motion {
	seconds: number;
	x: number;
	y: number;
	angle: number | undefined;
	noteCount: number;
}

/** Notes of one hand closer than this are cut in one swing. */
const oneSwingSeconds = 0.06;
/** Faster than anybody swings; closer notes count as this far apart. */
const shortestGap = 0.05;
const longestGap = 4;
const downwards = 270;

/** Degrees counterclockwise from "to the right". */
const cutAngles: Partial<Record<number, number>> = {
	[CutDirection.right]: 0,
	[CutDirection.upRight]: 45,
	[CutDirection.up]: 90,
	[CutDirection.upLeft]: 135,
	[CutDirection.left]: 180,
	[CutDirection.downLeft]: 225,
	[CutDirection.down]: downwards,
	[CutDirection.downRight]: 315
};

export function angleBetween(first: number, second: number): number {
	const difference = Math.abs(first - second) % 360;
	return Math.min(difference, 360 - difference);
}

/** Degrees counterclockwise from "to the right", or undefined for a dot. */
export function cutAngle(note: Note): number | undefined {
	let angle = cutAngles[note.direction];
	if (isPreciseDirection(note.direction) && !isDot(note.direction)) {
		angle = downwards + turnOf(note.direction);
	}
	if (angle === undefined) return undefined;
	return angle + note.angleOffset;
}

function startMotion({ note, seconds }: TimedNote): Motion {
	return { seconds, x: note.x, y: note.y, angle: cutAngle(note), noteCount: 1 };
}

function addToMotion(motion: Motion, { note }: TimedNote): void {
	motion.noteCount++;
	motion.x += (note.x - motion.x) / motion.noteCount;
	motion.y += (note.y - motion.y) / motion.noteCount;
	if (motion.angle === undefined) motion.angle = cutAngle(note);
}

function motionsOf(notes: TimedNote[], swingSeconds: number): Motion[] {
	const motions: Motion[] = [];
	for (const timed of notes) {
		const latest = motions.at(-1);
		if (latest !== undefined && timed.seconds - latest.seconds < swingSeconds) {
			addToMotion(latest, timed);
			continue;
		}
		motions.push(startMotion(timed));
	}
	return motions;
}

/**
 * `notes` are one hand's, in time order; those within `swingSeconds` are one swing. A dot is cut the way the hand
 * swings back.
 */
export function swingsOf(notes: TimedNote[], swingSeconds = oneSwingSeconds): Swing[] {
	let previous: Motion | undefined;
	let returning = downwards;
	return motionsOf(notes, swingSeconds).map((motion) => {
		let gap = longestGap;
		let distance = 0;
		if (previous !== undefined) {
			gap = Math.min(longestGap, Math.max(shortestGap, motion.seconds - previous.seconds));
			distance = Math.hypot(motion.x - previous.x, motion.y - previous.y);
		}
		let angle = returning;
		if (motion.angle !== undefined) angle = motion.angle;
		const turn = angleBetween(angle, returning);
		const tilt = Math.min(angleBetween(angle, 90), angleBetween(angle, downwards));
		previous = motion;
		returning = angle + 180;
		const { seconds, noteCount } = motion;
		return { seconds, gap, turn, distance, tilt, noteCount };
	});
}
