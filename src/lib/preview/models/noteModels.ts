/** The preview's notes, whole and cut into halves, and the links of chains. */
import * as THREE from 'three';
import { CutDirection } from '#lib/level/index.ts';
import { hands, type Hand } from '../timeline';
import { floors, mirrored, mirrorImage } from './floorMirror';
import {
	CutMaterial,
	HalfMaterial,
	NoteMaterial,
	SignMaterial,
	type SignShape
} from './noteMaterials';
import { blockGeometry } from './noteShapes';

const halfSide = 0.24;
const bevel = 0.034;
const faceZ = halfSide + 0.002;
/** The quad that signs are drawn on, a little smaller than the face. */
const signSide = 0.4;

/** The wide arrow at the top edge of a note's face, its tip towards the centre. */
const arrow: SignShape = {
	distance: 'arrowDistance',
	measures: [0.152, 0.154, 0.127, 0.066]
};
const dot: SignShape = { distance: 'dotDistance', measures: [0.075, 0, 0, 0] };
const linkDot: SignShape = { distance: 'dotDistance', measures: [0.026, 0, 0, 0] };
const linkSize = { x: 0.2, y: 0.062, z: 0.2 };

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

/** Half of a cut note. All of them share their materials. */
export class NoteHalf {
	readonly object = new THREE.Group();
	/** From 0 for all of it left to 1 for nothing. */
	gone = 0;

	constructor(meshes: THREE.Mesh[], shared: THREE.IUniform<number>) {
		this.object.add(...meshes);
		for (const mesh of meshes) {
			mesh.onBeforeRender = () => {
				shared.value = this.gone;
				(mesh.material as THREE.ShaderMaterial).uniformsNeedUpdate = true;
			};
		}
	}
}

/** The materials of one hand. */
class HandMaterials {
	readonly body = new NoteMaterial(halfSide, halfSide);
	readonly linkBody = new NoteMaterial(linkSize.x, linkSize.y);
	readonly arrow = new SignMaterial(arrow);
	readonly dot = new SignMaterial(dot);
	readonly linkDot = new SignMaterial(linkDot);
	/** How much of the half that is drawn next has dissolved. */
	readonly gone = { value: 0 };
	readonly half = new HalfMaterial(halfSide, halfSide, this.gone);
	readonly cut = new CutMaterial(halfSide, bevel * 1.85, this.gone);
	/** In the floor. */
	readonly images = {
		body: mirrored(new NoteMaterial(halfSide, halfSide)),
		arrow: mirrored(new SignMaterial(arrow)),
		dot: mirrored(new SignMaterial(dot))
	};

	get all() {
		const { body, linkBody, arrow, dot, linkDot, half, cut } = this;
		return [body, linkBody, arrow, dot, linkDot, half, cut, ...Object.values(this.images)];
	}
}

/** Shared shapes and materials of all notes. Unturned, an arrow points down and faces the player. */
export class NoteModels {
	private cube = blockGeometry({ x: halfSide, y: halfSide, z: halfSide }, bevel);
	private linkBlock = blockGeometry(linkSize, bevel * 0.5);
	private sign = new THREE.PlaneGeometry(signSide, signSide);
	private linkSign = new THREE.PlaneGeometry(0.09, 0.09);
	private halves = [halfOf(this.cube, -1), halfOf(this.cube, 1)];
	private cutFace = new THREE.PlaneGeometry(halfSide * 2, halfSide * 2);
	private materials = { left: new HandMaterials(), right: new HandMaterials() };

	setColor(hand: Hand, color: string): void {
		this.materials[hand].all.forEach((material) => material.setColor(color));
	}

	/** Without a polished floor there are no images to draw. */
	showImages(): void {
		const isShown = floors.count.value > 0;
		for (const hand of hands) {
			Object.values(this.materials[hand].images).forEach((image) => (image.visible = isShown));
		}
	}

	note(hand: Hand, direction: number): THREE.Object3D {
		const note = new THREE.Group();
		const { body, images, ...signs } = this.materials[hand];
		let kind: 'arrow' | 'dot' = 'arrow';
		if (direction === CutDirection.any) {
			kind = 'dot';
		}
		const block = new THREE.Mesh(this.cube, body);
		const sign = new THREE.Mesh(this.sign, signs[kind]);
		sign.position.z = faceZ;
		const signImage = mirrorImage(sign, images[kind]);
		signImage.renderOrder = 1;
		note.add(block, sign, mirrorImage(block, images.body), signImage);
		return note;
	}

	/** One of the thin blocks behind a chain's first note. */
	link(hand: Hand): THREE.Object3D {
		const link = new THREE.Group();
		const { linkBody, linkDot } = this.materials[hand];
		const sign = new THREE.Mesh(this.linkSign, linkDot);
		sign.position.z = linkSize.z + 0.002;
		link.add(new THREE.Mesh(this.linkBlock, linkBody), sign);
		return link;
	}

	/** The left and right half of a cut note, with the cut surface glowing. */
	halvesOf(hand: Hand): NoteHalf[] {
		const { half, cut, gone } = this.materials[hand];
		return this.halves.map((geometry, index) => {
			const cutFace = new THREE.Mesh(this.cutFace, cut);
			cutFace.rotation.y = Math.PI / 2;
			cutFace.position.x = [0.001, -0.001][index];
			return new NoteHalf([new THREE.Mesh(geometry, half), cutFace], gone);
		});
	}

	dispose(): void {
		const shapes = [this.cube, this.linkBlock, this.sign, this.linkSign, this.cutFace];
		const materials = hands.flatMap((hand) => this.materials[hand].all);
		[...shapes, ...this.halves, ...materials].forEach((resource) => resource.dispose());
	}
}
