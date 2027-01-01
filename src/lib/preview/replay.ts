/**
 * A recorded play in the space of the preview, where z points towards the player and the rows have fixed heights.
 * For left-handed players the game mirrors the level; their play is mirrored back onto it.
 */
import { ownCssColor } from './colors';
import { recordedColumn, recordedRow, type Note } from '#lib/level/index.ts';
import type {
	Frame,
	PlayEvent,
	Pose,
	Recording,
	Rotation,
	Vector
} from '#lib/shared/rankings/recording.ts';
import { cellHeight, cellX } from './noteMotion';
import type { Point, SaberMovement, SaberPose, Swing } from './saberMotion';
import { countUntil, handOf, hands, type Hand, type TimedNote } from './timeline';

const lastColumn = 3;
/** What rounding may move the time of a note by. */
const sameNoteSeconds = 0.02;
/** How long a missed note can still be seen flying past. */
export const passingSeconds = 0.5;
/** Around a cut, to see which way the blade goes. */
const cutSpan = { before: 0.02, after: 0.01 };
const headSmoothing = [-0.12, -0.06, 0, 0.06, 0.12];

const ahead: Vector = [0, 0, 1];
const upwards: Vector = [0, 1, 0];

export interface HeadPose {
	position: Point;
	/** The way the player looks. */
	ahead: Point;
	top: Point;
}

export interface Tally {
	seconds: number;
	combo: number;
	missCount: number;
}

function mixed<Values extends number[]>(first: Values, second: Values, share: number): Values {
	return first.map((value, index) => value + (second[index] - value) * share) as Values;
}

/** The short way round, since a rotation and its negative are the same. */
function mixedRotation(first: Rotation, second: Rotation, share: number): Rotation {
	const alike = first.reduce((sum, part, index) => sum + part * second[index], 0);
	let nearer = second;
	if (alike < 0) nearer = second.map((part) => -part) as Rotation;
	const between = mixed(first, nearer, share);
	const length = Math.hypot(...between);
	return between.map((part) => part / length) as Rotation;
}

function rotated([x, y, z, w]: Rotation, [a, b, c]: Vector): Vector {
	const [crossX, crossY, crossZ] = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)];
	return [
		a + w * crossX + y * crossZ - z * crossY,
		b + w * crossY + z * crossX - x * crossZ,
		c + w * crossZ + x * crossY - y * crossX
	];
}

function median(values: number[]): number {
	const sorted = values.toSorted((first, second) => first - second);
	return sorted[sorted.length >> 1] || 0;
}

function unmirrored(event: PlayEvent): PlayEvent {
	return { ...event, x: lastColumn - event.x, color: 1 - event.color };
}

function meanPoint(points: Point[]): Point {
	const mean = (axis: keyof Point) =>
		points.reduce((sum, point) => sum + point[axis], 0) / points.length;
	return { x: mean('x'), y: mean('y'), z: mean('z') };
}

/** Combo and misses after everything that happened, in order. */
export function talliesOf(events: PlayEvent[]): Tally[] {
	const inOrder = events
		.filter(({ kind }) => kind !== 'wallEnd')
		.toSorted((first, second) => first.seconds - second.seconds);
	let combo = 0;
	let missCount = 0;
	return inOrder.map(({ kind, seconds }) => {
		combo++;
		if (kind !== 'cut') combo = 0;
		if (kind === 'miss' || kind === 'badCut') missCount++;
		return { seconds, combo, missCount };
	});
}

export class Replay {
	readonly movements: Record<Hand, SaberMovement>;
	readonly cuts: Record<Hand, Swing[]> = { left: [], right: [] };
	private readonly frames: Frame[];
	private readonly side: number = 1;
	/** The game sets the rows by the player's height. */
	private readonly lift: number;
	private readonly cutSeconds = new Map<TimedNote, number>();

	/** `notes` are those of the played difficulty, in time order, and `laneAt` their sides in degrees clockwise. */
	constructor(
		recording: Recording,
		notes: TimedNote[],
		private readonly laneAt: (beat: number) => number = () => 0
	) {
		this.frames = recording.frames;
		let events = recording.events;
		let recordedSabers: Record<Hand, number> = { left: 0, right: 1 };
		if (recording.head.isLeftHanded) {
			this.side = -1;
			events = events.map(unmirrored);
			recordedSabers = { left: 1, right: 0 };
		}
		const clean = events.filter(({ kind, isLink }) => kind === 'cut' && !isLink);
		this.lift = median(
			clean.map((event) => {
				const { y } = this.noteOf(event, notes)?.note || event;
				return cellHeight(y) - event.cutPoint[1];
			})
		);
		const movementOf = (saber: number) => ({
			at: (seconds: number) => this.saberAt(saber, seconds)
		});
		this.movements = {
			left: movementOf(recordedSabers.left),
			right: movementOf(recordedSabers.right)
		};
		this.takeCuts(events, notes);
	}

	/** When a note is out of sight. */
	goneAt(timed: TimedNote): number {
		const cut = this.cutSeconds.get(timed);
		if (cut === undefined) return timed.seconds + passingSeconds;
		return cut;
	}

	/** Averaged over a moment, since every twitch of a head shakes the whole picture. */
	headAt(seconds: number): HeadPose {
		const poses = headSmoothing.map((offset) => {
			const pose = this.poseAt(seconds + offset, (frame) => frame.head);
			return {
				position: this.placed(pose.position, this.lift),
				ahead: this.placed(rotated(pose.rotation, ahead)),
				top: this.placed(rotated(pose.rotation, upwards))
			};
		});
		return {
			position: meanPoint(poses.map((pose) => pose.position)),
			ahead: meanPoint(poses.map((pose) => pose.ahead)),
			top: meanPoint(poses.map((pose) => pose.top))
		};
	}

	private placed([x, y, z]: Vector, lift = 0): Point {
		return { x: x * this.side, y: y + lift, z: -z };
	}

	private saberAt(saber: number, seconds: number): SaberPose {
		const { position, rotation } = this.poseAt(seconds, (frame) => frame.sabers[saber]);
		return {
			grip: this.placed(position, this.lift),
			blade: this.placed(rotated(rotation, ahead)),
			top: this.placed(rotated(rotation, upwards))
		};
	}

	private poseAt(seconds: number, poseOf: (frame: Frame) => Pose): Pose {
		const next = countUntil(this.frames, seconds, (frame) => frame.seconds);
		const before = this.frames[Math.max(0, next - 1)];
		const after = this.frames[Math.min(this.frames.length - 1, next)];
		const [first, second] = [poseOf(before), poseOf(after)];
		if (before.seconds === after.seconds || seconds < before.seconds) return first;
		const share = (seconds - before.seconds) / (after.seconds - before.seconds);
		return {
			position: mixed(first.position, second.position, share),
			rotation: mixedRotation(first.rotation, second.rotation, share)
		};
	}

	private takeCuts(events: PlayEvent[], notes: TimedNote[]): void {
		for (const event of events) {
			const isCut = event.kind === 'cut' || event.kind === 'badCut';
			if (!isCut || event.isLink) continue;
			const timed = this.noteOf(event, notes);
			if (timed === undefined) continue;
			this.cutSeconds.set(timed, event.seconds);
			const early = timed.seconds - event.seconds;
			this.cuts[timed.hand].push({ ...this.cutOf(event.seconds, timed), early });
		}
		for (const hand of hands) {
			this.cuts[hand].sort((first, second) => first.seconds - second.seconds);
		}
	}

	private noteOf(event: PlayEvent, notes: TimedNote[]): TimedNote | undefined {
		const first = countUntil(notes, event.noteSeconds - sameNoteSeconds, (timed) => timed.seconds);
		const end = countUntil(notes, event.noteSeconds + sameNoteSeconds, (timed) => timed.seconds);
		return notes.slice(first, end).find(({ hand, note }) => {
			const isSamePlace = this.columnOf(note) === event.x && recordedRow(note.y) === event.y;
			return hand === handOf(event.color) && isSamePlace;
		});
	}

	/** As the recording has it, after being mirrored back. */
	private columnOf({ x }: Note): number {
		if (this.side === 1) return recordedColumn(x);
		return lastColumn - recordedColumn(lastColumn - x);
	}

	/** In the direction in which the end of the blade really went, as seen from the note's side. */
	private cutOf(seconds: number, { hand, note }: TimedNote): Swing {
		const turn = (this.laneAt(note.beat) * Math.PI) / 180;
		const tipAt = (moment: number) => {
			const { grip, blade } = this.movements[hand].at(moment);
			const [tipX, tipZ] = [grip.x + blade.x, grip.z + blade.z];
			return { x: tipX * Math.cos(turn) + tipZ * Math.sin(turn), y: grip.y + blade.y };
		};
		const [from, to] = [tipAt(seconds - cutSpan.before), tipAt(seconds + cutSpan.after)];
		const length = Math.max(1e-6, Math.hypot(to.x - from.x, to.y - from.y));
		return {
			seconds,
			x: cellX(note.x),
			y: cellHeight(note.y),
			ownColor: ownCssColor(note),
			cutX: (to.x - from.x) / length,
			cutY: (to.y - from.y) / length,
			isDot: false,
			arcOut: false,
			arcIn: false
		};
	}
}
