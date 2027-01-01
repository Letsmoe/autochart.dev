/**
 * How notes travel, as the game moves them: they rush in from afar, then jump towards the player at the note jump
 * speed while rising from the floor to their row. The player stands at the origin and looks along negative z.
 */
import { CutDirection, isDot, isPreciseDirection, turnOf } from '#lib/level/index.ts';

export const laneWidth = 0.6;
/** Where along z a note is cut. */
export const hitZ = -1;
const centerColumn = 1.5;
const startHeight = 0.25;
const rowHeights = [0.85, 1.4, 1.9];
/** Of the line on which Mapping Extensions puts all other rows, also those between two of the grid. */
const lowestOtherRow = 0.9;
export const rowSpacing = 0.5;

const longestHalfJumpBeats = 4;
const shortestHalfJumpBeats = 0.25;
const maxHalfJumpDistance = 17.999;
const defaultNoteJumpSpeed = 10;
const moveInSpeed = 100;
export const moveInSeconds = 0.7;
const turnShareOfJump = 0.2;

export interface Jump {
	/** Metres per second. */
	speed: number;
	/** How long before its moment a note starts its jump. */
	halfSeconds: number;
}

/** The game halves the jump until it is short enough, then adds the difficulty's offset. */
export function jumpOf(noteJumpSpeed: number, offsetBeats: number, beatsPerMinute: number): Jump {
	let speed = noteJumpSpeed;
	if (!(speed > 0)) {
		speed = defaultNoteJumpSpeed;
	}
	let beatSeconds = 60 / beatsPerMinute;
	if (!(beatSeconds > 0) || !Number.isFinite(beatSeconds)) {
		beatSeconds = 0.5;
	}
	let halfJumpBeats = longestHalfJumpBeats;
	while (speed * beatSeconds * halfJumpBeats > maxHalfJumpDistance && halfJumpBeats > 0.01) {
		halfJumpBeats /= 2;
	}
	halfJumpBeats = Math.max(shortestHalfJumpBeats, halfJumpBeats + offsetBeats);
	return { speed, halfSeconds: halfJumpBeats * beatSeconds };
}

export interface Direction {
	x: number;
	y: number;
}

const diagonal = Math.SQRT1_2;

/** The way the saber moves for each cut direction, x to the right and y up; zero for a dot. */
export const directions: Direction[] = [
	{ x: 0, y: 1 },
	{ x: 0, y: -1 },
	{ x: -1, y: 0 },
	{ x: 1, y: 0 },
	{ x: -diagonal, y: diagonal },
	{ x: diagonal, y: diagonal },
	{ x: -diagonal, y: -diagonal },
	{ x: diagonal, y: -diagonal },
	{ x: 0, y: 0 }
];

export function directionOf(direction: number): Direction {
	if (isPreciseDirection(direction) && !isDot(direction)) {
		const turn = inRadians(turnOf(direction));
		return { x: Math.sin(turn), y: -Math.cos(turn) };
	}
	const found = directions[direction];
	if (found === undefined) {
		return directions[CutDirection.any];
	}
	return found;
}

function inRadians(degrees: number): number {
	return (degrees * Math.PI) / 180;
}

/** A place in the grid. */
export interface Cell {
	x: number;
	y: number;
}

export function cellX(column: number): number {
	return (column - centerColumn) * laneWidth;
}

/** Height of a note's centre when it is cut. */
export function cellHeight(row: number): number {
	const height = rowHeights[row];
	if (height === undefined) {
		return lowestOtherRow + row * rowSpacing;
	}
	return height;
}

/** Behind the place where notes are cut for times below 0. */
export function noteZ(secondsUntilHit: number, jump: Jump): number {
	const jumping = Math.min(secondsUntilHit, jump.halfSeconds);
	const movingIn = secondsUntilHit - jumping;
	return hitZ - jumping * jump.speed - movingIn * moveInSpeed;
}

/** 0 when a note starts its jump, 1 when it is cut and 2 when it lands behind the player. */
export function jumpShare(secondsUntilHit: number, jump: Jump): number {
	return Math.max(0, 1 - secondsUntilHit / jump.halfSeconds);
}

/** Notes are thrown up from the floor and reach the top of their arc at the player. */
export function risenHeight(hitHeight: number, secondsUntilHit: number, jump: Jump): number {
	const remaining = 1 - Math.min(1, jumpShare(secondsUntilHit, jump));
	return hitHeight - (hitHeight - startHeight) * remaining ** 2;
}

export function smoothStep(share: number): number {
	const clamped = Math.min(1, Math.max(0, share));
	return clamped * clamped * (3 - 2 * clamped);
}

/** The turn of a note whose arrow points down when unturned. */
export function cutTurn(cut: Direction): number {
	return Math.atan2(cut.x, -cut.y);
}

/** Notes start their jump upright and turn into their cut direction. In radians around z. */
export function noteTurn(
	direction: number,
	angleOffset: number,
	secondsUntilHit: number,
	jump: Jump
): number {
	const turn = inRadians(turnOf(direction) + angleOffset);
	return turn * smoothStep(jumpShare(secondsUntilHit, jump) / turnShareOfJump);
}
