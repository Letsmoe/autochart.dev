import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hitZ } from '../noteMotion';
import type { TimedNote } from '../timeline';
import { tiltAt, tumble, turnToEyes } from './noteFacing';

const eyes = new THREE.Vector3(0, 1.75, hitZ + 1);

function noteAt(x: number): THREE.Object3D {
	const note = new THREE.Object3D();
	note.position.set(x, 1, hitZ);
	return note;
}

/** Where the front of a note looks. */
function frontOf(note: THREE.Object3D): THREE.Vector3 {
	return new THREE.Vector3(0, 0, 1).applyQuaternion(note.quaternion);
}

function timedNote(seconds: number): TimedNote {
	return { seconds, hand: 'left', note: { x: 1, y: 0 } } as TimedNote;
}

describe('turnToEyes', () => {
	it('leaves notes straight when nobody looks', () => {
		const note = noteAt(0.9);
		turnToEyes(note, 0, undefined, 1);
		expect(frontOf(note).toArray()).toEqual([0, 0, 1]);
	});

	it('turns a note to the side of the eyes when it is cut', () => {
		const note = noteAt(0.9);
		turnToEyes(note, 0, eyes, 1);
		const front = frontOf(note);
		expect(front.x / front.z).toBeCloseTo(-0.9);
	});

	it('starts straight', () => {
		const note = noteAt(0.9);
		turnToEyes(note, 0, eyes, 0);
		expect(frontOf(note).x).toBeCloseTo(0);
	});
});

describe('tumble', () => {
	it('starts and ends without a tilt', () => {
		expect(tiltAt(0)).toBe(0);
		expect(tiltAt(0.25)).toBeGreaterThan(0.5);
		expect(tiltAt(1)).toBe(0);
	});

	it('tilts the same note the same way every time, and others differently', () => {
		const [first, again, other] = [2, 2, 3].map((seconds) => {
			const object = new THREE.Object3D();
			tumble(object, timedNote(seconds), 0.25);
			return object.quaternion.toArray();
		});
		expect(again).toEqual(first);
		expect(other).not.toEqual(first);
	});
});
