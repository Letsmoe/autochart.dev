/**
 * Lets a light show hide and move parts of the site's own stage models. The parts carry the names their
 * counterparts have in the game, so that what a show searches there finds them here.
 */
import * as THREE from 'three';
import type { FindPlace, LightElement } from '#lib/elements/model.ts';
import type { StageCopy } from '#lib/elements/stagePlayer.ts';
import { matrixOf } from '../affineMatrix';

const pathsKey = 'stagePaths';
const manyKey = 'isOneOfMany';
/** The order in which light elements turn. */
const turnOrder = 'YXZ';

/** `paths` begin below the scene's name. An index in the game that the site does not know is left out: `[]`. */
export function nameStagePart(object: THREE.Object3D, ...paths: string[]): void {
	object.userData[pathsKey] = paths;
}

/** For parts that the game tells apart only by an index. */
export function nameManyAlike(objects: THREE.Object3D[], ...paths: string[]): void {
	for (const object of objects) {
		nameStagePart(object, ...paths);
		object.userData[manyKey] = true;
	}
}

function withoutIndices(path: string): string {
	return path.replace(/\[[\d*]*\]/g, '[]');
}

function isIn(path: string, searched: string, where: FindPlace): boolean {
	if (where === 'anywhere') {
		return path.includes(searched);
	}
	if (where === 'end') {
		return path.endsWith(searched);
	}
	const belowScene = searched.replace(/^[^.[]*Environment\.\[\]/, '');
	if (where === 'start') {
		return path.startsWith(belowScene);
	}
	return path === belowScene;
}

function isFound(object: THREE.Object3D, { find = '', where = 'whole' }: LightElement): boolean {
	const paths = object.userData[pathsKey] as string[] | undefined;
	if (paths === undefined || find === '') {
		return false;
	}
	const namesOne = /\[\d+\][^[]*$/.test(find);
	if (namesOne && object.userData[manyKey] === true) {
		return false;
	}
	const searched = withoutIndices(find);
	return paths.some((path) => isIn(path, searched, where));
}

/** Measured stages draw their lamps elsewhere and mark what stands for them. */
function isLamp(object: THREE.Object3D): boolean {
	if (object.userData.isLamp === true) {
		return true;
	}
	const { material } = object as Partial<THREE.Mesh>;
	return material instanceof THREE.Material && material.blending === THREE.AdditiveBlending;
}

/** A part of the stage as the stage's model wants it, and what the show says about it. */
class ShapedPart {
	readonly copies: StageCopy[] = [];
	private readonly position: THREE.Vector3;
	private readonly rotation: THREE.Euler;
	private readonly scale: THREE.Vector3;
	private readonly lamps: THREE.Object3D[] = [];

	constructor(readonly object: THREE.Object3D) {
		this.position = object.position.clone();
		this.rotation = object.rotation.clone();
		this.scale = object.scale.clone();
		object.traverse((child) => {
			if (isLamp(child)) {
				this.lamps.push(child);
			}
		});
	}

	restore(): void {
		const { object } = this;
		object.visible = true;
		object.position.copy(this.position);
		object.rotation.copy(this.rotation);
		object.scale.copy(this.scale);
		this.lamps.forEach((lamp) => (lamp.visible = true));
	}

	apply(): void {
		this.copies.forEach((copy) => this.applyOne(copy));
		const last = this.copies.at(-1);
		if (last !== undefined) {
			this.moveBy(matrixOf(last.around, 0));
		}
	}

	private applyOne({ element, position, rotation, scale, brightness }: StageCopy): void {
		const { object, lamps } = this;
		if (position !== undefined) {
			object.position.fromArray(position);
			object.parent?.worldToLocal(object.position);
		}
		if (rotation !== undefined) {
			const [x, y, z] = [...rotation].map(THREE.MathUtils.degToRad);
			object.rotation.set(x, y, z, turnOrder);
		}
		if (scale !== undefined) {
			object.scale.fromArray(scale);
		}
		if (brightness === undefined) {
			return;
		}
		if (element.relit === true) {
			lamps.forEach((lamp) => (lamp.visible = brightness > 0));
			return;
		}
		object.visible = brightness > 0;
	}

	private moveBy(around: THREE.Matrix4): void {
		const { object } = this;
		const { parent } = object;
		if (parent === null || around.equals(new THREE.Matrix4())) {
			return;
		}
		parent.updateWorldMatrix(true, false);
		object.updateMatrix();
		object.matrix
			.premultiply(parent.matrixWorld)
			.premultiply(around)
			.premultiply(parent.matrixWorld.clone().invert())
			.decompose(object.position, object.quaternion, object.scale);
	}
}

export class StageParts {
	/** What the show says about parts the model does not have, or adds to the stage. */
	readonly missing: StageCopy[] = [];
	private readonly shaped: ShapedPart[] = [];

	constructor(stage: THREE.Object3D, copies: readonly StageCopy[]) {
		const objects: THREE.Object3D[] = [];
		stage.traverse((object) => objects.push(object));
		const shaped = new Map<THREE.Object3D, ShapedPart>();
		for (const copy of copies) {
			let found: THREE.Object3D[] = [];
			if (copy.element.duplicates === undefined) {
				found = objects.filter((object) => isFound(object, copy.element));
			}
			if (found.length === 0) {
				this.missing.push(copy);
			}
			for (const object of found) {
				const part = shaped.get(object) || new ShapedPart(object);
				part.copies.push(copy);
				shaped.set(object, part);
			}
		}
		// Outer parts first, since the places of inner ones follow from them
		this.shaped = objects.map((object) => shaped.get(object)).filter((part) => part !== undefined);
	}

	/** Before the model takes its pose, which only sets what moves in it. */
	restore(): void {
		this.shaped.forEach((part) => part.restore());
	}

	apply(): void {
		this.shaped.forEach((part) => part.apply());
	}
}
