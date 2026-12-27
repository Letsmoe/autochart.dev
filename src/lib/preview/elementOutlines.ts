/** Boxes around the chosen light elements, all in one drawing. */
import * as THREE from 'three';
import type { Triple } from '#lib/elements/model.ts';
import { boundsOfShape } from '#lib/elements/playLane.ts';
import type { Shape } from '#lib/elements/shapeBuilder.ts';
import type { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { shapeOfElement } from '#lib/elements/uploadedShapes.ts';
import { matrixOf } from './affineMatrix';
import { frontLayer } from './models/look';

const outlineColor = 0x1fd0ff;
/** Metres between a shape and its box. */
const margin = 0.05;
/** Beyond that many the boxes would hide what they are around. */
const mostBoxes = 1500;
/** Numbers of the 24 ends of a box's 12 edges. */
const boxNumbers = 72;

/** The ends of the edges of a box around a shape, two by two. */
function boxOf(shape: Shape): THREE.Vector3[] {
	const { low, high } = boundsOfShape(shape);
	const size = high.map((value, axis) => value - low[axis]) as Triple;
	const middle = high.map((value, axis) => (value + low[axis]) / 2) as Triple;
	const box = new THREE.BoxGeometry(...size).translate(...middle);
	const edges = new THREE.EdgesGeometry(box);
	const places = edges.getAttribute('position');
	const ends = Array.from({ length: places.count }, (_, index) =>
		new THREE.Vector3().fromBufferAttribute(places, index)
	);
	box.dispose();
	edges.dispose();
	return ends;
}

export class ElementOutlines {
	readonly object: THREE.LineSegments;
	private readonly places = new THREE.BufferAttribute(new Float32Array(mostBoxes * boxNumbers), 3);
	private readonly boxes = new WeakMap<Shape, THREE.Vector3[]>();
	private readonly corner = new THREE.Vector3();
	private readonly matrix = new THREE.Matrix4();
	private readonly middle = new THREE.Vector3();
	private count = 0;

	constructor() {
		const geometry = new THREE.BufferGeometry().setAttribute('position', this.places);
		const material = new THREE.LineBasicMaterial({
			color: outlineColor,
			transparent: true,
			opacity: 0.7,
			depthTest: false,
			fog: false
		});
		this.places.setUsage(THREE.DynamicDrawUsage);
		this.object = new THREE.LineSegments(geometry, material);
		this.object.frustumCulled = false;
		this.object.layers.set(frontLayer);
	}

	show({ copies, matrices }: ShowPlayer, chosen: ReadonlySet<string>): void {
		this.count = 0;
		for (let number = 0; number < copies.length && this.count < mostBoxes; number++) {
			const { element } = copies[number].part;
			const shape = shapeOfElement(element);
			if (chosen.has(element.id) && shape !== undefined) {
				this.add(shape, matrixOf(matrices, number, this.matrix));
			}
		}
		this.places.needsUpdate = true;
		this.object.geometry.setDrawRange(0, (this.count * boxNumbers) / 3);
	}

	dispose(): void {
		this.object.geometry.dispose();
		(this.object.material as THREE.Material).dispose();
	}

	private add(shape: Shape, matrix: THREE.Matrix4): void {
		let box = this.boxes.get(shape);
		if (box === undefined) {
			box = boxOf(shape);
			this.boxes.set(shape, box);
		}
		this.middle.setFromMatrixPosition(matrix);
		const first = (this.count * boxNumbers) / 3;
		box.forEach((end, index) => {
			this.corner.copy(end).applyMatrix4(matrix);
			this.corner.x += margin * Math.sign(this.corner.x - this.middle.x);
			this.corner.y += margin * Math.sign(this.corner.y - this.middle.y);
			this.corner.z += margin * Math.sign(this.corner.z - this.middle.z);
			this.places.setXYZ(first + index, this.corner.x, this.corner.y, this.corner.z);
		});
		this.count++;
	}
}
