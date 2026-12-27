/** Shows an uploaded shape by itself, drawn like the light element it can be. */
import * as THREE from 'three';
import { emptyShow, type LightElement } from '#lib/elements/model.ts';
import { boundsOfShape } from '#lib/elements/playLane.ts';
import type { ShowMoment } from '#lib/elements/showPlayer.ts';
import { forgetUploadedShape, keepUploadedShape } from '#lib/elements/uploadedShapes.ts';
import type { SaberMesh } from '#lib/sabers/model.ts';
import { ElementModels } from './models/elementModels';
import { StudioRoom, type ModelStudio, type SaberColors } from './studioRoom';

/** From the camera to the middle, compared to how far the shape reaches: enough for it to turn in the picture. */
const distanceShare = 4.4;
const colorCount = 5;

const plainMoment: ShowMoment = {
	beat: 0,
	beatsPerMinute: 120,
	isCalm: true,
	turns: { ringAngle: () => 0, laserAngle: () => 0 },
	lights: {
		palette: new Float64Array(colorCount * 3),
		driven: () => ({ rgb: [1, 1, 1], strength: 1 })
	}
};

let studios = 0;

function elementOf(shape: string, { left, right }: SaberColors): LightElement {
	const channel = {
		light: 'always',
		brightness: 1,
		rest: 0,
		effect: 'steady',
		speed: 1,
		offset: 0
	} as const;
	return {
		id: 'shown',
		kind: 'uploaded',
		shape,
		channels: [
			{ ...channel, color: left },
			{ ...channel, color: right }
		]
	};
}

export class ShapeStudio implements ModelStudio {
	private readonly view: StudioRoom;
	/** Of no published shape, and another one for each studio. */
	private readonly shapeId = `studio ${++studios}`;
	private models: ElementModels | undefined;

	constructor(readonly canvas: HTMLCanvasElement) {
		this.view = new StudioRoom(canvas);
		this.view.camera.layers.enableAll();
	}

	show(mesh: SaberMesh, colors: SaberColors, onload: () => void): void {
		this.clear();
		const shape = keepUploadedShape(this.shapeId, mesh);
		const { low, high } = boundsOfShape(shape);
		const box = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));
		const { center, radius } = box.getBoundingSphere(new THREE.Sphere());
		this.models = new ElementModels(onload);
		this.models.object.position.copy(center).negate();
		this.view.table.add(this.models.object);
		this.view.stepBack(radius * distanceShare);
		this.setColors(colors);
	}

	setColors(colors: SaberColors): void {
		const elements = [elementOf(this.shapeId, colors)];
		this.models?.setShow({ ...emptyShow, elements });
		this.models?.pose(plainMoment, undefined);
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
		forgetUploadedShape(this.shapeId);
	}

	private clear(): void {
		this.view.table.clear();
		this.models?.dispose();
		this.models = undefined;
	}
}
