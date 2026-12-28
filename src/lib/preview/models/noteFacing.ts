/** Notes tumble as they are thrown up, and turn to the player's eyes on their way. */
import * as THREE from 'three';
import { hitZ, smoothStep } from '../noteMotion';
import type { TimedNote } from '../timeline';

const straightAhead = new THREE.Vector3(0, 0, 1);
/** Of its way, after which a note looks straight at the eyes. */
const turnShare = 0.8;
/** How much of its own height a note looks at instead of that of the eyes. */
const ownHeightShare = 0.8;
/** Of its way, at which a note is tilted the most. */
const tumbleShare = 0.25;
/** Radians, out of the note's plane and within it. */
const mostTilt = { out: 0.15, within: 0.35 };

const straight = new THREE.Quaternion();
const facing = new THREE.Quaternion();
const upwards = new THREE.Vector3();
const from = new THREE.Vector3();
const towards = new THREE.Vector3();
const matrix = new THREE.Matrix4();

/**
 * Takes the note's turn into its cut direction, in radians, and the share of the way it has come. Past the player it
 * keeps its turn.
 */
export function turnToEyes(
	note: THREE.Object3D,
	turn: number,
	eyes: THREE.Vector3 | undefined,
	share: number
): void {
	straight.setFromAxisAngle(straightAhead, turn);
	note.quaternion.copy(straight);
	if (eyes === undefined || eyes.z <= hitZ) {
		return;
	}
	from.copy(note.position).setZ(Math.min(note.position.z, hitZ));
	towards.copy(eyes).setY(THREE.MathUtils.lerp(eyes.y, from.y, ownHeightShare));
	matrix.lookAt(towards, from, upwards.set(0, 1, 0).applyQuaternion(straight));
	note.quaternion.slerp(facing.setFromRotationMatrix(matrix), Math.min(1, share / turnShare));
}

/** From 0 to 1. Looks random but is the same every time the note is shown. */
function chanceOf({ seconds, note }: TimedNote, axis: number): number {
	const value = Math.sin(seconds * 12.9898 + note.x * 78.233 + note.y * 37.719 + axis) * 43758.5453;
	return value - Math.floor(value);
}

/** How much of its tilt a note has after a share of its way. */
export function tiltAt(share: number): number {
	const left = Math.max(0, 1 - share);
	if (share < tumbleShare) {
		return left * smoothStep(share / tumbleShare);
	}
	return (
		left * (1 - Math.sin((Math.PI / 2) * Math.min(1, (share - tumbleShare) / (1 - tumbleShare))))
	);
}

/** Tilts a note in a way of its own. */
export function tumble(object: THREE.Object3D, timed: TimedNote, share: number): void {
	const tilt = tiltAt(share);
	object.rotateX(tilt * mostTilt.out * (chanceOf(timed, 1) * 2 - 1));
	object.rotateY(tilt * mostTilt.out * (chanceOf(timed, 2) * 2 - 1));
	object.rotateZ(tilt * mostTilt.within * (chanceOf(timed, 3) * 2 - 1));
}
