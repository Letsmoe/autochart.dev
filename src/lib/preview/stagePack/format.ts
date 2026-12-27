/** Reads stage packs, which are untrusted files. The format is described in tools/stage-pack/README.md. */
import { LevelError } from '#lib/level/errors.ts';
import { unzip, type ZipLimits } from '#lib/level/zip.ts';
import type { RingMotion } from '../lights/motion';
import type { Side } from '../lights/stageLights';

export type PackedLamp =
	{ node: string; event: number } | { node: string; group: number; lamp: number };

export interface PackedRing {
	node: string;
	index: number;
	spacing: number;
	closeSpacing: number;
	farSpacing: number;
	motion: RingMotion;
}

export interface PackedLaser {
	node: string;
	side: Side;
	/** Lasers of the same number on both sides mirror each other. */
	number: number;
	axis: [number, number, number];
	factor: number;
}

export interface PackedStage {
	environmentName: string;
	model: Uint8Array;
	lamps: PackedLamp[];
	rings: PackedRing[];
	lasers: PackedLaser[];
}

/** Audio files. */
export interface PackedCutSounds {
	/** From the start of a sound to its cut. Without it, the cut is where a sound first gets loud. */
	beatSeconds?: number;
	short: Uint8Array[];
	long: Uint8Array[];
}

export interface StagePack {
	stages: PackedStage[];
	cutSounds: PackedCutSounds | undefined;
}

const packLimits: ZipLimits = {
	archiveBytes: 100 * 1024 * 1024,
	entries: 200,
	entryBytes: 40 * 1024 * 1024,
	totalBytes: 200 * 1024 * 1024
};

const environmentPattern = /^[A-Za-z0-9]{1,40}Environment$/;
const eventTypes = 5;
// A binary glTF starts with "glTF"; the length of its first chunk is at byte 12, its type "JSON" at byte 16.
const jsonChunk = 0x4e4f534a;
const glbMagic = 0x46546c67;

type Fields = Record<string, unknown>;

const invalid = () => new LevelError('This is not a stage pack the site can read.');

function fieldsOf(value: unknown): Fields {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw invalid();
	}
	return value as Fields;
}

function listOf(value: unknown): unknown[] {
	if (!Array.isArray(value)) {
		throw invalid();
	}
	return value;
}

function textOf(value: unknown): string {
	if (typeof value !== 'string') {
		throw invalid();
	}
	return value;
}

function numberOf(value: unknown): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		throw invalid();
	}
	return value;
}

function lampOf(value: unknown): PackedLamp {
	const fields = fieldsOf(value);
	const node = textOf(fields.node);
	if (fields.event === undefined) {
		return { node, group: numberOf(fields.group), lamp: numberOf(fields.lamp) };
	}
	const event = numberOf(fields.event);
	if (!Number.isInteger(event) || event < 0 || event >= eventTypes) {
		throw invalid();
	}
	return { node, event };
}

function ringOf(value: unknown): PackedRing {
	const fields = fieldsOf(value);
	return {
		node: textOf(fields.node),
		index: numberOf(fields.index),
		spacing: numberOf(fields.spacing),
		closeSpacing: numberOf(fields.closeSpacing),
		farSpacing: numberOf(fields.farSpacing),
		motion: motionOf(fields.motion)
	};
}

function motionOf(value: unknown): RingMotion {
	const fields = fieldsOf(value);
	return {
		turnDegrees: numberOf(fields.turnDegrees),
		twistDegrees: numberOf(fields.twistDegrees),
		turnRate: numberOf(fields.turnRate),
		moveRate: numberOf(fields.moveRate)
	};
}

function sideOf(value: unknown): Side {
	if (value !== 'left' && value !== 'right') {
		throw invalid();
	}
	return value;
}

function laserOf(value: unknown): PackedLaser {
	const fields = fieldsOf(value);
	const [x, y, z] = listOf(fields.axis);
	return {
		node: textOf(fields.node),
		side: sideOf(fields.side),
		number: numberOf(fields.number),
		axis: [numberOf(x), numberOf(y), numberOf(z)],
		factor: numberOf(fields.factor)
	};
}

function soundOf(name: unknown, files: Map<string, Uint8Array>): Uint8Array {
	const sound = files.get(textOf(name));
	if (sound === undefined) {
		throw invalid();
	}
	return sound;
}

function cutSoundsOf(value: unknown, files: Map<string, Uint8Array>): PackedCutSounds | undefined {
	if (value === undefined) {
		return undefined;
	}
	const fields = fieldsOf(value);
	const short = listOf(fields.short).map((name) => soundOf(name, files));
	const long = listOf(fields.long).map((name) => soundOf(name, files));
	if (short.length === 0 || long.length === 0) {
		throw invalid();
	}
	return { beatSeconds: numberOf(fields.beatSeconds), short, long };
}

/** A model may not send the browser to fetch anything. */
function checkModel(model: Uint8Array): void {
	if (model.length < 20) {
		throw invalid();
	}
	const view = new DataView(model.buffer, model.byteOffset, model.byteLength);
	const jsonLength = view.getUint32(12, true);
	const isGlb = view.getUint32(0, true) === glbMagic && view.getUint32(16, true) === jsonChunk;
	if (!isGlb || jsonLength > model.length - 20) {
		throw invalid();
	}
	const document = parsed(model.subarray(20, 20 + jsonLength));
	const resources = [document.buffers, document.images].flatMap((list) => listOf(list || []));
	if (resources.some((resource) => fieldsOf(resource).uri !== undefined)) {
		throw invalid();
	}
}

function parsed(content: Uint8Array): Fields {
	try {
		return fieldsOf(JSON.parse(new TextDecoder().decode(content)));
	} catch {
		throw invalid();
	}
}

function stageOf(value: unknown, files: Map<string, Uint8Array>): PackedStage {
	const fields = fieldsOf(value);
	const environmentName = textOf(fields.environment);
	const model = files.get(textOf(fields.model));
	if (!environmentPattern.test(environmentName) || model === undefined) {
		throw invalid();
	}
	checkModel(model);
	return {
		environmentName,
		model,
		lamps: listOf(fields.lamps).map(lampOf),
		rings: listOf(fields.rings || []).map(ringOf),
		lasers: listOf(fields.lasers || []).map(laserOf)
	};
}

export function readStagePack(archive: Uint8Array): StagePack {
	if (archive.length > packLimits.archiveBytes) {
		throw new LevelError('The stage pack is larger than 100 MB.');
	}
	const files = unzip(archive, packLimits);
	const manifest = files.get('pack.json');
	if (manifest === undefined) {
		throw invalid();
	}
	const fields = parsed(manifest);
	if (fields.format !== 'autochart-stage-pack' || fields.version !== 1) {
		throw invalid();
	}
	return {
		stages: listOf(fields.stages).map((stage) => stageOf(stage, files)),
		cutSounds: cutSoundsOf(fields.cutSounds, files)
	};
}
