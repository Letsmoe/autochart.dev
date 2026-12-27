/** Sparks that fly off a cut and fall. */
import * as THREE from 'three';
import { softSpotTexture } from '#lib/preview/models/look.ts';

const sparkCount = 240;
const sparksPerCut = 36;
const gravity = 5;
const lifeSeconds = 0.9;

export class Sparks {
	readonly object: THREE.Points;
	private positions = new Float32Array(sparkCount * 3);
	private colors = new Float32Array(sparkCount * 3);
	private velocities = Array.from({ length: sparkCount }, () => new THREE.Vector3());
	private lives = new Float32Array(sparkCount);
	private next = 0;

	constructor(private palette: THREE.Color[]) {
		const shape = new THREE.BufferGeometry();
		shape.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
		shape.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
		const look = new THREE.PointsMaterial({
			map: softSpotTexture(),
			size: 0.13,
			vertexColors: true,
			transparent: true,
			blending: THREE.AdditiveBlending,
			depthWrite: false,
			depthTest: false
		});
		this.object = new THREE.Points(shape, look);
		this.object.frustumCulled = false;
	}

	/** Throws sparks along a direction, to both sides. */
	burst(from: THREE.Vector3, along: THREE.Vector3): void {
		for (let count = 0; count < sparksPerCut; count += 1) {
			const index = this.next;
			this.next = (this.next + 1) % sparkCount;
			const speed = (Math.random() * 2 - 1) * 5;
			const spread = new THREE.Vector3().randomDirection().multiplyScalar(1.2);
			this.velocities[index].copy(along).multiplyScalar(speed).add(spread);
			this.lives[index] = lifeSeconds * (0.4 + 0.6 * Math.random());
			from.toArray(this.positions, index * 3);
		}
	}

	isFlying(): boolean {
		return this.lives.some((life) => life > 0);
	}

	move(seconds: number): void {
		for (let index = 0; index < sparkCount; index += 1) {
			this.moveSpark(index, seconds);
		}
		this.object.geometry.attributes.position.needsUpdate = true;
		this.object.geometry.attributes.color.needsUpdate = true;
	}

	private moveSpark(index: number, seconds: number): void {
		const velocity = this.velocities[index];
		this.lives[index] = Math.max(0, this.lives[index] - seconds);
		velocity.y -= gravity * seconds;
		this.positions[index * 3] += velocity.x * seconds;
		this.positions[index * 3 + 1] += velocity.y * seconds;
		this.positions[index * 3 + 2] += velocity.z * seconds;
		const brightness = (this.lives[index] / lifeSeconds) * 2;
		const { r, g, b } = this.palette[index % this.palette.length];
		this.colors.set([r * brightness, g * brightness, b * brightness], index * 3);
	}
}
