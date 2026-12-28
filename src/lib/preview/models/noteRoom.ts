/** The made-up room that notes mirror: always the same one, whatever the stage looks like. */
import * as THREE from 'three';

/**
 * Something in the room, painted over what comes before it: how bright it is, the angles to the right and upwards at
 * which it is seen from a note that looks at the player, half its width and height, and its turn. All in radians.
 */
interface Shape {
	light: number;
	right: number;
	up: number;
	width: number;
	height: number;
	turn?: number;
}

const plainLight = 0.31;
const shapes: Shape[] = [
	// Ceiling and floor
	{ light: 0, right: 0, up: 0.95, width: 0.72, height: 0.45 },
	{ light: 0.005, right: 0, up: -0.85, width: 0.72, height: 0.36 },
	// What the sides of a note show
	{ light: 0.1, right: 2.2, up: 0.5, width: 0.35, height: 0.5 },
	{ light: 0.12, right: -2.3, up: -0.3, width: 0.4, height: 0.4 },
	{ light: 0.42, right: 2.8, up: 0.1, width: 0.3, height: 0.7 },
	// The windows behind the player, a wide one and a high one
	{ light: 0.55, right: -0.6, up: 0.03, width: 0.75, height: 0.27 },
	{ light: 0.48, right: 0.55, up: 0.02, width: 0.5, height: 0.22 },
	{ light: 0.6, right: 0.95, up: -0.58, width: 0.3, height: 0.24, turn: 0.5 },
	{ light: 0.68, right: 0, up: 0, width: 0.19, height: 0.6 },
	{ light: 0.78, right: -0.42, up: -0.14, width: 0.22, height: 0.12 },
	{ light: 0.88, right: 0, up: 0, width: 0.2, height: 0.16 },
	// The dark walls between them
	{ light: 0.005, right: -0.3, up: 0.47, width: 0.14, height: 0.27, turn: -0.15 },
	{ light: 0.005, right: 0.34, up: 0.46, width: 0.16, height: 0.28, turn: 0.4 },
	{ light: 0.005, right: -0.29, up: -0.45, width: 0.12, height: 0.22, turn: 0.4 },
	{ light: 0.01, right: 0.32, up: -0.45, width: 0.13, height: 0.24, turn: -0.65 },
	{ light: 0.01, right: 0.95, up: 0.38, width: 0.36, height: 0.22, turn: 0.35 },
	{ light: 0.05, right: -0.98, up: 0.48, width: 0.32, height: 0.12, turn: -0.35 },
	{ light: 0.1, right: -0.85, up: -0.45, width: 0.28, height: 0.17, turn: 0.3 },
	{ light: 0.14, right: 0.83, up: -0.28, width: 0.28, height: 0.12, turn: 0.2 },
	// Lamps and frames in front of the windows
	{ light: 0.14, right: 0.29, up: -0.02, width: 0.085, height: 0.13 },
	{ light: 0.3, right: -0.26, up: 0, width: 0.07, height: 0.14 },
	{ light: 0.14, right: 0.58, up: 0, width: 0.085, height: 0.085 }
];

const faceSize = 64;
/** Where a face's columns and rows run to, for each face of the cube in the order the graphics card wants. */
const facePlaces: ((column: number, row: number) => [number, number, number])[] = [
	(column, row) => [1, -row, -column],
	(column, row) => [-1, -row, column],
	(column, row) => [column, 1, row],
	(column, row) => [column, -1, -row],
	(column, row) => [column, -row, 1],
	(column, row) => [-column, -row, -1]
];

/** From 1 in the middle of a shape to 0 outside of it, with a soft edge. */
function coverOf(shape: Shape, right: number, up: number): number {
	const { width, height, turn = 0 } = shape;
	const straight = Math.cos(turn);
	const aside = Math.sin(turn);
	const [x, y] = [right - shape.right, up - shape.up];
	const across = (x * straight + y * aside) / width;
	const along = (y * straight - x * aside) / height;
	return Math.exp(-((across ** 2 + along ** 2) ** 1.4));
}

function lightFrom(x: number, y: number, z: number): number {
	const right = Math.atan2(x, z);
	const up = Math.asin(y / Math.hypot(x, y, z));
	return shapes.reduce(
		(light, shape) => light + (shape.light - light) * coverOf(shape, right, up),
		plainLight
	);
}

/** The root of the light, which leaves more steps for the dark. */
function facePixels(face: number): Uint8Array {
	const pixels = new Uint8Array(faceSize * faceSize);
	const share = (index: number) => ((index + 0.5) / faceSize) * 2 - 1;
	for (let index = 0; index < pixels.length; index++) {
		const place = facePlaces[face](share(index % faceSize), share(Math.floor(index / faceSize)));
		pixels[index] = Math.round(Math.sqrt(lightFrom(...place)) * 255);
	}
	return pixels;
}

/** Holds the root of the light in its red part. */
export function noteRoom(): THREE.CubeTexture {
	const faces = facePlaces.map((_, face) => {
		const texture = new THREE.DataTexture(facePixels(face), faceSize, faceSize, THREE.RedFormat);
		texture.needsUpdate = true;
		return texture;
	});
	const room = new THREE.CubeTexture(faces);
	room.format = THREE.RedFormat;
	room.generateMipmaps = true;
	room.minFilter = THREE.LinearMipmapLinearFilter;
	room.needsUpdate = true;
	return room;
}
