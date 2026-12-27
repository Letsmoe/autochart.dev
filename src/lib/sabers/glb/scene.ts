/** Finds what a .glb file shows and where it stands. Uploads are untrusted. */
import { combined, moved, scaled, unmoved, type Affine } from '#lib/elements/affine.ts';
import type { Triple } from '#lib/elements/model.ts';
import type { JsonObject } from '#lib/level/json.ts';
import { SaberError } from '../model';
import { entryOf, wholeNumber } from './accessors';
import { damagedGlb, listOf } from './container';

const mostNodes = 300;
const mostPrimitives = 200;

/** Triangles with one material, and what moves them to their place. */
export interface PlacedPrimitive {
	primitive: JsonObject;
	matrix: Affine;
}

function numbersOf(value: unknown, fallback: number[]): number[] {
	if (value === undefined) {
		return fallback;
	}
	if (!Array.isArray(value) || value.length !== fallback.length) {
		throw damagedGlb();
	}
	const numbers = value as unknown[];
	if (!numbers.every((number) => typeof number === 'number' && Number.isFinite(number))) {
		throw damagedGlb();
	}
	return numbers as number[];
}

function rotated([x, y, z, w]: number[]): Affine {
	const length = Math.hypot(x, y, z, w);
	if (length < 1e-6) {
		throw damagedGlb();
	}
	const [i, j, k, real] = [x / length, y / length, z / length, w / length];
	return [
		...[1 - 2 * (j * j + k * k), 2 * (i * j - k * real), 2 * (i * k + j * real), 0],
		...[2 * (i * j + k * real), 1 - 2 * (i * i + k * k), 2 * (j * k - i * real), 0],
		...[2 * (i * k - j * real), 2 * (j * k + i * real), 1 - 2 * (i * i + j * j), 0]
	];
}

function matrixOf(node: JsonObject): Affine {
	if (node.matrix !== undefined) {
		const columns = numbersOf(node.matrix, Array<number>(16).fill(0));
		return Array.from({ length: 12 }, (_, index) => columns[(index % 4) * 4 + (index >> 2)]);
	}
	return combined(
		moved(numbersOf(node.translation, [0, 0, 0]) as Triple),
		rotated(numbersOf(node.rotation, [0, 0, 0, 1])),
		scaled(numbersOf(node.scale, [1, 1, 1]) as Triple)
	);
}

function indicesOf(value: unknown): number[] {
	if (value === undefined) {
		return [];
	}
	if (!Array.isArray(value) || value.length > mostNodes) {
		throw damagedGlb();
	}
	return value.map((index) => wholeNumber(index));
}

function primitivesOf(mesh: JsonObject): JsonObject[] {
	const primitives = listOf(mesh, 'primitives', mostPrimitives);
	if (primitives.some(({ targets }) => targets !== undefined)) {
		throw new SaberError('This model has shape keys. Apply them before exporting it.');
	}
	return primitives;
}

/** Walks through the nodes of the scene that is shown. Throws SaberError. */
export function placedPrimitives(json: JsonObject): PlacedPrimitive[] {
	const nodes = listOf(json, 'nodes', mostNodes);
	const meshes = listOf(json, 'meshes', mostNodes);
	const scene = entryOf(listOf(json, 'scenes', mostNodes), wholeNumber(json.scene, 0));
	const waiting = indicesOf(scene.nodes).map((index) => ({ index, parent: unmoved }));
	const seen = new Set<number>();
	const found: PlacedPrimitive[] = [];
	for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
		// Nodes form a tree. One met twice would be drawn again and again
		if (seen.has(next.index)) {
			throw damagedGlb();
		}
		seen.add(next.index);
		const node = entryOf(nodes, next.index);
		if (node.skin !== undefined) {
			throw new SaberError('This model has bones. Apply the armature before exporting it.');
		}
		const matrix = combined(next.parent, matrixOf(node));
		waiting.push(...indicesOf(node.children).map((index) => ({ index, parent: matrix })));
		if (node.mesh !== undefined) {
			const primitives = primitivesOf(entryOf(meshes, node.mesh));
			found.push(...primitives.map((primitive) => ({ primitive, matrix })));
		}
		if (found.length > mostPrimitives) {
			throw new SaberError(
				'This model consists of too many objects. Join them before exporting it.'
			);
		}
	}
	return found;
}
