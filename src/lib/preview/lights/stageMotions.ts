/**
 * How the moving parts of the measured stages move. All numbers are the game's own, in degrees, metres and seconds;
 * chance follows from the moment of an event, so that every moment looks the same each time it is shown.
 */
import { countUntil } from '../timeline';
import { chance, ringDistance, type MotionEvent } from './motion';
import type { Axis } from './stageLights';

/** The game moves its rings in steps of this many seconds. */
const stepSeconds = 1 / 30;
const degreesPerValue = 20;
const fullTurn = 360;
/** Salts of the chances that all pairs of lasers share, and that each has for itself. */
const sharedSalt = 3;
const startSalt = 11;
const directionSalt = 211;

/** 0 twists by a share of `twist`, 1 also the other way, 2 fully or not at all. */
export type TwistKind = 0 | 1 | 2;

export interface RingTurn {
	event: number;
	/** What an event turns the first ring by, one way or the other. */
	degrees: number;
	/** The most each ring is turned further than the one before it. */
	twist: number;
	twistKind: TwistKind;
	/** How many rings a turn reaches with every step. */
	ringsPerStep: number;
	/** Share of the remaining turn covered in a second of steps. */
	rate: number;
}

export interface RingZoom {
	event: number;
	near: number;
	far: number;
	rate: number;
}

export interface RingSet {
	path: string;
	/** The distance between two rings before the first event. */
	step: number;
	/** Where the first ring stands before the first event, and how much further each next one is turned. */
	start: number;
	startStep: number;
	turn?: RingTurn;
	zoom?: RingZoom;
}

interface EventMotion {
	event: number;
	/** The same for the two sides of a pair, which share their chances. */
	number: number;
}

export interface LaserMotion extends EventMotion {
	/** -1 for the side that mirrors the other. */
	sign: number;
	/** Its angle while it rests. */
	start: number;
	/** Set where all lasers turn alike, this much apart. */
	aligned?: number;
	/** An event type that switches between turning alike, `offset` apart, and turning by chance. */
	alignedBy?: number;
	offset?: number;
}

export interface SpinMotion extends EventMotion {
	speed: number;
}

export interface SwayMotion extends EventMotion {
	sign: number;
	start: number;
}

/** Swings like a pendulum, evenly up and down. Lasers that swing with the same events share their chance. */
export interface PendulumMotion {
	event: number;
	/** -1 for the side that mirrors the other. */
	sign: number;
	/** How far it swings to either way. */
	degrees: number;
	/** How far it is behind the first of its row, in degrees of a full swing. */
	behind: number;
}

/** What a group's events say about a lamp's place: the event's own value and the lamp's share of the spread. */
export interface LampMove {
	distance: number;
	spread: number;
}

export interface StageMotions {
	/** In degrees around the track. */
	ringAngle(set: RingSet, ring: number): number;
	/** The distance between two rings. */
	ringStep(set: RingSet): number;
	/** In degrees, the rest angle included. */
	laserAngle(laser: LaserMotion): number;
	/** In degrees. */
	spinAngle(spin: SpinMotion): number;
	/** How far from one end of its way to the other, from 0 to 1. */
	swayShare(sway: SwayMotion): number;
	/** In degrees. */
	pendulumAngle(pendulum: PendulumMotion): number;
	/** In degrees; undefined before the first event, while the lamp is as the stage has it. */
	lampTurn(group: number, lamp: number, axis: Axis): number | undefined;
	lampMove(group: number, lamp: number, axis: Axis): LampMove | undefined;
}

const secondsOf = (event: MotionEvent) => event.seconds;

function latestOf(events: readonly MotionEvent[], seconds: number): MotionEvent | undefined {
	return events[countUntil(events, seconds, secondsOf) - 1];
}

function directionOf(seconds: number, salt: number): number {
	if (chance(seconds, salt) < 0.5) {
		return -1;
	}
	return 1;
}

/** The rate of a steady approach that is as far as the game's at every one of its steps. */
export function steadyRate(rate: number): number {
	const share = Math.min(0.999, rate * stepSeconds);
	return -Math.log(1 - share) / stepSeconds;
}

function twistOf({ twist, twistKind }: RingTurn, seconds: number, salt: number): number {
	const share = chance(seconds, salt);
	if (twistKind === 0) {
		return twist * share;
	}
	if (twistKind === 1) {
		return twist * (2 * share - 1);
	}
	return twist * Math.round(share);
}

/** The turns of one ring: where each event lets it go to, and where it was when the event reached it. */
function ringAngleAt(
	events: readonly MotionEvent[],
	set: RingSet,
	turn: RingTurn,
	ring: number,
	seconds: number
): number {
	const moment = seconds - Math.ceil(ring / turn.ringsPerStep) * stepSeconds;
	const count = countUntil(events, moment, secondsOf);
	const rate = steadyRate(turn.rate);
	const salt = set.step + turn.twist;
	let first = set.start;
	let angle = set.start + ring * set.startStep;
	for (let index = 0; index < count; index++) {
		const since = events[index].seconds;
		let until = moment;
		if (index + 1 < count) {
			until = events[index + 1].seconds;
		}
		first += turn.degrees * directionOf(since, salt);
		const aim = first + ring * twistOf(turn, since, salt + 1);
		angle = aim + (angle - aim) * Math.exp(-rate * (until - since));
	}
	return angle;
}

/** Plays the stage's motion events. */
export class EventMotions {
	private ringAngles = new Map<string, number>();
	private ringMoment = NaN;

	constructor(private eventsOf: (type: number) => readonly MotionEvent[]) {}

	ringAngle(set: RingSet, ring: number, seconds: number): number {
		if (set.turn === undefined) {
			return set.start + ring * set.startStep;
		}
		if (seconds !== this.ringMoment) {
			this.ringAngles.clear();
			this.ringMoment = seconds;
		}
		const key = `${set.path}/${ring}`;
		let angle = this.ringAngles.get(key);
		if (angle === undefined) {
			angle = ringAngleAt(this.eventsOf(set.turn.event), set, set.turn, ring, seconds);
			this.ringAngles.set(key, angle);
		}
		return angle;
	}

	ringStep({ step, zoom }: RingSet, seconds: number): number {
		if (zoom === undefined) {
			return step;
		}
		const distances = { start: step, near: zoom.near, far: zoom.far };
		return ringDistance(this.eventsOf(zoom.event), distances, steadyRate(zoom.rate), seconds);
	}

	laserAngle(laser: LaserMotion, seconds: number): number {
		const latest = latestOf(this.eventsOf(laser.event), seconds);
		if (latest === undefined || latest.value === 0) {
			return laser.start;
		}
		let from = chance(latest.seconds, laser.number + startSalt) * fullTurn;
		let direction = directionOf(latest.seconds, laser.number + directionSalt);
		const offset = this.alignedOffset(laser, latest.seconds);
		if (offset !== undefined) {
			from = chance(latest.seconds, sharedSalt) * fullTurn + offset;
			direction = 1;
		}
		const turned = latest.value * degreesPerValue * direction * (seconds - latest.seconds);
		return laser.start + laser.sign * (from + turned);
	}

	spinAngle({ event, number, speed }: SpinMotion, seconds: number): number {
		const latest = latestOf(this.eventsOf(event), seconds);
		if (latest === undefined || latest.value === 0) {
			return 0;
		}
		const from = (chance(latest.seconds, number + startSalt) * fullTurn) / 2;
		const direction = directionOf(latest.seconds, number + directionSalt);
		const turned = latest.value * degreesPerValue * speed * direction;
		return from + turned * (seconds - latest.seconds);
	}

	swayShare({ event, number, sign, start }: SwayMotion, seconds: number): number {
		const latest = latestOf(this.eventsOf(event), seconds);
		let phase = start;
		if (latest !== undefined && latest.value !== 0) {
			const from = chance(latest.seconds, number + startSalt) * 2 * Math.PI;
			phase = sign * from + latest.value * (seconds - latest.seconds);
		}
		return Math.sin(phase) / 2 + 0.5;
	}

	pendulumAngle({ event, sign, degrees, behind }: PendulumMotion, seconds: number): number {
		const latest = latestOf(this.eventsOf(event), seconds);
		if (latest === undefined || latest.value === 0) {
			return 0;
		}
		const from = chance(latest.seconds, sharedSalt) * fullTurn;
		const swung = latest.value * degreesPerValue * (seconds - latest.seconds);
		return sign * degrees * Math.sin(((from + swung - behind) * Math.PI) / (fullTurn / 2));
	}

	/** Undefined while the lasers turn by chance. */
	private alignedOffset(laser: LaserMotion, seconds: number): number | undefined {
		if (laser.alignedBy !== undefined) {
			const switches = countUntil(this.eventsOf(laser.alignedBy), seconds, secondsOf);
			if (switches % 2 === 1) {
				return laser.offset;
			}
		}
		return laser.aligned;
	}
}

/** Lets everything turn slowly, or rest, where no events say how to move. */
export class IdleMotions implements StageMotions {
	private readonly motions: EventMotions;

	constructor(
		private readonly clock: { seconds: number },
		calm: boolean
	) {
		let events: MotionEvent[] = [];
		if (!calm) {
			events = [{ seconds: 0, value: 1 }];
		}
		this.motions = new EventMotions(() => events);
	}

	ringAngle(set: RingSet, ring: number): number {
		return this.motions.ringAngle(set, ring, this.clock.seconds);
	}

	ringStep({ step }: RingSet): number {
		return step;
	}

	laserAngle(laser: LaserMotion): number {
		return this.motions.laserAngle(laser, this.clock.seconds);
	}

	spinAngle(spin: SpinMotion): number {
		return this.motions.spinAngle(spin, this.clock.seconds);
	}

	swayShare(sway: SwayMotion): number {
		return this.motions.swayShare(sway, this.clock.seconds);
	}

	pendulumAngle(pendulum: PendulumMotion): number {
		return this.motions.pendulumAngle(pendulum, this.clock.seconds);
	}

	lampTurn(): undefined {
		return undefined;
	}

	lampMove(): undefined {
		return undefined;
	}
}
