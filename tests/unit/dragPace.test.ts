import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DragPace } from '../../src/lib/preview/dragPace';

const usual = { isFine: false, inSteps: false };
const fine = { isFine: true, inSteps: false };
const steps = { isFine: false, inSteps: true };

function objectAt(x: number, y: number, z: number): THREE.Object3D {
	const object = new THREE.Object3D();
	object.position.set(x, y, z);
	return object;
}

describe('dragging an element', () => {
	it('stays under the pointer', () => {
		const object = objectAt(1, 2, 3);
		const pace = new DragPace(object, [0, 0, 0], 0.25);
		object.position.x = 1.37;
		pace.follow(usual);
		expect(object.position.toArray()).toEqual([1.37, 2, 3]);
	});

	it('goes on slowly from where it is once Shift is held', () => {
		const object = objectAt(0, 0, 0);
		const pace = new DragPace(object, [0, 0, 0], 0.25);
		object.position.x = 1;
		pace.follow(usual);
		// The handles put it where the pointer is
		object.position.x = 2;
		pace.follow(fine);
		expect(object.position.x).toBeCloseTo(1.12);
	});

	it('goes in steps with Ctrl, only along the way it is dragged', () => {
		const object = objectAt(0, 1.6, 0);
		const pace = new DragPace(object, [0, 0.1, 0], 0.5);
		object.position.x = 0.7;
		pace.follow(steps);
		expect(object.position.x).toBeCloseTo(0.5);
		expect(object.position.y).toBeCloseTo(1.6);
		object.position.y = 1.9;
		pace.follow(steps);
		expect(object.position.y).toBeCloseTo(2.1);
	});

	it('turns slowly with Shift', () => {
		const object = objectAt(0, 0, 0);
		const pace = new DragPace(object, [0, 0, 0], 0.25);
		object.rotation.z = 1;
		pace.follow(fine);
		expect(object.rotation.z).toBeCloseTo(0.12);
	});
});
