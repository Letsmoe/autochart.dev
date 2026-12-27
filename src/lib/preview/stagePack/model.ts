/** Draws a stage from a stage pack. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Rgb } from '../lights/rgb';
import type { StageLights } from '../lights/stageLights';
import { disposeObject } from '../models/look';
import { glowingMaterial, setGlow } from '../stages/builder';
import { radians } from '../stages/parts';
import type { StageModel } from '../stages/stageModel';
import type { PackedLamp, PackedLaser, PackedRing, PackedStage } from './format';

/** How much of the back and centre lights colours the air. */
const airShare = 0.03;
const airTypes = [0, 4];

interface LitMaterial {
	material: THREE.MeshBasicMaterial;
	source: (lights: StageLights) => Rgb;
}

interface Ring {
	object: THREE.Object3D;
	startZ: number;
	ring: PackedRing;
}

function sourceOf(lamp: PackedLamp): LitMaterial['source'] {
	if ('event' in lamp) {
		return (lights) => lights.event(lamp.event);
	}
	return (lights) => lights.lamp(lamp.group, lamp.lamp);
}

function keyOf(lamp: PackedLamp): string {
	if ('event' in lamp) {
		return `event ${lamp.event}`;
	}
	return `group ${lamp.group} ${lamp.lamp}`;
}

function paint(object: THREE.Object3D, material: THREE.Material): void {
	object.traverse((child) => {
		if (child instanceof THREE.Mesh) {
			child.material = material;
		}
	});
}

/** Lamps that always shine alike share one material. */
function lightLamps(scene: THREE.Object3D, lamps: PackedLamp[]): LitMaterial[] {
	const materials = new Map<string, LitMaterial>();
	for (const lamp of lamps) {
		const object = scene.getObjectByName(lamp.node);
		if (object === undefined) {
			continue;
		}
		let lit = materials.get(keyOf(lamp));
		if (lit === undefined) {
			lit = { material: glowingMaterial(), source: sourceOf(lamp) };
			materials.set(keyOf(lamp), lit);
		}
		paint(object, lit.material);
	}
	return [...materials.values()];
}

function ringsOf(scene: THREE.Object3D, rings: PackedRing[]): Ring[] {
	return rings.flatMap((ring) => {
		const object = scene.getObjectByName(ring.node);
		if (object === undefined) {
			return [];
		}
		return [{ object, startZ: object.position.z, ring }];
	});
}

function turnRings(rings: Ring[], lights: StageLights): void {
	for (const { object, startZ, ring } of rings) {
		const { index, spacing, closeSpacing, farSpacing, motion } = ring;
		object.rotation.z = radians(lights.ringAngle(index, motion));
		const distances = { start: spacing, near: closeSpacing, far: farSpacing };
		object.position.z = startZ + index * (spacing - lights.ringDistance(distances, motion));
	}
}

interface Laser {
	object: THREE.Object3D;
	axis: THREE.Vector3;
	laser: PackedLaser;
}

function lasersOf(scene: THREE.Object3D, lasers: PackedLaser[]): Laser[] {
	return lasers.flatMap((laser) => {
		const object = scene.getObjectByName(laser.node);
		if (object === undefined) {
			return [];
		}
		return [{ object, axis: new THREE.Vector3(...laser.axis).normalize(), laser }];
	});
}

function turnLasers(lasers: Laser[], lights: StageLights): void {
	for (const { object, axis, laser } of lasers) {
		const degrees = laser.factor * lights.laserAngle(laser.side, laser.number);
		object.quaternion.setFromAxisAngle(axis, radians(degrees));
	}
}

export async function packedStageModel(stage: PackedStage): Promise<StageModel> {
	const bytes = new Uint8Array(stage.model).buffer;
	const { scene } = await new GLTFLoader().parseAsync(bytes, '');
	const scenery = new THREE.MeshStandardMaterial({
		color: 0x141722,
		metalness: 0.6,
		roughness: 0.45,
		flatShading: true,
		side: THREE.DoubleSide
	});
	paint(scene, scenery);
	const lit = lightLamps(scene, stage.lamps);
	const rings = ringsOf(scene, stage.rings);
	const lasers = lasersOf(scene, stage.lasers);
	const airLight = new THREE.Color(0);
	const addition = new THREE.Color();
	return {
		object: scene,
		airLight,
		pose: (lights) => {
			for (const { material, source } of lit) {
				setGlow(material.color, source(lights));
			}
			airLight.set(0);
			for (const type of airTypes) {
				setGlow(addition, lights.event(type), airShare);
				airLight.add(addition);
			}
			turnRings(rings, lights);
			turnLasers(lasers, lights);
		},
		dispose: () => {
			disposeObject(scene);
			scenery.dispose();
		}
	};
}
