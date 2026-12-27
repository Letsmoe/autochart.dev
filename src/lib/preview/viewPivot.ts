/** Which point of the scene the free camera turns around or zooms to. */
import * as THREE from 'three';
import { boundsOfShape } from '#lib/elements/playLane.ts';
import type { ShowPlayer } from '#lib/elements/showPlayer.ts';
import { shapeOfElement } from '#lib/elements/uploadedShapes.ts';
import { matrixOf } from './affineMatrix';
import { pickedElement } from './elementPicking';
import type { CanvasPoint } from './viewControls';

interface SeenScene {
	camera: THREE.PerspectiveCamera;
	size: { width: number; height: number };
	/** Those whose surfaces count, besides the light elements. */
	objects: THREE.Object3D[];
	player: ShowPlayer;
}

/** Metres: what is farther away would make every movement huge. */
const farthest = 60;
/** Where nothing is to be seen. */
const usualDistance = 10;
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const nothingChosen: ReadonlySet<string> = new Set();

/** The room that elements take up, or an empty box if none of them is there. */
export function roomOf(
	{ copies, matrices }: ShowPlayer,
	elementIds: ReadonlySet<string>
): THREE.Box3 {
	const room = new THREE.Box3();
	const matrix = new THREE.Matrix4();
	copies.forEach(({ part }, number) => {
		const shape = shapeOfElement(part.element);
		if (!elementIds.has(part.element.id) || shape === undefined) {
			return;
		}
		const { low, high } = boundsOfShape(shape);
		const box = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));
		room.union(box.applyMatrix4(matrixOf(matrices, number, matrix)));
	});
	return room;
}

/** The nearest surface under the pointer, else the floor there. */
export function pointUnder(
	{ camera, size, objects, player }: SeenScene,
	point: CanvasPoint
): THREE.Vector3 {
	const raycaster = new THREE.Raycaster();
	raycaster.layers.enableAll();
	raycaster.far = farthest;
	const onScreen = new THREE.Vector2(
		(point.x / size.width) * 2 - 1,
		1 - (point.y / size.height) * 2
	);
	raycaster.setFromCamera(onScreen, camera);
	const { ray } = raycaster;
	const forward = camera.getWorldDirection(new THREE.Vector3());
	const distances = raycaster.intersectObjects(objects).map(({ distance }) => distance);
	const picked = pickedElement(player, nothingChosen, camera, size, point);
	if (picked !== undefined) {
		distances.push(picked.depth / ray.direction.dot(forward));
	}
	const toFloor = ray.distanceToPlane(floor);
	if (distances.length === 0 && toFloor !== null && toFloor < farthest) {
		distances.push(toFloor);
	}
	if (distances.length === 0) {
		distances.push(usualDistance);
	}
	return ray.at(Math.min(...distances), new THREE.Vector3());
}
