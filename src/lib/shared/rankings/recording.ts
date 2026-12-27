/** Reads the recording of a play, in the browser too. The format is described in `docs/rankings.md`. */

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

/** Says what is wrong with a recording. */
export class RecordingError extends Error {
	constructor(reason: string) {
		super(`The recording cannot be used: ${reason}.`);
		this.name = 'RecordingError';
	}
}

function refuse(reason: string): never {
	throw new RecordingError(reason);
}

function viewOf(bytes: Uint8Array): DataView {
	return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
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
function readColumn(content: Uint8Array, start: number, count: number): Int16Array {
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

function readFrames(content: Uint8Array, start: number, head: RecordingHead): Frame[] {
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

function readEvent(content: DataView, at: number): PlayEvent {
	const kind = eventKinds[content.getUint8(at)];
	if (kind === undefined) return refuse('an event is unknown');
	const coloring = content.getUint8(at + 1);
	const event = {
		kind,
		isLink: coloring >= 2,
		color: coloring % 2,
		x: content.getInt8(at + 2),
		y: content.getInt8(at + 3),
		noteSeconds: content.getFloat32(at + 4, true),
		seconds: content.getFloat32(at + 8, true),
		saberSpeed: content.getFloat32(at + 12, true),
		cutPoint: [16, 18, 20].map((offset) => content.getInt16(at + offset, true) / 1000) as Vector,
		cutDistance: content.getUint16(at + 22, true) / 10_000,
		beforeRating: Math.min(1, content.getUint16(at + 24, true) / 10_000),
		afterRating: Math.min(1, content.getUint16(at + 26, true) / 10_000)
	};
	const times = [event.noteSeconds, event.seconds, event.saberSpeed];
	if (!times.every(Number.isFinite)) return refuse('an event is broken');
	return event;
}

/** The deflated part of the file. Throws RecordingError. */
export function packedContent(file: Uint8Array): Uint8Array {
	const start = String.fromCharCode(...file.subarray(0, magic.length));
	if (file.length < startBytes || start !== magic) return refuse('it is no recording');
	if (viewOf(file).getUint16(4, true) !== formatVersion) return refuse('its version is unknown');
	return file.subarray(startBytes);
}

/** `content` is what `packedContent` gives once it is inflated. Throws RecordingError. */
export function parseRecording(content: Uint8Array): Recording {
	if (content.length < 4) return refuse('it is empty');
	const view = viewOf(content);
	const headBytes = view.getUint32(0, true);
	if (headBytes > mostHeadBytes || 4 + headBytes > content.length) {
		return refuse('its head is broken');
	}
	const framesStart = 4 + headBytes;
	const head = parseHead(new TextDecoder().decode(content.subarray(4, framesStart)));
	const eventsStart = framesStart + head.frameCount * frameColumns * 2;
	if (content.length !== eventsStart + head.eventCount * eventBytes) {
		return refuse('its length does not fit its head');
	}
	const events = Array.from({ length: head.eventCount }, (_, index) =>
		readEvent(view, eventsStart + index * eventBytes)
	);
	return { head, frames: readFrames(content, framesStart, head), events };
}
