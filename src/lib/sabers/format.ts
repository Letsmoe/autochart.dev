/** Writes and reads the site's own files of sabers and shapes. docs/sabers.md describes every byte. */
import type { ModelKind } from '#lib/shared/sabers.ts';
import { saberLimits, saberRoles, SaberError, type SaberMesh, type SaberPart } from './model';

/** "ACSB" and "ACSM", so that nobody can pass one off as the other. */
const magicNumbers: Record<ModelKind, number> = { saber: 0x42534341, shape: 0x4d534341 };
const formatVersion = 1;
const headerBytes = 32;
const partBytes = 32;
const textureEntryBytes = 8;
const vertexBytes = 32;
const noTexture = 255;

interface Counts {
	vertices: number;
	indices: number;
	parts: number;
	textures: number;
}

/** Where each section starts. */
interface Layout {
	parts: number;
	textureEntries: number;
	vertices: number;
	indices: number;
	textures: number;
}

function aligned(bytes: number): number {
	return Math.ceil(bytes / 4) * 4;
}

function layoutOf({ vertices, indices, parts, textures }: Counts): Layout {
	const textureEntries = headerBytes + parts * partBytes;
	const firstVertex = textureEntries + textures * textureEntryBytes;
	const firstIndex = firstVertex + vertices * vertexBytes;
	return {
		parts: headerBytes,
		textureEntries,
		vertices: firstVertex,
		indices: firstIndex,
		textures: firstIndex + aligned(indices * 2)
	};
}

function writePart(view: DataView, start: number, part: SaberPart): void {
	view.setUint8(start, saberRoles.indexOf(part.role));
	view.setUint8(start + 1, noTexture);
	if (part.texture !== undefined) {
		view.setUint8(start + 1, part.texture);
	}
	part.color.forEach((value, channel) => view.setUint8(start + 4 + channel, value));
	view.setUint32(start + 8, part.firstIndex, true);
	view.setUint32(start + 12, part.indexCount, true);
	view.setFloat32(start + 16, part.metalness, true);
	view.setFloat32(start + 20, part.roughness, true);
	view.setFloat32(start + 24, part.glow, true);
}

function writeVertices(view: DataView, start: number, mesh: SaberMesh): void {
	const { positions, normals, uvs } = mesh;
	for (let vertex = 0; vertex < positions.length / 3; vertex++) {
		const values = [
			...positions.subarray(vertex * 3, vertex * 3 + 3),
			...normals.subarray(vertex * 3, vertex * 3 + 3),
			...uvs.subarray(vertex * 2, vertex * 2 + 2)
		];
		const first = start + vertex * vertexBytes;
		values.forEach((value, index) => view.setFloat32(first + index * 4, value, true));
	}
}

export function writeSaber(mesh: SaberMesh, kind: ModelKind = 'saber'): Uint8Array {
	const counts: Counts = {
		vertices: mesh.positions.length / 3,
		indices: mesh.indices.length,
		parts: mesh.parts.length,
		textures: mesh.textures.length
	};
	const layout = layoutOf(counts);
	const textureBytes = mesh.textures.reduce((sum, { length }) => sum + aligned(length), 0);
	const bytes = new Uint8Array(layout.textures + textureBytes);
	const view = new DataView(bytes.buffer);
	const { vertices, indices, parts, textures } = counts;
	const magic = magicNumbers[kind];
	const header = [magic, formatVersion, bytes.length, vertices, indices, parts, textures];
	header.forEach((value, index) => view.setUint32(index * 4, value, true));
	mesh.parts.forEach((part, index) => writePart(view, layout.parts + index * partBytes, part));
	writeVertices(view, layout.vertices, mesh);
	mesh.indices.forEach((value, index) => view.setUint16(layout.indices + index * 2, value, true));
	let offset = layout.textures;
	mesh.textures.forEach((texture, index) => {
		const entry = layout.textureEntries + index * textureEntryBytes;
		view.setUint32(entry, offset, true);
		view.setUint32(entry + 4, texture.length, true);
		bytes.set(texture, offset);
		offset += aligned(texture.length);
	});
	return bytes;
}

function assertThat(condition: boolean): void {
	if (!condition) {
		throw new SaberError('This is not a file of the right kind, or it is damaged.');
	}
}

function readCounts(view: DataView, magic: number): Counts {
	assertThat(view.byteLength >= headerBytes && view.getUint32(0, true) === magic);
	if (view.getUint32(4, true) !== formatVersion) {
		throw new SaberError('This file is in a newer format.');
	}
	assertThat(view.getUint32(8, true) === view.byteLength);
	const [vertices, indices, parts, textures] = [12, 16, 20, 24].map((start) =>
		view.getUint32(start, true)
	);
	assertThat(vertices <= saberLimits.vertices && indices <= saberLimits.triangles * 3);
	assertThat(indices % 3 === 0);
	assertThat(parts <= saberLimits.parts && textures <= saberLimits.textures);
	return { vertices, indices, parts, textures };
}

function inRange(value: number, maximum: number): number {
	assertThat(value >= 0 && value <= maximum);
	return value;
}

function readPart(view: DataView, start: number, counts: Counts): SaberPart {
	const role = saberRoles[view.getUint8(start)];
	assertThat(role !== undefined);
	let texture: number | undefined = view.getUint8(start + 1);
	if (texture === noTexture) {
		texture = undefined;
	}
	assertThat(texture === undefined || texture < counts.textures);
	const firstIndex = view.getUint32(start + 8, true);
	const indexCount = view.getUint32(start + 12, true);
	assertThat(firstIndex % 3 === 0 && indexCount % 3 === 0);
	assertThat(firstIndex + indexCount <= counts.indices);
	return {
		role,
		texture,
		color: [view.getUint8(start + 4), view.getUint8(start + 5), view.getUint8(start + 6)],
		metalness: inRange(view.getFloat32(start + 16, true), 1),
		roughness: inRange(view.getFloat32(start + 20, true), 1),
		glow: inRange(view.getFloat32(start + 24, true), saberLimits.glow),
		firstIndex,
		indexCount
	};
}

function readVertices(view: DataView, start: number, count: number) {
	const positions = new Float32Array(count * 3);
	const normals = new Float32Array(count * 3);
	const uvs = new Float32Array(count * 2);
	for (let vertex = 0; vertex < count; vertex++) {
		const values = Array.from({ length: 8 }, (_, index) =>
			view.getFloat32(start + vertex * vertexBytes + index * 4, true)
		);
		assertThat(values.every(Number.isFinite));
		positions.set(values.slice(0, 3), vertex * 3);
		normals.set(values.slice(3, 6), vertex * 3);
		uvs.set(values.slice(6), vertex * 2);
	}
	return { positions, normals, uvs };
}

function readIndices(view: DataView, start: number, counts: Counts): Uint16Array {
	const indices = new Uint16Array(counts.indices);
	for (let index = 0; index < indices.length; index++) {
		indices[index] = view.getUint16(start + index * 2, true);
		assertThat(indices[index] < counts.vertices);
	}
	return indices;
}

/** Throws SaberError. */
export function readSaber(bytes: Uint8Array, kind: ModelKind = 'saber'): SaberMesh {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const counts = readCounts(view, magicNumbers[kind]);
	const layout = layoutOf(counts);
	assertThat(layout.textures <= bytes.length);
	const parts = Array.from({ length: counts.parts }, (_, index) =>
		readPart(view, layout.parts + index * partBytes, counts)
	);
	const textures = Array.from({ length: counts.textures }, (_, index) => {
		const entry = layout.textureEntries + index * textureEntryBytes;
		const offset = view.getUint32(entry, true);
		const length = view.getUint32(entry + 4, true);
		assertThat(offset >= layout.textures && offset + length <= bytes.length);
		return bytes.slice(offset, offset + length);
	});
	return {
		...readVertices(view, layout.vertices, counts.vertices),
		indices: readIndices(view, layout.indices, counts),
		parts,
		textures
	};
}
