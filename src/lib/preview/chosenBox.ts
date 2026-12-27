/** Where the chosen light elements are on the screen. */
import * as THREE from 'three';
import { boundsOfShape } from '#lib/elements/playLane.ts';
import type { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { shapeOfElement } from '#lib/elements/uploadedShapes.ts';
import { matrixOf } from './affineMatrix';

/** In CSS pixels from the upper left corner of the canvas. */
export interface ScreenBox {
	left: number;
	top: number;
	width: number;
	height: number;
}

interface Size {
	width: number;
	height: number;
}

/** Pairs of corners, whose numbers have a bit for each axis. */
const edges = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((corner) =>
	[1, 2, 4].filter((bit) => (corner & bit) === 0).map((bit) => [corner, corner | bit])
);

class ViewArea {
	private readonly area = new THREE.Box2();
	private readonly toView = new THREE.Matrix4();
	private readonly corners = Array.from({ length: 8 }, () => new THREE.Vector3());
	private readonly point = new THREE.Vector3();
	private readonly place = new THREE.Vector2();

	constructor(private readonly camera: THREE.PerspectiveCamera) {}

	/** Takes in the part of a box that is in front of the camera. */
	add({ min, max }: THREE.Box3, matrix: THREE.Matrix4): void {
		this.toView.multiplyMatrices(this.camera.matrixWorldInverse, matrix);
		const ends = [min, max];
		this.corners.forEach((corner, number) => {
			corner.set(ends[number & 1].x, ends[(number >> 1) & 1].y, ends[number >> 2].z);
			corner.applyMatrix4(this.toView);
		});
		edges.forEach(([first, second]) => this.addEdge(this.corners[first], this.corners[second]));
	}

	private addEdge(first: THREE.Vector3, second: THREE.Vector3): void {
		const nearest = -this.camera.near;
		const [firstIsSeen, secondIsSeen] = [first.z <= nearest, second.z <= nearest];
		if (firstIsSeen) {
			this.addPoint(first);
		}
		if (secondIsSeen) {
			this.addPoint(second);
		}
		if (firstIsSeen !== secondIsSeen) {
			const share = (nearest - first.z) / (second.z - first.z);
			this.addPoint(this.point.lerpVectors(first, second, share));
		}
	}

	private addPoint(place: THREE.Vector3): void {
		this.point.copy(place).applyMatrix4(this.camera.projectionMatrix);
		this.area.expandByPoint(this.place.set(this.point.x, this.point.y));
	}

	/** The part of it that is on the canvas, in whole pixels. */
	onCanvas({ width, height }: Size): ScreenBox | undefined {
		const { min, max } = this.area;
		const [left, right] = [Math.max(-1, min.x), Math.min(1, max.x)];
		const [bottom, top] = [Math.max(-1, min.y), Math.min(1, max.y)];
		if (left > right || bottom > top) {
			return undefined;
		}
		return {
			left: Math.round(((left + 1) / 2) * width),
			top: Math.round(((1 - top) / 2) * height),
			width: Math.round(((right - left) / 2) * width),
			height: Math.round(((top - bottom) / 2) * height)
		};
	}
}

/** Around all copies of the chosen elements. Undefined if none of them is in view. */
export function chosenBox(
	{ copies, matrices }: Pick<ShowPlayer, 'copies' | 'matrices'>,
	chosen: ReadonlySet<string>,
	camera: THREE.PerspectiveCamera,
	size: Size
): ScreenBox | undefined {
	if (chosen.size === 0) {
		return undefined;
	}
	camera.updateMatrixWorld();
	const area = new ViewArea(camera);
	const matrix = new THREE.Matrix4();
	const box = new THREE.Box3();
	copies.forEach(({ part }, number) => {
		const shape = shapeOfElement(part.element);
		if (chosen.has(part.element.id) && shape !== undefined) {
			const { low, high } = boundsOfShape(shape);
			box.min.set(...low);
			box.max.set(...high);
			area.add(box, matrixOf(matrices, number, matrix));
		}
	});
	return area.onCanvas(size);
}

export function isSameBox(first: ScreenBox | undefined, second: ScreenBox | undefined): boolean {
	if (first === undefined || second === undefined) {
		return first === second;
	}
	return (
		first.left === second.left &&
		first.top === second.top &&
		first.width === second.width &&
		first.height === second.height
	);
}
