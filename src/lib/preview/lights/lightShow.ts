/** What basic light events make of a stage at any moment, with the game's numbers for types and values. */
import type { BasicEvent, BoostEvent, TempoMap } from '#lib/level/index.ts';
import { countUntil, timedList } from '../timeline';
import { eased } from './easing';
import {
	laserAngle,
	ringDistance,
	RingTurns,
	type MotionEvent,
	type RingDistances,
	type RingMotion
} from './motion';
import { black, mixedRgb, rgbOfCss, scaledRgb, type Rgb } from './rgb';
import type { ColorName, Side } from './stageLights';

const ringSpinType = 8;
const ringZoomType = 9;
const laserSpeedTypes: Record<Side, number> = { left: 12, right: 13 };

// An event's value is 0 for off; above that each colour has four, and `floatValue` is the brightness.
const valuesPerColor = 4;
// By a value's place among those of its colour.
const onKind = 0;
const flashKind = 1;
const fadeKind = 2;
const transitionKind = 3;
const flashBrightness = 4 / 3;
const flashSeconds = 0.6;
const fadeSeconds = 1.5;
// Easing numbers of the level format.
const outCubic = 8;
const outExponential = 17;

export interface ShowColors {
	environmentLeft: string;
	environmentRight: string;
	environmentWhite: string;
	boostLeft: string;
	boostRight: string;
	boostWhite: string;
}

interface TimedEvent {
	seconds: number;
	event: BasicEvent;
}

const timedEvents = timedList((event: BasicEvent, tempo) => ({
	seconds: tempo.seconds(event.beat),
	event
}));

const timedBoosts = timedList((boost: BoostEvent, tempo) => ({
	seconds: tempo.seconds(boost.beat),
	on: boost.on
}));

const eventsByType = new WeakMap<TimedEvent[], Map<number, TimedEvent[]>>();

function byType(timed: TimedEvent[]): Map<number, TimedEvent[]> {
	let known = eventsByType.get(timed);
	if (known !== undefined) {
		return known;
	}
	known = new Map();
	for (const entry of timed) {
		let sameType = known.get(entry.event.type);
		if (sameType === undefined) {
			sameType = [];
			known.set(entry.event.type, sameType);
		}
		sameType.push(entry);
	}
	eventsByType.set(timed, known);
	return known;
}

/** The game's values are four each of blue, red and white; blue is the right hand's colour. */
export function colorOfValue(value: number): ColorName {
	const names: ColorName[] = ['right', 'left', 'white'];
	const name = names[Math.floor((value - 1) / valuesPerColor)];
	if (name === undefined) {
		return 'white';
	}
	return name;
}

function kindOf(value: number): number {
	return (value - 1) % valuesPerColor;
}

function brightnessAfter(value: number, elapsed: number): number {
	const kind = kindOf(value);
	if (kind === flashKind) {
		const share = Math.min(1, elapsed / flashSeconds);
		return flashBrightness + (1 - flashBrightness) * eased(outCubic, share);
	}
	if (kind === fadeKind) {
		const share = Math.min(1, elapsed / fadeSeconds);
		return flashBrightness * (1 - eased(outExponential, share));
	}
	return 1;
}

export class LightShow {
	private events: Map<number, TimedEvent[]>;
	private boosts: { seconds: number; on: boolean }[];
	private motions = new Map<number, MotionEvent[]>();
	private ringTurns = new Map<RingMotion, RingTurns>();

	constructor(
		basicEvents: readonly BasicEvent[],
		boostEvents: readonly BoostEvent[],
		tempo: TempoMap,
		private colors: ShowColors
	) {
		this.events = byType(timedEvents(basicEvents, tempo));
		this.boosts = timedBoosts(boostEvents, tempo);
	}

	color(name: ColorName, seconds: number): Rgb {
		const boost = this.boosts[countUntil(this.boosts, seconds, (entry) => entry.seconds) - 1];
		if (boost?.on) {
			const boosted = {
				left: this.colors.boostLeft,
				right: this.colors.boostRight,
				white: this.colors.boostWhite
			};
			return rgbOfCss(boosted[name]);
		}
		const plain = {
			left: this.colors.environmentLeft,
			right: this.colors.environmentRight,
			white: this.colors.environmentWhite
		};
		return rgbOfCss(plain[name]);
	}

	/** The colour times brightness of one type of light. */
	light(type: number, seconds: number): Rgb {
		const events = this.eventsOf(type);
		const count = countUntil(events, seconds, (entry) => entry.seconds);
		const latest = events[count - 1];
		if (latest === undefined) {
			return black;
		}
		const { value } = latest.event;
		const own = this.ownLight(latest.event, seconds);
		const next = events[count];
		if (next === undefined || !this.movesTo(latest.event, next.event)) {
			return scaledRgb(own, brightnessAfter(value, seconds - latest.seconds));
		}
		const aim = scaledRgb(
			this.color(colorOfValue(next.event.value), seconds),
			next.event.floatValue
		);
		const share = (seconds - latest.seconds) / (next.seconds - latest.seconds);
		return mixedRgb(own, aim, share);
	}

	/** In degrees. */
	ringAngle(ring: number, motion: RingMotion, seconds: number): number {
		let turns = this.ringTurns.get(motion);
		if (turns === undefined) {
			turns = new RingTurns(this.motionEvents(ringSpinType), motion);
			this.ringTurns.set(motion, turns);
		}
		return turns.angle(ring, seconds);
	}

	ringDistance(distances: RingDistances, motion: RingMotion, seconds: number): number {
		return ringDistance(this.motionEvents(ringZoomType), distances, motion.moveRate, seconds);
	}

	/** In degrees. */
	laserAngle(side: Side, laser: number, seconds: number): number {
		const angle = laserAngle(this.motionEvents(laserSpeedTypes[side]), laser, seconds);
		if (side === 'right') {
			return -angle;
		}
		return angle;
	}

	/** The events of a type that moves something. */
	motionEvents(type: number): MotionEvent[] {
		let events = this.motions.get(type);
		if (events === undefined) {
			events = this.eventsOf(type).map(({ seconds, event }) => ({ seconds, value: event.value }));
			this.motions.set(type, events);
		}
		return events;
	}

	private ownLight({ value, floatValue }: BasicEvent, seconds: number): Rgb {
		if (value === 0) {
			return black;
		}
		return scaledRgb(this.color(colorOfValue(value), seconds), floatValue);
	}

	/** Flashes and fades run their course; from any steady state, off included, a light moves on. */
	private movesTo(from: BasicEvent, to: BasicEvent): boolean {
		const isSteady = from.value === 0 || [onKind, transitionKind].includes(kindOf(from.value));
		return isSteady && to.value !== 0 && kindOf(to.value) === transitionKind;
	}

	private eventsOf(type: number): TimedEvent[] {
		const events = this.events.get(type);
		if (events === undefined) {
			return [];
		}
		return events;
	}
}
