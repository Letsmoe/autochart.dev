/** Draws all copies of one shape together, however many there are. */
import * as THREE from 'three';
import type { ShapePart } from '#lib/elements/shapeBuilder.ts';
import type { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { channelNumbers, lightNumbers, mostChannels } from '#lib/elements/showPlayer.ts';
import { matrixNumbers } from '#lib/elements/matrices.ts';
import { writeMatrix } from '../affineMatrix';
import { coreLayer, lightLayer } from '../lightHazePass';
import type { DrawnMaterial, PassName } from './elementMaterials';
import { frontLayer } from './look';

const layers: Record<PassName, number> = {
	solid: 0,
	light: lightLayer,
	core: coreLayer,
	front: frontLayer
};
const channelNames = ['channelA', 'channelB', 'channelC'];

/** A part of a shape and how it is drawn. */
export interface DrawnPart extends DrawnMaterial {
	part: ShapePart;
	/** Where the corners are on a picture, if the material has one. */
	uvs?: number[];
}

function geometryOf({ part, uvs }: DrawnPart): THREE.BufferGeometry {
	const geometry = new THREE.BufferGeometry();
	if (uvs !== undefined) {
		geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
	}
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
	geometry.setAttribute('normal', new THREE.Float32BufferAttribute(part.normals, 3));
	geometry.setAttribute('paint', new THREE.Float32BufferAttribute(part.paints, 3));
	geometry.setAttribute('phase', new THREE.Float32BufferAttribute(part.phases, 1));
	geometry.setIndex(part.indices);
	return geometry;
}

export class ElementCopies {
	readonly object = new THREE.Group();
	private readonly matrices: THREE.InstancedBufferAttribute;
	private readonly channels: THREE.InstancedBufferAttribute[];
	private readonly haze: THREE.InstancedBufferAttribute;
	private written = 0;

	constructor(
		parts: DrawnPart[],
		readonly capacity: number
	) {
		this.matrices = this.attribute(16);
		this.channels = channelNames.map(() => this.attribute(channelNumbers));
		this.haze = this.attribute(1);
		parts
			.filter(({ part }) => part.indices.length > 0)
			.forEach((part) => this.object.add(this.meshOf(part)));
	}

	start(): void {
		this.written = 0;
	}

	/**
	 * Takes over a copy of the player's as it is now, as long as there is room. `share` is how much of its light may
	 * be shown.
	 */
	add({ matrices, lights, glow }: ShowPlayer, number: number, share: number): void {
		const { written } = this;
		if (written === this.capacity) {
			return;
		}
		writeMatrix(
			this.matrices.array as Float32Array,
			written * 16,
			matrices,
			number * matrixNumbers
		);
		for (let channel = 0; channel < mostChannels; channel++) {
			const from = number * lightNumbers + channel * channelNumbers;
			const target = this.channels[channel].array;
			const at = written * channelNumbers;
			target[at] = lights[from] * share;
			target[at + 1] = lights[from + 1] * share;
			target[at + 2] = lights[from + 2] * share;
			target[at + 3] = lights[from + 3];
		}
		this.haze.array[written] = glow[number];
		this.written++;
	}

	finish(): void {
		for (const attribute of [this.matrices, ...this.channels, this.haze]) {
			attribute.clearUpdateRanges();
			attribute.addUpdateRange(0, this.written * attribute.itemSize);
			attribute.needsUpdate = this.written > 0;
		}
		for (const mesh of this.object.children as THREE.InstancedMesh[]) {
			mesh.count = this.written;
		}
	}

	dispose(): void {
		for (const mesh of this.object.children as THREE.InstancedMesh[]) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
	}

	private attribute(size: number): THREE.InstancedBufferAttribute {
		const attribute = new THREE.InstancedBufferAttribute(
			new Float32Array(this.capacity * size),
			size
		);
		attribute.setUsage(THREE.DynamicDrawUsage);
		return attribute;
	}

	private meshOf(drawn: DrawnPart): THREE.InstancedMesh {
		const { material, pass } = drawn;
		const geometry = geometryOf(drawn);
		channelNames.forEach((name, index) => geometry.setAttribute(name, this.channels[index]));
		geometry.setAttribute('haze', this.haze);
		const mesh = new THREE.InstancedMesh(geometry, material, this.capacity);
		mesh.instanceMatrix = this.matrices;
		mesh.frustumCulled = false;
		mesh.layers.set(layers[pass]);
		if (pass === 'front') {
			// Over the lights that shine from behind it
			mesh.renderOrder = 1;
		}
		return mesh;
	}
}
