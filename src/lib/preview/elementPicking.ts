/** Which light element is at a point of the 3D view. */
import * as THREE from 'three';
import { boundsOfShape } from '#lib/elements/playLane.ts';
import type { Shape, ShapePart } from '#lib/elements/shapeBuilder.ts';
import type { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { shapeOfElement } from '#lib/elements/uploadedShapes.ts';
import { matrixOf } from './affineMatrix';

interface Point {
	x: number;
	y: number;
}

interface Size {
	width: number;
	height: number;
}

/** A corner of a shape in the view; `depth` grows with the distance. */
interface SeenCorner extends Point {
	depth: number;
}

interface Hit {
	/** In pixels; 0 on the shape itself. */
	distance: number;
	depth: number;
}

/** Most shapes are thin lines, so a click close by counts too. */
const tolerance = 14;
const nowhere: Hit = { distance: Infinity, depth: Infinity };

function isCloser(first: Hit, second: Hit): boolean {
	if (first.distance === second.distance) {
		return first.depth < second.depth;
	}
	return first.distance < second.distance;
}

function closest(hits: Hit[]): Hit {
	return hits.reduce((first, second) => {
		if (isCloser(second, first)) {
			return second;
		}
		return first;
	}, nowhere);
}

/** Undefined for a corner behind the viewer. */
function seenAt(corner: THREE.Vector4, toView: THREE.Matrix4, size: Size): SeenCorner | undefined {
	corner.applyMatrix4(toView);
	if (corner.w <= 0) {
		return undefined;
	}
	return {
		x: ((corner.x / corner.w + 1) / 2) * size.width,
		y: ((1 - corner.y / corner.w) / 2) * size.height,
		depth: corner.w
	};
}

function seenCorners(
	{ positions }: ShapePart,
	toView: THREE.Matrix4,
	size: Size
): (SeenCorner | undefined)[] {
	const corner = new THREE.Vector4();
	return Array.from({ length: positions.length / 3 }, (_, index) => {
		corner.set(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2], 1);
		return seenAt(corner, toView, size);
	});
}

function sideOf(point: Point, from: Point, to: Point): number {
	return (point.x - to.x) * (from.y - to.y) - (from.x - to.x) * (point.y - to.y);
}

function isInside(point: Point, [first, second, third]: SeenCorner[]): boolean {
	const sides = [
		sideOf(point, first, second),
		sideOf(point, second, third),
		sideOf(point, third, first)
	];
	return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
}

function hitOf(part: ShapePart, corners: (SeenCorner | undefined)[], point: Point): Hit {
	const hits: Hit[] = [];
	for (const corner of corners) {
		if (corner === undefined) {
			continue;
		}
		const distance = Math.hypot(corner.x - point.x, corner.y - point.y);
		if (distance < tolerance) {
			hits.push({ distance, depth: corner.depth });
		}
	}
	for (let index = 0; index < part.indices.length; index += 3) {
		const triangle = part.indices.slice(index, index + 3).map((number) => corners[number]);
		if (!triangle.includes(undefined) && isInside(point, triangle as SeenCorner[])) {
			hits.push({ distance: 0, depth: (triangle[0] as SeenCorner).depth });
		}
	}
	return closest(hits);
}

/** Quickly leaves out what is nowhere near the point, by the box around the shape. */
function isNear(shape: Shape, toView: THREE.Matrix4, size: Size, point: Point): boolean {
	const { low, high } = boundsOfShape(shape);
	const [xs, ys]: number[][] = [[], []];
	for (let corner = 0; corner < 8; corner++) {
		const [x, y, z] = [0, 1, 2].map((axis) => [low, high][(corner >> axis) & 1][axis]);
		const seen = seenAt(new THREE.Vector4(x, y, z, 1), toView, size);
		if (seen === undefined) {
			return true;
		}
		xs.push(seen.x);
		ys.push(seen.y);
	}
	return (
		point.x > Math.min(...xs) - tolerance &&
		point.x < Math.max(...xs) + tolerance &&
		point.y > Math.min(...ys) - tolerance &&
		point.y < Math.max(...ys) + tolerance
	);
}

export interface PickedElement {
	id: string;
	/** Metres from the camera, straight ahead. */
	depth: number;
}

/** The nearest element at the point, or one close to it. Dark ones can be picked only if chosen. */
export function pickedElement(
	{ copies, brightness, matrices }: ShowPlayer,
	chosen: ReadonlySet<string>,
	camera: THREE.PerspectiveCamera,
	size: Size,
	point: Point
): PickedElement | undefined {
	const view = new THREE.Matrix4().multiplyMatrices(
		camera.projectionMatrix,
		camera.matrixWorldInverse
	);
	const toView = new THREE.Matrix4();
	let picked: string | undefined;
	let best = nowhere;
	copies.forEach(({ part }, number) => {
		const { id } = part.element;
		const shape = shapeOfElement(part.element);
		if (shape === undefined || (brightness[number] === 0 && !chosen.has(id))) {
			return;
		}
		matrixOf(matrices, number, toView).premultiply(view);
		if (!isNear(shape, toView, size, point)) {
			return;
		}
		const nearest = closest(
			[shape.glow, shape.body].map((drawn) => hitOf(drawn, seenCorners(drawn, toView, size), point))
		);
		if (isCloser(nearest, best)) {
			best = nearest;
			picked = id;
		}
	});
	if (picked === undefined) {
		return undefined;
	}
	return { id: picked, depth: best.depth };
}
