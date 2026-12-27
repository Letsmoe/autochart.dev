/**
 * Turns an uploaded .glb file into a saber or a shape. Only what those need is taken over, so names, scripts,
 * extras and everything unknown stay behind. Runs in the browser before an upload and again on the server.
 */
import { applied, type Affine } from '#lib/elements/affine.ts';
import type { Triple } from '#lib/elements/model.ts';
import type { JsonObject } from '#lib/level/json.ts';
import type { ModelKind } from '#lib/shared/sabers.ts';
import { SaberError, saberLimits, type SaberMesh, type SaberPart } from '../model';
import { Accessors, wholeNumber } from './accessors';
import { damagedGlb, openGlb } from './container';
import { assertFitsHand, assertFitsShow } from './fit';
import { MaterialReader } from './materials';
import { placedPrimitives, type PlacedPrimitive } from './scene';

const triangleMode = 4;
const farthestUv = 1000;

/** Triangles with the same material. */
interface Pile {
	positions: number[];
	normals: number[];
	uvs: number[];
	indices: number[];
}

/** How large the primitives are, without reading them. */
interface Budget {
	vertices: number;
	triangles: number;
}

function attributesOf(primitive: JsonObject): JsonObject {
	const { attributes } = primitive;
	if (typeof attributes !== 'object' || attributes === null) {
		throw damagedGlb();
	}
	return attributes as JsonObject;
}

/** The same few bytes can be named many times, so the sum counts and not the size of the file. */
function spend(budget: Budget, accessors: Accessors, primitive: JsonObject): void {
	const vertices = accessors.countOf(attributesOf(primitive).POSITION);
	let corners = vertices;
	if (primitive.indices !== undefined) {
		corners = accessors.countOf(primitive.indices);
	}
	budget.vertices += vertices;
	budget.triangles += corners / 3;
	if (budget.triangles > saberLimits.triangles || budget.vertices > saberLimits.vertices) {
		throw new SaberError(
			`A model may have up to ${saberLimits.triangles} triangles and ${saberLimits.vertices} corners.`
		);
	}
}

function cross(first: Triple, second: Triple): Triple {
	return [
		first[1] * second[2] - first[2] * second[1],
		first[2] * second[0] - first[0] * second[2],
		first[0] * second[1] - first[1] * second[0]
	];
}

function tripleAt(numbers: number[], index: number): Triple {
	return [numbers[index * 3], numbers[index * 3 + 1], numbers[index * 3 + 2]];
}

function normalized(vector: Triple): Triple {
	const length = Math.hypot(...vector);
	if (length > 1e-12 && Number.isFinite(length)) {
		return vector.map((value) => value / length) as Triple;
	}
	return [0, 1, 0];
}

/** For a mesh without normals: the mean of the triangles around each corner, larger ones counting more. */
function smoothNormals(positions: number[], indices: number[]): number[] {
	const sums = Array<number>(positions.length).fill(0);
	for (let start = 0; start < indices.length; start += 3) {
		const corners = indices.slice(start, start + 3);
		const [first, second, third] = corners.map((corner) => tripleAt(positions, corner));
		const side = second.map((value, axis) => value - first[axis]) as Triple;
		const otherSide = third.map((value, axis) => value - first[axis]) as Triple;
		const facing = cross(side, otherSide);
		corners.forEach((corner) =>
			facing.forEach((value, axis) => (sums[corner * 3 + axis] += value))
		);
	}
	return sums;
}

/** Moves directions along with a mesh, right also if it is stretched or mirrored. */
function directionMatrix(matrix: Affine): Affine {
	const [first, second, third] = [0, 1, 2].map(
		(column) => [matrix[column], matrix[column + 4], matrix[column + 8]] as Triple
	);
	let columns = [cross(second, third), cross(third, first), cross(first, second)];
	if (isMirrored(matrix)) {
		columns = columns.map((column) => column.map((value) => -value) as Triple);
	}
	const [x, y, z] = columns;
	return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0];
}

function isMirrored(matrix: Affine): boolean {
	const x: Triple = [matrix[0], matrix[4], matrix[8]];
	const facing = cross(x, [matrix[1], matrix[5], matrix[9]]);
	return facing[0] * matrix[2] + facing[1] * matrix[6] + facing[2] * matrix[10] < 0;
}

function readIndices(accessors: Accessors, primitive: JsonObject, vertices: number): number[] {
	let indices = Array.from({ length: vertices }, (_, index) => index);
	if (primitive.indices !== undefined) {
		const { indices: index } = primitive;
		indices = accessors.read(index, 'SCALAR', accessors.countOf(index));
	}
	if (indices.length % 3 !== 0 || !indices.every((index) => index < vertices)) {
		throw damagedGlb();
	}
	return indices;
}

function readUvs(accessors: Accessors, attributes: JsonObject, vertices: number): number[] {
	if (attributes.TEXCOORD_0 === undefined) {
		return Array<number>(vertices * 2).fill(0);
	}
	const uvs = accessors.read(attributes.TEXCOORD_0, 'VEC2', vertices);
	if (!uvs.every((value) => Math.abs(value) <= farthestUv)) {
		throw damagedGlb();
	}
	return uvs;
}

function addPrimitive(pile: Pile, accessors: Accessors, placed: PlacedPrimitive): void {
	const { primitive, matrix } = placed;
	if (wholeNumber(primitive.mode, triangleMode) !== triangleMode) {
		throw new SaberError(
			'A model has to consist of triangles only, without loose lines or points.'
		);
	}
	const attributes = attributesOf(primitive);
	const vertices = accessors.countOf(attributes.POSITION);
	const positions = accessors.readFloats(attributes.POSITION, 'VEC3', vertices);
	const indices = readIndices(accessors, primitive, vertices);
	let normals: number[];
	if (attributes.NORMAL === undefined) {
		normals = smoothNormals(positions, indices);
	} else {
		normals = accessors.readFloats(attributes.NORMAL, 'VEC3', vertices);
	}
	if (isMirrored(matrix)) {
		indices.reverse();
	}
	const firstVertex = pile.positions.length / 3;
	const directions = directionMatrix(matrix);
	for (let vertex = 0; vertex < vertices; vertex++) {
		pile.positions.push(...applied(matrix, tripleAt(positions, vertex)));
		pile.normals.push(...normalized(applied(directions, tripleAt(normals, vertex))));
	}
	indices.forEach((index) => pile.indices.push(firstVertex + index));
	readUvs(accessors, attributes, vertices).forEach((value) => pile.uvs.push(value));
}

function pilesOf(accessors: Accessors, placed: PlacedPrimitive[]): Map<unknown, Pile> {
	const budget: Budget = { vertices: 0, triangles: 0 };
	const piles = new Map<unknown, Pile>();
	for (const entry of placed) {
		spend(budget, accessors, entry.primitive);
		const { material } = entry.primitive;
		const pile = piles.get(material) || { positions: [], normals: [], uvs: [], indices: [] };
		piles.set(material, pile);
		addPrimitive(pile, accessors, entry);
	}
	if (piles.size > saberLimits.parts) {
		throw new SaberError(`A model may have up to ${saberLimits.parts} materials.`);
	}
	return piles;
}

function joinedMesh(piles: Pile[], looks: Omit<SaberPart, 'firstIndex' | 'indexCount'>[]) {
	const indices: number[] = [];
	const parts: SaberPart[] = [];
	let firstVertex = 0;
	piles.forEach((pile, number) => {
		parts.push({
			...looks[number],
			firstIndex: indices.length,
			indexCount: pile.indices.length
		});
		pile.indices.forEach((index) => indices.push(firstVertex + index));
		firstVertex += pile.positions.length / 3;
	});
	return {
		positions: new Float32Array(piles.flatMap(({ positions }) => positions)),
		normals: new Float32Array(piles.flatMap(({ normals }) => normals)),
		uvs: new Float32Array(piles.flatMap(({ uvs }) => uvs)),
		indices: new Uint16Array(indices),
		parts
	};
}

/** Players have to tell their hands apart. A shape may do without any colour of its element. */
function assertHasHandColor(looks: { role: SaberPart['role'] }[]): void {
	if (!looks.some(({ role }) => role === 'lit' || role === 'glow')) {
		throw new SaberError(
			'Nothing on this saber takes the player’s colour. Name a material “SaberColor” or “SaberGlow”.'
		);
	}
}

/** Throws SaberError with what to change. */
export function readGlb(bytes: Uint8Array, kind: ModelKind = 'saber'): SaberMesh {
	if (bytes.length > saberLimits.uploadBytes) {
		throw new SaberError(`A model may have up to ${saberLimits.uploadBytes / 1_000_000} MB.`);
	}
	const glb = openGlb(bytes);
	const accessors = new Accessors(glb);
	const piles = pilesOf(accessors, placedPrimitives(glb.json));
	const materials = new MaterialReader(glb, accessors);
	const looks = [...piles.keys()].map((material) => materials.read(material));
	const mesh = { ...joinedMesh([...piles.values()], looks), textures: materials.textures };
	if (kind === 'shape') {
		assertFitsShow(mesh);
		return mesh;
	}
	assertHasHandColor(looks);
	assertFitsHand(mesh);
	return mesh;
}
