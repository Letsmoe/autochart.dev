/** Opens a .glb file: its description as JSON and the bytes that belong to it. Uploads are untrusted. */
import { isObject, type JsonObject } from '#lib/level/json.ts';
import { SaberError } from '../model';

export interface Glb {
	json: JsonObject;
	binary: Uint8Array;
}

const magic = 0x46546c67; // "glTF"
const jsonChunk = 0x4e4f534a;
const binaryChunk = 0x004e4942;
const longestJson = 1_000_000;

export function damagedGlb(): SaberError {
	return new SaberError('This file is not a .glb file, or it is damaged.');
}

function parseDescription(bytes: Uint8Array): JsonObject {
	if (bytes.length > longestJson) {
		throw new SaberError('This model consists of too many objects.');
	}
	let value: unknown;
	try {
		value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
	} catch {
		throw damagedGlb();
	}
	if (!isObject(value)) {
		throw damagedGlb();
	}
	return value;
}

function chunksOf(bytes: Uint8Array): Map<number, Uint8Array> {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (bytes.length < 20 || view.getUint32(0, true) !== magic || view.getUint32(4, true) !== 2) {
		throw damagedGlb();
	}
	const chunks = new Map<number, Uint8Array>();
	let offset = 12;
	while (offset + 8 <= bytes.length) {
		const start = offset + 8;
		const end = start + view.getUint32(offset, true);
		const type = view.getUint32(offset + 4, true);
		if (end > bytes.length || chunks.has(type)) {
			throw damagedGlb();
		}
		chunks.set(type, bytes.subarray(start, end));
		offset = end;
	}
	return chunks;
}

/** The entries of one of the file's lists, such as `meshes`. */
export function listOf(json: JsonObject, name: string, longest: number): JsonObject[] {
	const list = json[name];
	if (list === undefined) {
		return [];
	}
	if (!Array.isArray(list) || !list.every(isObject)) {
		throw damagedGlb();
	}
	if (list.length > longest) {
		throw new SaberError(`This model has more than ${longest} ${name}.`);
	}
	return list;
}

function assertSelfContained(json: JsonObject): void {
	const outside = [...listOf(json, 'buffers', 1), ...listOf(json, 'images', 32)];
	if (outside.some(({ uri }) => uri !== undefined)) {
		throw new SaberError('This model refers to other files. Export it as one .glb file.');
	}
	const { extensionsRequired } = json;
	if (Array.isArray(extensionsRequired) && extensionsRequired.length > 0) {
		throw new SaberError(
			'This model needs an extension of glTF. Export it without compression and other extras.'
		);
	}
}

/** Throws SaberError. */
export function openGlb(bytes: Uint8Array): Glb {
	const chunks = chunksOf(bytes);
	const description = chunks.get(jsonChunk);
	const binary = chunks.get(binaryChunk);
	if (description === undefined || binary === undefined) {
		throw damagedGlb();
	}
	const json = parseDescription(description);
	assertSelfContained(json);
	return { json, binary };
}
