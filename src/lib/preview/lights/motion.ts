/** How rings and lasers move. Every place follows from the moment alone, chance included. */
import { countUntil } from '../timeline';

export interface MotionEvent {
	seconds: number;
	value: number;
}

export interface RingMotion {
	/** What an event turns the rings by, one way or the other. */
	turnDegrees: number;
	/** The most a ring is turned further than the one before it. */
	twistDegrees: number;
	/** Share of the remaining turn covered in a second, as the rate of an exponential approach. */
	turnRate: number;
	/** The same for the distance between the rings. */
	moveRate: number;
}

export interface RingDistances {
	start: number;
	near: number;
	far: number;
}

export const usualRingMotion: RingMotion = {
	turnDegrees: 90,
	twistDegrees: 10,
	turnRate: 4,
	moveRate: 5
};

/** A turn reaches the next ring this much later. */
const ringDelaySeconds = 1 / 60;
const laserDegreesPerValue = 20;
const fullTurn = 360;

const secondsOf = (event: MotionEvent) => event.seconds;

/** Looks random but is the same for the same numbers, from 0 to 1. */
export function chance(seconds: number, salt: number): number {
	const value = Math.sin(seconds * 127.1 + salt * 311.7) * 43758.5453;
	return value - Math.floor(value);
}

function directionOf(seconds: number, salt: number): number {
	if (chance(seconds, salt) < 0.5) {
		return -1;
	}
	return 1;
}

function approached(from: number, to: number, elapsed: number, rate: number): number {
	return to + (from - to) * Math.exp(-rate * elapsed);
}

interface Approach {
	from: number;
	to: number;
}

/** The angles of one set of rings, worked out once per ring. */
export class RingTurns {
	private approaches = new Map<number, Approach[]>();

	constructor(
		private events: readonly MotionEvent[],
		private motion: RingMotion
	) {}

	/** In degrees. */
	angle(ring: number, seconds: number): number {
		const moment = seconds - ring * ringDelaySeconds;
		const index = countUntil(this.events, moment, secondsOf) - 1;
		if (index < 0) {
			return 0;
		}
		const { from, to } = this.approachesOf(ring)[index];
		return approached(from, to, moment - this.events[index].seconds, this.motion.turnRate);
	}

	private approachesOf(ring: number): Approach[] {
		const known = this.approaches.get(ring);
		if (known !== undefined) {
			return known;
		}
		const approaches = this.approachesFor(ring);
		this.approaches.set(ring, approaches);
		return approaches;
	}

	private approachesFor(ring: number): Approach[] {
		const { turnDegrees, twistDegrees, turnRate } = this.motion;
		let angle = 0;
		let firstRing = 0;
		return this.events.map(({ seconds }, index) => {
			firstRing += turnDegrees * directionOf(seconds, 1);
			const twist = twistDegrees * (chance(seconds, 2) * 2 - 1);
			const approach = { from: angle, to: firstRing + ring * twist };
			const next = this.events[index + 1];
			if (next !== undefined) {
				angle = approached(approach.from, approach.to, next.seconds - seconds, turnRate);
			}
			return approach;
		});
	}
}

/** The distance between two rings, which every event switches between near and far. */
export function ringDistance(
	events: readonly MotionEvent[],
	{ start, near, far }: RingDistances,
	rate: number,
	seconds: number
): number {
	const count = countUntil(events, seconds, secondsOf);
	let distance = start;
	for (let index = 0; index < count; index++) {
		let end = seconds;
		if (index + 1 < count) {
			end = events[index + 1].seconds;
		}
		const aim = [near, far][index % 2];
		distance = approached(distance, aim, end - events[index].seconds, rate);
	}
	return distance;
}

/** Degrees a laser has turned from its rest: each event starts it at a new angle, and 0 rests it. */
export function laserAngle(events: readonly MotionEvent[], laser: number, seconds: number): number {
	const latest = events[countUntil(events, seconds, secondsOf) - 1];
	if (latest === undefined || latest.value === 0) {
		return 0;
	}
	const start = chance(latest.seconds, laser + 3) * fullTurn;
	const speed = latest.value * laserDegreesPerValue * directionOf(latest.seconds, laser + 101);
	return start + speed * (seconds - latest.seconds);
}
