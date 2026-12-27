/** Reads the recording of a play, which is untrusted. The format is described in `docs/rankings.md`. */
import { inflateRawSync } from 'node:zlib';
import { RequestError } from '#lib/server/requestError.ts';

export const recordingLimits = { bytes: 3_000_000, unpackedBytes: 12_000_000 };

const magic = 'ACRP';
const formatVersion = 1;
const startBytes = 8;
const mostHeadBytes = 4000;
const poseCount = 3;
const columnsPerPose = 7;
const frameColumns = 1 + poseCount * columnsPerPose;
const eventBytes = 28;
/** Of the three smaller parts of a rotation; none can be larger than the square root of a half. */
const rotationSteps = 2047;

export const eventKinds = ['cut', 'badCut', 'miss', 'bomb', 'wallStart', 'wallEnd'] as const;
export type EventKind = (typeof eventKinds)[number];

export interface RecordingHead {
	ticket: string;
	levelHash: string;
	characteristic: string;
	difficulty: string;
	score: number;
	isLeftHanded: boolean;
	modVersion: string;
	gameVersion: string;
	/** Song time of the first frame. */
	startSeconds: number;
	frameCount: number;
	eventCount: number;
}

export type Vector = [number, number, number];
export type Rotation = [number, number, number, number];

export interface Pose {
	position: Vector;
	/** A quaternion: x, y, z, w. */
	rotation: Rotation;
}

export interface Frame {
	seconds: number;
	head: Pose;
	/** By `SaberColor`. */
	sabers: [Pose, Pose];
}

export interface PlayEvent {
	kind: EventKind;
	isLink: boolean;
	color: number;
	x: number;
	y: number;
	/** When the note was due. */
	noteSeconds: number;
	seconds: number;
	saberSpeed: number;
	cutPoint: Vector;
	/** Metres between the cut and the middle of the note. */
	cutDistance: number;
	/** Shares of a full swing, 0 to 1. */
	beforeRating: number;
	afterRating: number;
}

export interface Recording {
	head: RecordingHead;
	frames: Frame[];
	events: PlayEvent[];
}

function refuse(reason: string): never {
	throw new RequestError(422, `The recording cannot be used: ${reason}.`);
}

function unpacked(packed: Uint8Array): Buffer {
	try {
		return inflateRawSync(packed, { maxOutputLength: recordingLimits.unpackedBytes });
	} catch {
		return refuse('it is broken or too large');
	}
}

function textOf(head: Record<string, unknown>, name: string): string {
	const value = head[name];
	if (typeof value !== 'string' || value.length > 100) return refuse(`${name} is missing`);
	return value;
}

function numberOf(head: Record<string, unknown>, name: string): number {
	const value = head[name];
	if (typeof value !== 'number' || !Number.isFinite(value)) return refuse(`${name} is missing`);
	return value;
}

function countOf(head: Record<string, unknown>, name: string): number {
	const value = numberOf(head, name);
	if (!Number.isInteger(value) || value < 0) return refuse(`${name} is no count`);
	return value;
}

function parseHead(text: string): RecordingHead {
	let head: Record<string, unknown>;
	try {
		head = Object(JSON.parse(text)) as Record<string, unknown>;
	} catch {
		return refuse('its head is broken');
	}
	return {
		ticket: textOf(head, 'ticket'),
		levelHash: textOf(head, 'levelHash'),
		characteristic: textOf(head, 'characteristic'),
		difficulty: textOf(head, 'difficulty'),
		score: countOf(head, 'score'),
		isLeftHanded: head.isLeftHanded === true,
		modVersion: textOf(head, 'modVersion'),
		gameVersion: textOf(head, 'gameVersion'),
		startSeconds: numberOf(head, 'startSeconds'),
		frameCount: countOf(head, 'frameCount'),
		eventCount: countOf(head, 'eventCount')
	};
}

/** One column: the low bytes of all differences, then the high ones. Even differences go up, odd ones down. */
function readColumn(content: Buffer, start: number, count: number): Int16Array {
	const values = new Int16Array(count);
	let value = 0;
	for (let index = 0; index < count; index++) {
		const coded = content[start + index] | (content[start + count + index] << 8);
		value += (coded >>> 1) ^ -(coded & 1);
		values[index] = value;
	}
	return values;
}

/** The largest part is left out, since all four together have length 1. */
function rotationFrom(largest: number, smaller: Vector): Rotation {
	if (largest < 0 || largest > 3) return refuse('a rotation is broken');
	const parts = smaller.map((step) => ((step / rotationSteps) * 2 - 1) * Math.SQRT1_2);
	const rest = 1 - parts.reduce((sum, part) => sum + part * part, 0);
	parts.splice(largest, 0, Math.sqrt(Math.max(0, rest)));
	return parts as Rotation;
}

function poseAt(columns: Int16Array[], first: number, index: number): Pose {
	const [x, y, z, largest, ...smaller] = columns
		.slice(first, first + columnsPerPose)
		.map((column) => column[index]);
	return {
		position: [x / 1000, y / 1000, z / 1000],
		rotation: rotationFrom(largest, smaller as Vector)
	};
}

function readFrames(content: Buffer, start: number, head: RecordingHead): Frame[] {
	const { frameCount } = head;
	const columns = Array.from({ length: frameColumns }, (_, index) =>
		readColumn(content, start + index * frameCount * 2, frameCount)
	);
	const [steps] = columns;
	let seconds = head.startSeconds;
	return Array.from({ length: frameCount }, (_, index) => {
		seconds += (steps[index] & 0xffff) / 10_000;
		return {
			seconds,
			head: poseAt(columns, 1, index),
			sabers: [
				poseAt(columns, 1 + columnsPerPose, index),
				poseAt(columns, 1 + 2 * columnsPerPose, index)
			]
		};
	});
}

function readEvent(content: Buffer, at: number): PlayEvent {
	const kind = eventKinds[content[at]];
	if (kind === undefined) return refuse('an event is unknown');
	const event = {
		kind,
		isLink: content[at + 1] >= 2,
		color: content[at + 1] % 2,
		x: content.readInt8(at + 2),
		y: content.readInt8(at + 3),
		noteSeconds: content.readFloatLE(at + 4),
		seconds: content.readFloatLE(at + 8),
		saberSpeed: content.readFloatLE(at + 12),
		cutPoint: [16, 18, 20].map((offset) => content.readInt16LE(at + offset) / 1000) as Vector,
		cutDistance: content.readUInt16LE(at + 22) / 10_000,
		beforeRating: Math.min(1, content.readUInt16LE(at + 24) / 10_000),
		afterRating: Math.min(1, content.readUInt16LE(at + 26) / 10_000)
	};
	const times = [event.noteSeconds, event.seconds, event.saberSpeed];
	if (!times.every(Number.isFinite)) return refuse('an event is broken');
	return event;
}

export function readRecording(file: Uint8Array): Recording {
	const start = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
	if (start.length < startBytes || start.toString('latin1', 0, 4) !== magic) {
		return refuse('it is no recording');
	}
	if (start.readUInt16LE(4) !== formatVersion) return refuse('its version is unknown');
	const content = unpacked(start.subarray(startBytes));
	if (content.length < 4) return refuse('it is empty');
	const headBytes = content.readUInt32LE(0);
	if (headBytes > mostHeadBytes || 4 + headBytes > content.length) {
		return refuse('its head is broken');
	}
	const head = parseHead(content.toString('utf8', 4, 4 + headBytes));
	const framesStart = 4 + headBytes;
	const eventsStart = framesStart + head.frameCount * frameColumns * 2;
	if (content.length !== eventsStart + head.eventCount * eventBytes) {
		return refuse('its length does not fit its head');
	}
	const events = Array.from({ length: head.eventCount }, (_, index) =>
		readEvent(content, eventsStart + index * eventBytes)
	);
	return { head, frames: readFrames(content, framesStart, head), events };
}
