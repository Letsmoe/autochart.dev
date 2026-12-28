/** The preview's saber: a design and the trail behind it. */
import * as THREE from 'three';
import type { SaberMesh } from '#lib/sabers/model.ts';
import { type Point, type SaberMovement, SaberPath, type SaberPose } from '../saberMotion';
import type { Hand } from '../timeline';
import { frontLayer } from './look';
import { SaberMeshModel } from './saberMesh';

const bladeLength = 1;
const trailSteps = 28;
const trailSeconds = 0.13;
// The trail starts part way up the blade.
const trailInnerShare = 0.35;

function vectorOf(point: Point): THREE.Vector3 {
	return new THREE.Vector3(point.x, point.y, point.z);
}

/** A design's blade points along y and its top along z. */
function attitude({ blade, top }: SaberPose): THREE.Quaternion {
	const [y, z] = [vectorOf(blade), vectorOf(top)];
	const x = new THREE.Vector3().crossVectors(y, z);
	return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

function pointOnBlade(pose: SaberPose, share: number): THREE.Vector3 {
	return vectorOf(pose.grip).addScaledVector(vectorOf(pose.blade), share * bladeLength);
}

/** A strip of quads along the path of the blade. */
function trailGeometry(): THREE.BufferGeometry {
	const corners: number[] = [];
	for (let quad = 0; quad < trailSteps; quad++) {
		const first = quad * 2;
		corners.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
	}
	const vertices = (trailSteps + 1) * 6;
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
	geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertices), 3));
	geometry.setIndex(corners);
	return geometry;
}

/** A saber and the light it leaves behind, posed for any moment without knowing the one before. */
export class SaberModel {
	readonly object = new THREE.Group();
	private saber = new THREE.Group();
	private design: SaberMeshModel | undefined;
	private colors = { own: '#ffffff', other: '#ffffff' };
	private trail = new THREE.Mesh(
		trailGeometry(),
		new THREE.MeshBasicMaterial({
			vertexColors: true,
			transparent: true,
			blending: THREE.AdditiveBlending,
			side: THREE.DoubleSide,
			depthWrite: false
		})
	);

	path: SaberMovement;

	constructor(hand: Hand) {
		this.path = new SaberPath([], [], hand);
		this.trail.frustumCulled = false;
		this.trail.layers.set(frontLayer);
		this.object.add(this.saber, this.trail);
	}

	/** `onload` is told once textures can be seen that were still missing. */
	setDesign(mesh: SaberMesh, onload: () => void): void {
		this.design?.dispose();
		this.design = new SaberMeshModel(mesh, onload);
		this.design.setColors(this.colors.own, this.colors.other);
		this.saber.clear();
		this.saber.add(this.design.object);
	}

	dispose(): void {
		this.design?.dispose();
		this.trail.geometry.dispose();
		this.trail.material.dispose();
	}

	/** The trail fades to black, which adds nothing, along its length and towards the grip. */
	setColors(own: string, other: string): void {
		this.colors = { own, other };
		this.design?.setColors(own, other);
		const color = new THREE.Color(own);
		const colors = this.trail.geometry.getAttribute('color');
		for (let step = 0; step <= trailSteps; step++) {
			const fade = 0.7 * (1 - step / trailSteps) ** 1.6;
			colors.setXYZ(step * 2, color.r * fade * 0.15, color.g * fade * 0.15, color.b * fade * 0.15);
			colors.setXYZ(step * 2 + 1, color.r * fade, color.g * fade, color.b * fade);
		}
		colors.needsUpdate = true;
	}

	pose(seconds: number): void {
		const pose = this.path.at(seconds);
		this.saber.position.copy(vectorOf(pose.grip));
		this.saber.quaternion.copy(attitude(pose));
		this.poseTrail(seconds);
	}

	private poseTrail(seconds: number): void {
		const positions = this.trail.geometry.getAttribute('position');
		for (let step = 0; step <= trailSteps; step++) {
			const pose = this.path.at(seconds - (step / trailSteps) * trailSeconds);
			const inner = pointOnBlade(pose, trailInnerShare);
			const tip = pointOnBlade(pose, 1);
			positions.setXYZ(step * 2, inner.x, inner.y, inner.z);
			positions.setXYZ(step * 2 + 1, tip.x, tip.y, tip.z);
		}
		positions.needsUpdate = true;
	}
}
