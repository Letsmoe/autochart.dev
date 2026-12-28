/** Makes recordings of plays as the mod sends them: a hand that swings through every note, a little unevenly. */
import { deflateRawSync } from 'node:zlib';
import type { ChartObject } from '#lib/server/rankings/chartObjects.ts';
import {
	eventKinds,
	type Frame,
	type PlayEvent,
	type Pose,
	type Recording,
	type RecordingHead,
	type Rotation,
	type Vector
} from '#lib/server/rankings/recording.ts';
import { recalculatedScore } from '#lib/server/rankings/recalculatedScore.ts';

const framesPerSecond = 60;
const secondsAround = 1.5;
const poseColumns = 7;

export interface PlayOptions {
	/** Another one gives another play of the same notes. */
	seed?: number;
	/** The notes with these numbers are missed. */
	missed?: number[];
	/** Metres the cuts are off the middle of the notes. */
	cutDistance?: number;
	/** Seconds the cuts are early or late. */
	timingSpread?: number;
	isHeadStill?: boolean;
	head?: Partial<RecordingHead>;
}

/** Between -1 and 1, and always the same for the same numbers. */
function noise(...numbers: number[]): number {
	const mixed = numbers.reduce((sum, number, index) => sum + number * (12.9898 + index * 65.17), 0);
	const value = Math.sin(mixed) * 43758.5453;
	return (value - Math.floor(value)) * 2 - 1;
}

function lanePoint({ x, y }: ChartObject): Vector {
	return [(x - 1.5) * 0.6, 0.85 + y * 0.5, 1];
}

/** Turned around the x axis: 0 points ahead, 90 up. */
function tilted(degrees: number): Rotation {
	const half = (-degrees * Math.PI) / 360;
	return [Math.sin(half), 0, 0, Math.cos(half)];
}

interface Stroke {
	seconds: number;
	point: Vector;
	/** 1 swings down, -1 up. */
	way: number;
}

/** From one side of the notes to the other and back, passing each note in the middle of a swing. */
function saberAt(strokes: Stroke[], seconds: number, noisy: (scale: number) => number): Pose {
	const next = strokes.findIndex((stroke) => stroke.seconds > seconds);
	const [before, after] = [strokes.at(next - 1), strokes.at(next)];
	let stroke = after;
	if (next === -1) stroke = strokes.at(-1);
	if (next > 0 && before && after) {
		const isCloser = seconds - before.seconds < after.seconds - seconds;
		if (isCloser) stroke = before;
	}
	if (!stroke) return { position: [0, 1, 0], rotation: tilted(noisy(5)) };
	const gap = 0.12;
	const angle = -80 * stroke.way * Math.tanh((seconds - stroke.seconds) / gap);
	const [x, y] = stroke.point;
	return {
		position: [x + noisy(0.004), y + noisy(0.004), 0.3 + noisy(0.004)],
		rotation: tilted(angle)
	};
}

function eventOf(object: ChartObject, index: number, options: Required<PlayOptions>): PlayEvent {
	const { seed, missed, timingSpread, cutDistance } = options;
	const isMissed = missed.includes(index);
	const kind = eventKinds[2 * Number(isMissed)];
	return {
		kind,
		isLink: object.kind === 'link',
		color: object.color,
		x: object.x,
		y: object.y,
		noteSeconds: object.seconds,
		seconds: object.seconds + noise(seed, index) * timingSpread,
		saberSpeed: 9,
		cutPoint: lanePoint(object),
		cutDistance: Math.max(0, cutDistance * (1 + noise(seed, index, 3))),
		beforeRating: 0.9 + 0.1 * Math.abs(noise(seed, index, 1)),
		afterRating: 0.9 + 0.1 * Math.abs(noise(seed, index, 2))
	};
}

function framesOf(events: PlayEvent[], options: Required<PlayOptions>): Frame[] {
	const strokes = [0, 1].map((color) =>
		events
			.filter((event) => event.color === color)
			.map((event, index) => ({
				seconds: event.seconds,
				point: event.cutPoint,
				way: 1 - 2 * (index % 2)
			}))
	);
	const start = Math.max(0, events[0].noteSeconds - secondsAround);
	const seconds = events[events.length - 1].noteSeconds + secondsAround - start;
	return Array.from({ length: Math.ceil(seconds * framesPerSecond) }, (_, index) => {
		const at = start + index / framesPerSecond;
		const noisy = (axis: number) => (scale: number) =>
			scale * noise(options.seed, index, axis + scale);
		const sway = Number(!options.isHeadStill) * 0.05 * Math.sin(at + options.seed);
		return {
			seconds: at,
			head: { position: [sway, 1.7, 0], rotation: tilted(0) },
			sabers: [saberAt(strokes[0], at, noisy(1)), saberAt(strokes[1], at, noisy(2))]
		};
	});
}

/** `objects` are those of the level, as the server sees them. */
export function recordedPlay(
	objects: ChartObject[],
	head: Pick<RecordingHead, 'ticket' | 'levelHash' | 'difficulty'>,
	options: PlayOptions = {}
): Recording {
	const complete = {
		seed: 1,
		missed: [],
		cutDistance: 0.05,
		timingSpread: 0.03,
		isHeadStill: false,
		head: {},
		...options
	};
	const events = objects
		.filter(({ kind }) => kind !== 'bomb')
		.map((object, index) => eventOf(object, index, complete));
	const frames = framesOf(events, complete);
	return {
		head: {
			characteristic: 'Standard',
			isLeftHanded: false,
			modVersion: '1.0.0',
			gameVersion: '1.45.3',
			score: recalculatedScore(objects, events).score,
			startSeconds: frames[0].seconds,
			frameCount: frames.length,
			eventCount: events.length,
			...head,
			...complete.head
		},
		frames,
		events
	};
}

function column(values: number[]): Buffer {
	const content = Buffer.alloc(values.length * 2);
	let before = 0;
	values.forEach((value, index) => {
		const difference = ((value - before) << 16) >> 16;
		const coded = ((difference << 1) ^ (difference >> 31)) & 0xffff;
		content[index] = coded & 0xff;
		content[values.length + index] = coded >> 8;
		before = value;
	});
	return content;
}

function rotationColumns(rotation: Rotation): number[] {
	const sizes = rotation.map(Math.abs);
	const largest = sizes.indexOf(Math.max(...sizes));
	const sign = Math.sign(rotation[largest]);
	const smaller = rotation.filter((_, index) => index !== largest);
	return [
		largest,
		...smaller.map((part) => Math.round((((part * sign) / Math.SQRT1_2 + 1) / 2) * 2047))
	];
}

function poseValues({ position, rotation }: Pose): number[] {
	return [...position.map((value) => Math.round(value * 1000)), ...rotationColumns(rotation)];
}

function frameValues(frame: Frame, index: number, frames: Frame[]): number[] {
	const ticksOf = ({ seconds }: Frame) => Math.round(seconds * 10_000);
	let step = 0;
	if (index > 0) step = ticksOf(frame) - ticksOf(frames[index - 1]);
	return [step, ...[frame.head, ...frame.sabers].flatMap(poseValues)];
}

function eventContent(event: PlayEvent): Buffer {
	const content = Buffer.alloc(28);
	content[0] = eventKinds.indexOf(event.kind);
	content[1] = event.color + 2 * Number(event.isLink);
	content.writeInt8(event.x, 2);
	content.writeInt8(event.y, 3);
	content.writeFloatLE(event.noteSeconds, 4);
	content.writeFloatLE(event.seconds, 8);
	content.writeFloatLE(event.saberSpeed, 12);
	event.cutPoint.forEach((value, axis) =>
		content.writeInt16LE(Math.round(value * 1000), 16 + axis * 2)
	);
	content.writeUInt16LE(Math.round(event.cutDistance * 10_000), 22);
	content.writeUInt16LE(Math.round(event.beforeRating * 10_000), 24);
	content.writeUInt16LE(Math.round(event.afterRating * 10_000), 26);
	return content;
}

/** The file of a recording, as `src/lib/shared/rankings/recording.ts` reads it. */
export function recordingFile({ head, frames, events }: Recording): Uint8Array {
	const text = Buffer.from(JSON.stringify(head));
	const length = Buffer.alloc(4);
	length.writeUInt32LE(text.length);
	const rows = frames.map(frameValues);
	const columns = Array.from({ length: 1 + 3 * poseColumns }, (_, index) =>
		column(rows.map((row) => row[index]))
	);
	const content = Buffer.concat([length, text, ...columns, ...events.map(eventContent)]);
	const start = Buffer.from([...Buffer.from('ACRP'), 1, 0, 0, 0]);
	return new Uint8Array(Buffer.concat([start, deflateRawSync(content)]));
}
