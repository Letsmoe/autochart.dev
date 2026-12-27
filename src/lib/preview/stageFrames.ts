/** Stands in for the parts of the game's stage that a light show places and the site has no model of. */
import * as THREE from 'three';
import type { StageCopy } from '#lib/elements/stagePlayer.ts';
import { matrixOf } from './affineMatrix';
import { frontLayer } from './models/look';

const frameColor = 0xc7d2ee;
const chosenColor = 0x1fd0ff;
/** The size of the parts is unknown, so all frames have the same. */
const frameSize = 1;
/** Beyond that many they would only hide the show. */
const mostFrames = 1000;

export class StageFrames {
	readonly object: THREE.LineSegments;
	private readonly ends: THREE.Vector3[];
	private readonly places: THREE.BufferAttribute;
	private readonly colors: THREE.BufferAttribute;
	private readonly middle = new THREE.Vector3();
	private readonly corner = new THREE.Vector3();
	private readonly matrix = new THREE.Matrix4();
	private readonly turn = new THREE.Euler(0, 0, 0, 'YXZ');
	private count = 0;

	constructor() {
		const box = new THREE.BoxGeometry(frameSize, frameSize, frameSize);
		const edges = new THREE.EdgesGeometry(box);
		const corners = edges.getAttribute('position');
		this.ends = Array.from({ length: corners.count }, (_, index) =>
			new THREE.Vector3().fromBufferAttribute(corners, index)
		);
		box.dispose();
		edges.dispose();
		const numbers = mostFrames * this.ends.length * 3;
		this.places = new THREE.BufferAttribute(new Float32Array(numbers), 3);
		this.colors = new THREE.BufferAttribute(new Float32Array(numbers), 3);
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', this.places);
		geometry.setAttribute('color', this.colors);
		const material = new THREE.LineBasicMaterial({
			vertexColors: true,
			transparent: true,
			opacity: 0.85,
			depthTest: false,
			fog: false
		});
		this.object = new THREE.LineSegments(geometry, material);
		this.object.frustumCulled = false;
		this.object.layers.set(frontLayer);
	}

	/** Leaves out what is hidden, and what stays where the stage has it, since nobody here knows where that is. */
	show(copies: readonly StageCopy[], chosen: ReadonlySet<string>): void {
		this.count = 0;
		for (const copy of copies) {
			const { position, brightness, element } = copy;
			if (position !== undefined && brightness !== 0 && this.count < mostFrames) {
				this.middle.fromArray(position);
				this.add(copy, chosen.has(element.id));
			}
		}
		this.places.needsUpdate = true;
		this.colors.needsUpdate = true;
		this.object.geometry.setDrawRange(0, this.count * this.ends.length);
	}

	dispose(): void {
		this.object.geometry.dispose();
		(this.object.material as THREE.Material).dispose();
	}

	/** Around `middle`. */
	private add({ rotation, around }: StageCopy, isChosen: boolean): void {
		this.turn.set(0, 0, 0);
		if (rotation !== undefined) {
			const [x, y, z] = [...rotation].map(THREE.MathUtils.degToRad);
			this.turn.set(x, y, z);
		}
		const color = new THREE.Color(frameColor);
		if (isChosen) {
			color.set(chosenColor);
		}
		const first = this.count * this.ends.length;
		matrixOf(around, 0, this.matrix);
		this.ends.forEach((end, index) => {
			this.corner.copy(end).applyEuler(this.turn).add(this.middle).applyMatrix4(this.matrix);
			this.places.setXYZ(first + index, this.corner.x, this.corner.y, this.corner.z);
			this.colors.setXYZ(first + index, color.r, color.g, color.b);
		});
		this.count++;
	}
}
