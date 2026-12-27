/** A stage with group lighting: every lamp of every group, drawn as one instanced mesh per group. */
import * as THREE from 'three';
import type { Rgb } from '../lights/rgb';
import type { StageLights } from '../lights/stageLights';
import { centreLight, type StageBuilder } from './builder';
import type { StageInfo } from './catalog';
import { placeGroups, type GroupPlacement, type LampPlace } from './groupLayout';
import { track } from './parts';

// The levels' translations are in the stage's own units; a metre each keeps them in view.
const maxMove = 25;

interface LampPose {
	color: THREE.Color;
	matrix: THREE.Matrix4;
}

const scratch = {
	position: new THREE.Vector3(),
	scale: new THREE.Vector3(),
	rotation: new THREE.Quaternion(),
	angles: new THREE.Euler()
};

function clamped(value: number): number {
	return Math.min(maxMove, Math.max(-maxMove, value));
}

function radians(degrees: number): number {
	return (degrees * Math.PI) / 180;
}

/** Turns a ring's lamp around the ring's centre. */
function placeAroundCenter(place: LampPlace, roll: number): void {
	const center = place.center;
	if (center === undefined) {
		return;
	}
	const across = place.position[0] - center[0];
	const up = place.position[1] - center[1];
	scratch.position.x = center[0] + across * Math.cos(roll) - up * Math.sin(roll);
	scratch.position.y = center[1] + across * Math.sin(roll) + up * Math.cos(roll);
}

function poseLamp(
	lights: StageLights,
	{ group }: GroupPlacement,
	place: LampPlace,
	lamp: number,
	pose: LampPose
): void {
	scratch.position.set(...place.position);
	scratch.angles.set(...place.turn);
	if (group.rotates) {
		const roll = radians(lights.rotation(group.id, lamp, 2));
		scratch.angles.x += radians(lights.rotation(group.id, lamp, 0));
		scratch.angles.y += radians(lights.rotation(group.id, lamp, 1));
		scratch.angles.z += roll;
		placeAroundCenter(place, roll);
	}
	if (group.moves) {
		scratch.position.x += clamped(lights.translation(group.id, lamp, 0));
		scratch.position.y += clamped(lights.translation(group.id, lamp, 1));
		scratch.position.z -= clamped(lights.translation(group.id, lamp, 2));
	}
	scratch.rotation.setFromEuler(scratch.angles);
	scratch.scale.set(...place.size);
	pose.matrix.compose(scratch.position, scratch.rotation, scratch.scale);
}

/** Lasers start at their place rather than being centred on it. */
function lampGeometry(shape: GroupPlacement['shape']): THREE.BufferGeometry {
	const geometry = new THREE.BoxGeometry(1, 1, 1);
	if (shape === 'laser') {
		geometry.translate(0, 0.5, 0);
	}
	if (shape === 'points') {
		geometry.dispose();
		return new THREE.OctahedronGeometry(0.7);
	}
	return geometry;
}

/** A little light stays on moving lamps without colour, so that their movement can be seen. */
const unlit: Rgb = [0.05, 0.06, 0.09];

function groupMesh(stage: StageBuilder, placement: GroupPlacement): void {
	const material = new THREE.MeshBasicMaterial({
		fog: false,
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false
	});
	const count = placement.lamps.length;
	const mesh = new THREE.InstancedMesh(lampGeometry(placement.shape), material, count);
	mesh.frustumCulled = false;
	stage.object.add(mesh);
	const pose: LampPose = { color: new THREE.Color(), matrix: new THREE.Matrix4() };
	stage.animate((lights) => {
		placement.lamps.forEach((place, lamp) => {
			poseLamp(lights, placement, place, lamp, pose);
			mesh.setMatrixAt(lamp, pose.matrix);
			let rgb = unlit;
			if (placement.group.colors) {
				rgb = lights.lamp(placement.group.id, lamp);
			}
			pose.color.setRGB(...rgb, THREE.SRGBColorSpace).multiplyScalar(0.95);
			mesh.setColorAt(lamp, pose.color);
		});
		mesh.instanceMatrix.needsUpdate = true;
		if (mesh.instanceColor) {
			mesh.instanceColor.needsUpdate = true;
		}
	});
}

export function groupStage(info: StageInfo): (stage: StageBuilder) => void {
	return (stage) => {
		track(stage, centreLight);
		placeGroups(info).forEach((placement) => groupMesh(stage, placement));
		for (let index = 0; index < 20; index++) {
			const side = (index % 2) * 2 - 1;
			const z = -10 - Math.floor(index / 2) * 7;
			stage.box([1, 5, 1], stage.metal, [side * 14, -1, z]);
		}
		stage.haze((lights) => lights.event(0), 100, [0, 8, -95], 0.12);
		stage.air((lights) => lights.event(0), 0.04);
	};
}
