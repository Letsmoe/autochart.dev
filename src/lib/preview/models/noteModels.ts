/** The preview's notes, whole and cut into halves. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CutDirection } from '#lib/level/index.ts';
import type { Hand } from '../timeline';
import { glow } from './look';

const noteSize = 0.46;
const faceZ = noteSize / 2 + 0.004;
const cornerRadius = 0.055;

/** The wide triangle on a note's face: its base along the top edge, its tip towards the centre. */
function arrowGeometry(): THREE.BufferGeometry {
	const halfWidth = 0.17;
	const top = 0.175;
	const tip = 0.035;
	const corner = 0.022;
	const shape = new THREE.Shape();
	shape.moveTo(-halfWidth + corner, top);
	shape.lineTo(halfWidth - corner, top);
	shape.quadraticCurveTo(halfWidth, top, halfWidth - corner, top - corner);
	shape.lineTo(corner, tip + corner * 0.4);
	shape.quadraticCurveTo(0, tip, -corner, tip + corner * 0.4);
	shape.lineTo(-halfWidth + corner, top - corner);
	shape.quadraticCurveTo(-halfWidth, top, -halfWidth + corner, top);
	return new THREE.ShapeGeometry(shape);
}

/** Pushes everything beyond the middle back onto it, which closes the half with a flat side. */
function halfOf(cube: THREE.BufferGeometry, side: number): THREE.BufferGeometry {
	const half = cube.clone();
	const positions = half.getAttribute('position');
	for (let index = 0; index < positions.count; index++) {
		if (positions.getX(index) * side < 0) {
			positions.setX(index, 0);
		}
	}
	half.computeVertexNormals();
	return half;
}

function bodyMaterial(): THREE.MeshPhysicalMaterial {
	return new THREE.MeshPhysicalMaterial({
		emissiveIntensity: 0.3,
		metalness: 0.4,
		roughness: 0.4,
		clearcoat: 0.35,
		clearcoatRoughness: 0.25
	});
}

/** Shared shapes and materials of all notes. Unturned, an arrow points down and faces the player. */
export class NoteModels {
	private cube = new RoundedBoxGeometry(noteSize, noteSize, noteSize, 5, cornerRadius);
	private arrow = arrowGeometry();
	private dot = new THREE.CircleGeometry(0.085, 32);
	private halves = [halfOf(this.cube, -1), halfOf(this.cube, 1)];
	private cutFace = new THREE.PlaneGeometry(noteSize * 0.94, noteSize * 0.94);
	private faceGlow = new THREE.MeshBasicMaterial({
		color: new THREE.Color(1, 1, 1).multiplyScalar(glow.noteFace)
	});
	private bodies = { left: bodyMaterial(), right: bodyMaterial() };
	private cutGlow = {
		left: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
		right: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
	};

	setColor(hand: Hand, color: string): void {
		this.bodies[hand].color.set(color);
		this.bodies[hand].emissive.set(color);
		this.cutGlow[hand].color.set(color).multiplyScalar(glow.cutFace);
	}

	note(hand: Hand, direction: number): THREE.Object3D {
		const note = new THREE.Group();
		const face = new THREE.Mesh(this.arrow, this.faceGlow);
		if (direction === CutDirection.any) {
			face.geometry = this.dot;
		}
		face.position.z = faceZ;
		note.add(new THREE.Mesh(this.cube, this.bodies[hand]), face);
		return note;
	}

	/** The left and right half of a cut note, with the cut surface glowing. */
	halvesOf(hand: Hand): THREE.Object3D[] {
		return this.halves.map((geometry, index) => {
			const half = new THREE.Group();
			const cutFace = new THREE.Mesh(this.cutFace, this.cutGlow[hand]);
			cutFace.rotation.y = Math.PI / 2;
			cutFace.position.x = [0.002, -0.002][index];
			half.add(new THREE.Mesh(geometry, this.bodies[hand]), cutFace);
			return half;
		});
	}

	dispose(): void {
		const shapes = [this.cube, this.arrow, this.dot, this.cutFace, ...this.halves];
		const materials = [
			this.faceGlow,
			...Object.values(this.bodies),
			...Object.values(this.cutGlow)
		];
		[...shapes, ...materials].forEach((resource) => resource.dispose());
	}
}
