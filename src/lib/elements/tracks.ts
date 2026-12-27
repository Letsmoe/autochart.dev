/**
 * Cues turned into numbers, one track for each field they change. Tracks are kept for as long as their cues, so
 * that an edit only costs what it changed.
 */
import { colorWidth, writeColor } from './colorWeights';
import { curveOf, easingNames, type Curve, type EasingName } from './easings';
import {
	isNamedPath,
	isPath,
	pointsOf,
	type AnyPath,
	type Cue,
	type CueTargets,
	type ElementShow,
	type StageTargets
} from './model';

export type FieldName = keyof CueTargets | keyof StageTargets;

/** Of an element, a group or the stage. */
type AnyCue = Omit<Cue, keyof CueTargets> & { [name in FieldName]?: CueTargets[keyof CueTargets] };

/** What the numbers of a field are. The same cues can give different ones for different elements. */
export interface Field {
	name: FieldName;
	/** Numbers of one value. */
	width: number;
	/** Channels of a colour, or copies on one side for `degrees`; otherwise 0. */
	parts: number;
}

/**
 * A point of a path is its time, the number of the curve that leads to it, whether that way goes through the points
 * around as a spline, and then its value.
 */
export const pointHead = 3;

/** What a cue does to one field. */
export interface Step {
	beat: number;
	delay: number;
	/** Of one run. */
	length: number;
	runs: number;
	easing: Curve;
	isShort: boolean;
	numbers: Float64Array;
	/** Where in `numbers` its value or its first point begins. */
	at: number;
	/** 0 without a path: then it goes from wherever the field is to its value. */
	points: number;
}

export interface Track {
	/** In the order of their beats. */
	steps: Step[];
	/** Whether all of them have the same delay, and so begin in the order they stand in. */
	isEven: boolean;
	longestDelay: number;
}

const tripleNames: FieldName[] = ['position', 'rotation', 'scale', 'spacing'];

export function fieldOf(name: FieldName, channels: number, copies: number): Field {
	if (name === 'color') {
		return { name, width: colorWidth * channels, parts: channels };
	}
	if (name === 'degrees') {
		return { name, width: 1, parts: copies };
	}
	if (tripleNames.includes(name)) {
		return { name, width: 3, parts: 0 };
	}
	return { name, width: 1, parts: 0 };
}

/** The step from one copy to the next around a part of a circle; a full one does not repeat its start. */
export function stepDegrees(degrees: number, count: number): number {
	if (degrees >= 360) {
		return degrees / count;
	}
	return degrees / Math.max(1, count - 1);
}

export function writeColors(target: Float64Array, at: number, colors: unknown, channels: number) {
	for (let channel = 0; channel < channels; channel++) {
		let color = colors;
		if (Array.isArray(colors)) {
			color = colors[channel];
		}
		writeColor(target, at + channel * colorWidth, color as string);
	}
}

/** Writes a value as it stands in the file. */
export function writeValue(field: Field, target: Float64Array, at: number, value: unknown): void {
	if (field.name === 'color') {
		writeColors(target, at, value, field.parts);
		return;
	}
	if (Array.isArray(value)) {
		target.set(value, at);
		return;
	}
	target[at] = value as number;
	if (field.name === 'degrees') {
		target[at] = stepDegrees(value as number, field.parts);
	}
}

interface Place {
	numbers: Float64Array;
	at: number;
}

interface CompiledPath extends Place {
	points: number;
}

const blockNumbers = 8192;
let block: Place = { numbers: new Float64Array(blockNumbers), at: 0 };

/** Room for numbers. What is made together lies together, which is much quicker to read for many cues. */
export function roomFor(count: number): Place {
	if (count > blockNumbers) {
		return { numbers: new Float64Array(count), at: 0 };
	}
	if (block.at + count > blockNumbers) {
		block = { numbers: new Float64Array(blockNumbers), at: 0 };
	}
	const place = { ...block };
	block.at += count;
	return place;
}

function valueOfPoint(field: Field, point: unknown[]): unknown {
	if (field.width === 3 && field.name !== 'color') {
		return point.slice(1, 4);
	}
	return point[1];
}

function courseOf(field: Field, points: AnyPath): CompiledPath {
	const size = pointHead + field.width;
	const { numbers, at } = roomFor(points.length * size);
	points.forEach((point, index) => {
		const words = point.filter((part) => typeof part === 'string').slice(firstWord(field, point));
		const easing = words.find((word) => word !== 'spline') || 'linear';
		const head = at + index * size;
		numbers[head] = point[0];
		numbers[head + 1] = easingNames.indexOf(easing as EasingName);
		numbers[head + 2] = Number(words.includes('spline'));
		writeValue(field, numbers, head + pointHead, valueOfPoint(field, point));
	});
	return { numbers, at, points: points.length };
}

/** A colour is a word as well. */
function firstWord({ name }: Field, point: unknown[]): number {
	return Number(name === 'color' && typeof point[1] === 'string');
}

const namedCourses = new WeakMap<AnyPath, Map<string, CompiledPath>>();

/** Those of a named path are shared, however many cues name it. */
function sharedCourse(field: Field, points: AnyPath): CompiledPath {
	let courses = namedCourses.get(points);
	if (courses === undefined) {
		courses = new Map();
		namedCourses.set(points, courses);
	}
	const key = `${field.name}/${field.parts}`;
	let course = courses.get(key);
	if (course === undefined) {
		course = courseOf(field, points);
		courses.set(key, course);
	}
	return course;
}

function stepOf(cue: AnyCue, field: Field, paths: ElementShow['paths']): Step {
	const { beat, delay = 0, duration = 0, repeat = 0, easing = 'linear', turn } = cue;
	const step: Omit<Step, keyof CompiledPath> = {
		beat,
		delay,
		length: duration,
		runs: repeat + 1,
		easing: curveOf(easing),
		isShort: field.name === 'rotation' && turn === 'short'
	};
	const value = cue[field.name];
	if (value === undefined || !isPath(value)) {
		const { numbers, at } = roomFor(field.width);
		writeValue(field, numbers, at, value);
		return { ...step, numbers, at, points: 0 };
	}
	const points = pointsOf(value, paths);
	let found: CompiledPath;
	if (isNamedPath(value)) {
		found = sharedCourse(field, points);
	} else {
		found = courseOf(field, points);
	}
	const { duration: length = points[points.length - 1][0] } = cue;
	return { ...step, ...found, length };
}

function compiled(cues: readonly AnyCue[], field: Field, paths: ElementShow['paths']): Track {
	const own = cues.filter((cue) => cue[field.name] !== undefined);
	const steps = own.map((cue) => stepOf(cue, field, paths));
	const delays = steps.map((step) => step.delay);
	return {
		steps,
		isEven: delays.every((delay) => delay === delays[0]),
		longestDelay: delays.reduce((longest, delay) => Math.max(longest, Math.abs(delay)), 0)
	};
}

interface Known {
	paths: ElementShow['paths'];
	tracks: Map<string, Track>;
}

const known = new WeakMap<readonly AnyCue[], Known>();

/** What a list of cues does to a field. */
export function trackOf(cues: readonly AnyCue[], field: Field, paths: ElementShow['paths']): Track {
	let entry = known.get(cues);
	if (entry === undefined || entry.paths !== paths) {
		entry = { paths, tracks: new Map() };
		known.set(cues, entry);
	}
	const key = `${field.name}/${field.parts}`;
	let track = entry.tracks.get(key);
	if (track === undefined) {
		track = compiled(cues, field, paths);
		entry.tracks.set(key, track);
	}
	return track;
}
