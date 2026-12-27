/**
 * What group lighting events make of every single lamp at any moment. Each event is spread over its lamps once
 * and each group's lamps are only rebuilt when one of the group's events changes.
 */
import type {
	ColorBox,
	ColorStep,
	EventBox,
	EventGroup,
	RotationBox,
	RotationStep,
	TranslationBox,
	TranslationStep
} from '#lib/level/index.ts';
import { countUntil } from '../timeline';
import { eased } from './easing';
import { filteredLamps } from './filter';
import type { Axis } from './stageLights';
import type { LampMove } from './stageMotions';

const perLampDistribution = 2;
const fadeTransition = 1;
const extendTransition = 2;
const jumpEasing = -1;
const clockwise = 1;
const counterclockwise = 2;
const fullTurn = 360;
const axisCount = 3;

export interface LampColor {
	/** 0 and 1 are the stage's colours, 2 is white. */
	color: number;
	brightness: number;
}

export interface LampColorState {
	from: LampColor;
	/** Set while fading towards another colour. */
	to?: LampColor;
	share: number;
}

interface Timed {
	beat: number;
}

interface Color extends Timed, LampColor {
	transition: number;
	strobeFrequency: number;
	strobeBrightness: number;
	/** 1 glides between the strobe's two brightnesses instead of switching. */
	strobeFade: number;
}

interface Value extends Timed {
	value: number;
	/** The part of the value that comes from spreading it over the lamps. */
	spread: number;
	easing: number;
	usePrevious: number;
	direction: number;
	loops: number;
}

/** The steps one event gives to each of a group's channels, a lamp or a lamp's axis. */
type Spread<Step> = Map<number, Step[]>;

/** How far along the spread of a box's value the lamp at this place is. */
function shareOf(kind: number, order: number, count: number): number {
	if (kind === perLampDistribution) {
		return order;
	}
	return order / Math.max(1, count - 1);
}

function valueShareOf(box: EventBox<unknown>, order: number, count: number): number {
	const share = shareOf(box.valueDistributionType, order, count);
	if (box.valueDistributionType === perLampDistribution) {
		return share;
	}
	return eased(box.easing, share);
}

/**
 * In beats. A delay per lamp is taken as it is; a delay over all lamps is the span of the whole box, so its
 * last step ends at it.
 */
function delayOf<Step extends Timed>(box: EventBox<Step>, order: number, count: number): number {
	if (box.beatDistributionType === perLampDistribution) {
		return box.beatDistribution * order;
	}
	const lastBeat = box.steps.reduce((last, step) => Math.max(last, step.beat), 0);
	return Math.max(0, box.beatDistribution - lastBeat) * shareOf(1, order, count);
}

function append<Step>(spread: Spread<Step>, channel: number, step: Step): void {
	const known = spread.get(channel);
	if (known === undefined) {
		spread.set(channel, [step]);
		return;
	}
	known.push(step);
}

interface Placement {
	lamp: number;
	beat: number;
	added: number;
}

/** Every lamp a box takes, with the beat its steps count from and its share of the value spread. */
function placements<Step extends Timed>(
	eventBeat: number,
	box: EventBox<Step>,
	lampCount: number
): Placement[] {
	const { chunks, delayCount, valueCount } = filteredLamps(box.filter, lampCount);
	return chunks.flatMap((lamps, order) => {
		const beat = eventBeat + delayOf(box, order, delayCount);
		const share = valueShareOf(box, order, valueCount);
		return lamps.map((lamp) => ({ lamp, beat, added: box.valueDistribution * share }));
	});
}

function addedTo<Step extends Timed>(
	box: EventBox<Step>,
	stepIndex: number,
	added: number
): number {
	if (stepIndex === 0 && box.affectsFirst !== 1) {
		return 0;
	}
	return added;
}

function colorSteps(box: ColorBox, placement: Placement): Color[] {
	return box.steps.map((step: ColorStep, index) => ({
		beat: placement.beat + step.beat,
		color: step.color,
		brightness: step.brightness + addedTo(box, index, placement.added),
		transition: step.transition,
		strobeFrequency: step.strobeFrequency,
		strobeBrightness: step.strobeBrightness,
		strobeFade: step.strobeFade
	}));
}

function turnSteps(box: RotationBox, placement: Placement): Value[] {
	let sign = 1;
	if (box.flip === 1) {
		sign = -1;
	}
	return box.steps.map((step: RotationStep, index) => ({
		beat: placement.beat + step.beat,
		value: sign * (step.degrees + addedTo(box, index, placement.added)),
		spread: sign * addedTo(box, index, placement.added),
		easing: step.easing,
		usePrevious: step.usePrevious,
		direction: step.direction,
		loops: step.loops
	}));
}

function moveSteps(box: TranslationBox, placement: Placement): Value[] {
	let sign = 1;
	if (box.flip === 1) {
		sign = -1;
	}
	return box.steps.map((step: TranslationStep, index) => ({
		beat: placement.beat + step.beat,
		value: sign * (step.distance + addedTo(box, index, placement.added)),
		spread: sign * addedTo(box, index, placement.added),
		easing: step.easing,
		usePrevious: step.usePrevious,
		direction: 0,
		loops: 0
	}));
}

/** The channels of one kind of event over all groups. */
class Channels<Box extends EventBox<Timed>, Step extends Timed> {
	private source?: readonly EventGroup<Box>[];
	private groups = new Map<number, { events: EventGroup<Box>[]; steps: Spread<Step> }>();
	private spreads = new WeakMap<EventGroup<Box>, Spread<Step>>();

	constructor(
		private lampCounts: Map<number, number>,
		private stepsOf: (box: Box, placement: Placement) => Step[],
		private channelOf: (box: Box, lamp: number) => number,
		private extend: (step: Step, previous: Step | undefined) => Step
	) {}

	update(events: readonly EventGroup<Box>[]): void {
		if (events === this.source) {
			return;
		}
		this.source = events;
		const byGroup = new Map<number, EventGroup<Box>[]>();
		for (const event of events) {
			const list = byGroup.get(event.group);
			if (list === undefined) {
				byGroup.set(event.group, [event]);
				continue;
			}
			list.push(event);
		}
		const groups = new Map<number, { events: EventGroup<Box>[]; steps: Spread<Step> }>();
		for (const [group, list] of byGroup) {
			groups.set(group, this.groupOf(group, list));
		}
		this.groups = groups;
	}

	steps(group: number, channel: number): Step[] | undefined {
		return this.groups.get(group)?.steps.get(channel);
	}

	private groupOf(group: number, events: EventGroup<Box>[]) {
		events.sort((first, second) => first.beat - second.beat);
		const known = this.groups.get(group);
		const isSame =
			known !== undefined &&
			known.events.length === events.length &&
			events.every((event, index) => known.events[index] === event);
		if (isSame) {
			return known;
		}
		return { events, steps: this.merged(group, events) };
	}

	/** A later event takes over its lamps from the steps an earlier one still had to come. */
	private merged(group: number, events: EventGroup<Box>[]): Spread<Step> {
		const merged: Spread<Step> = new Map();
		for (const event of events) {
			for (const [channel, steps] of this.spreadOf(group, event)) {
				this.takeOver(merged, channel, steps);
			}
		}
		return merged;
	}

	private takeOver(merged: Spread<Step>, channel: number, steps: Step[]): void {
		let known = merged.get(channel);
		if (known === undefined) {
			known = [];
			merged.set(channel, known);
		}
		while (known.length > 0 && known[known.length - 1].beat >= steps[0].beat) {
			known.pop();
		}
		for (const step of steps) {
			known.push(this.extend(step, known[known.length - 1]));
		}
	}

	private spreadOf(group: number, event: EventGroup<Box>): Spread<Step> {
		const known = this.spreads.get(event);
		if (known !== undefined) {
			return known;
		}
		const spread: Spread<Step> = new Map();
		const lampCount = this.lampCounts.get(group);
		if (lampCount === undefined) {
			return spread;
		}
		for (const box of event.boxes) {
			this.spreadBox(spread, event.beat, box, lampCount);
		}
		for (const steps of spread.values()) {
			steps.sort((first, second) => first.beat - second.beat);
		}
		this.spreads.set(event, spread);
		return spread;
	}

	private spreadBox(spread: Spread<Step>, beat: number, box: Box, lampCount: number): void {
		for (const placement of placements(beat, box, lampCount)) {
			const channel = this.channelOf(box, placement.lamp);
			this.stepsOf(box, placement).forEach((step) => append(spread, channel, step));
		}
	}
}

function extendColor(step: Color, previous: Color | undefined): Color {
	if (step.transition !== extendTransition || previous === undefined) {
		return step;
	}
	return { ...previous, beat: step.beat };
}

function extendValue(step: Value, previous: Value | undefined): Value {
	if (step.usePrevious !== 1 || previous === undefined) {
		return step;
	}
	return { ...previous, beat: step.beat };
}

/** How far a strobe is towards its second brightness. */
function strobeShare(step: Color, beat: number): number {
	if (step.strobeFrequency <= 0) {
		return 0;
	}
	const phase = ((beat - step.beat) * step.strobeFrequency) % 1;
	if (step.strobeFade === 1) {
		return 1 - Math.abs(2 * phase - 1);
	}
	return Number(phase >= 0.5);
}

function strobed({ color, brightness, strobeBrightness }: Color, share: number): LampColor {
	return { color, brightness: brightness + (strobeBrightness - brightness) * share };
}

/** The signed way from one angle to the next, around the circle the way the step asks for. */
function turnBetween(from: Value, to: Value): number {
	const forward = (((to.value - from.value) % fullTurn) + fullTurn) % fullTurn;
	if (to.direction === clockwise) {
		return forward + to.loops * fullTurn;
	}
	if (to.direction === counterclockwise) {
		return forward - fullTurn - to.loops * fullTurn;
	}
	if (forward > fullTurn / 2) {
		return forward - fullTurn;
	}
	return forward;
}

interface Course {
	from: Value;
	to: Value;
	/** How far from one to the other. */
	share: number;
}

/** A step's easing shapes the way towards it; with `jumpEasing` the value before holds until the step. */
function courseAt(steps: Value[] | undefined, beat: number): Course | undefined {
	if (steps === undefined || steps.length === 0 || steps[0].beat > beat) {
		return undefined;
	}
	const next = countUntil(steps, beat, (step) => step.beat);
	const from = steps[next - 1];
	const to = steps[next];
	if (to === undefined || to.easing === jumpEasing) {
		return { from, to: from, share: 0 };
	}
	const share = eased(to.easing, (beat - from.beat) / (to.beat - from.beat));
	return { from, to, share };
}

export interface LampEvents {
	colorGroups: readonly EventGroup<ColorBox>[];
	rotationGroups: readonly EventGroup<RotationBox>[];
	translationGroups: readonly EventGroup<TranslationBox>[];
}

export class LampShow {
	private colors: Channels<ColorBox, Color>;
	private turns: Channels<RotationBox, Value>;
	private moves: Channels<TranslationBox, Value>;

	constructor(lampCounts: Map<number, number>) {
		const axisChannel = (box: { axis: number }, lamp: number) => lamp * axisCount + box.axis;
		this.colors = new Channels(lampCounts, colorSteps, (_, lamp) => lamp, extendColor);
		this.turns = new Channels(lampCounts, turnSteps, axisChannel, extendValue);
		this.moves = new Channels(lampCounts, moveSteps, axisChannel, extendValue);
	}

	/** Changes are seen by identity: a new list, with new objects for the changed events. */
	update(events: LampEvents): void {
		this.colors.update(events.colorGroups);
		this.turns.update(events.rotationGroups);
		this.moves.update(events.translationGroups);
	}

	/** Nothing while the lamp is off. */
	color(group: number, lamp: number, beat: number): LampColorState | undefined {
		const steps = this.colors.steps(group, lamp);
		if (steps === undefined) {
			return undefined;
		}
		const next = countUntil(steps, beat, (step) => step.beat);
		const from = steps[next - 1];
		if (from === undefined) {
			return undefined;
		}
		const to = steps[next];
		const strobe = strobeShare(from, beat);
		const state: LampColorState = { from: strobed(from, strobe), share: 0 };
		if (to !== undefined && to.transition === fadeTransition) {
			state.to = strobed(to, strobe);
			state.share = (beat - from.beat) / (to.beat - from.beat);
		}
		return state;
	}

	/** In degrees; undefined before the first event. */
	turn(group: number, lamp: number, axis: Axis, beat: number): number | undefined {
		const course = courseAt(this.turns.steps(group, lamp * axisCount + axis), beat);
		if (course === undefined) {
			return undefined;
		}
		return course.from.value + turnBetween(course.from, course.to) * course.share;
	}

	/** Undefined before the first event. */
	move(group: number, lamp: number, axis: Axis, beat: number): LampMove | undefined {
		const course = courseAt(this.moves.steps(group, lamp * axisCount + axis), beat);
		if (course === undefined) {
			return undefined;
		}
		const { from, to, share } = course;
		const value = from.value + (to.value - from.value) * share;
		const spread = from.spread + (to.spread - from.spread) * share;
		return { distance: value - spread, spread };
	}

	rotation(group: number, lamp: number, axis: Axis, beat: number, start: number): number {
		const degrees = this.turn(group, lamp, axis, beat);
		if (degrees === undefined) {
			return start;
		}
		return degrees;
	}

	translation(group: number, lamp: number, axis: Axis, beat: number, start: number): number {
		const move = this.move(group, lamp, axis, beat);
		if (move === undefined) {
			return start;
		}
		return move.distance + move.spread;
	}
}
