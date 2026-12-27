/** Shows a pair of sabers by themselves, for the pages about them. */
import * as THREE from 'three';
import type { SaberMesh } from '#lib/sabers/model.ts';
import { SaberMeshModel } from './models/saberMesh';
import { StudioRoom, type ModelStudio, type SaberColors } from './studioRoom';

export type { SaberColors } from './studioRoom';

const cameraDistance = 2.05;
const lean = 0.72;
/** Metres from the middle of the picture to each saber's middle: the blades cross only near their tips. */
const apart = 0.31;
/** The middle of a saber from its tip to its pommel. */
const middleHeight = 0.4;
/** Radians around its blade, for a side of the handle that shows its shape. */
const bladeTurn = -1.07;

export class SaberStudio implements ModelStudio {
	private readonly view: StudioRoom;
	private readonly hands = [new THREE.Group(), new THREE.Group()];
	private pair: SaberMeshModel[] = [];

	constructor(
		readonly canvas: HTMLCanvasElement,
		/** How much farther away the camera is, for a pair that turns towards it. */
		room = 1
	) {
		this.view = new StudioRoom(canvas);
		this.view.table.add(...this.hands);
		this.view.stepBack(cameraDistance * room);
		this.hands.forEach((hand, index) => {
			const side = index * 2 - 1;
			hand.position.x = side * apart;
			hand.rotation.z = side * lean;
		});
	}

	show(mesh: SaberMesh, colors: SaberColors, onload: () => void): void {
		this.clear();
		this.pair = this.hands.map((hand) => {
			const model = new SaberMeshModel(mesh, onload);
			model.object.position.y = -middleHeight;
			model.object.rotation.y = bladeTurn;
			hand.add(model.object);
			return model;
		});
		this.setColors(colors);
	}

	setColors({ left, right }: SaberColors): void {
		const [leftSaber, rightSaber] = this.pair;
		leftSaber?.setColors(left, right);
		rightSaber?.setColors(right, left);
	}

	resize(width: number, height: number): void {
		this.view.resize(width, height);
	}

	render(turn: number, tilt: number): void {
		this.view.render(turn, tilt);
	}

	dispose(): void {
		this.clear();
		this.view.dispose();
	}

	private clear(): void {
		this.hands.forEach((hand) => hand.clear());
		this.pair.forEach((model) => model.dispose());
		this.pair = [];
	}
}
