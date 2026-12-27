/** Makes the handles of elements precise: slower with Shift, and in steps with Ctrl. */
import * as THREE from 'three';
import type { Triple } from '#lib/elements/model.ts';

export interface DragKeys {
	isFine: boolean;
	inSteps: boolean;
}

/** How far the thing goes with Shift, compared to the pointer. */
const fineShare = 0.12;
/** A change smaller than that is none, so other axes keep places between two steps. */
const unchanged = 1e-6;
const still = new THREE.Quaternion();

interface Place {
	position: THREE.Vector3;
	quaternion: THREE.Quaternion;
	scale: THREE.Vector3;
}

function placeOf({ position, quaternion, scale }: Place): Place {
	return { position: position.clone(), quaternion: quaternion.clone(), scale: scale.clone() };
}

/** Follows one drag. The handles put the object where the pointer is, and this puts it where it belongs. */
export class DragPace {
	private readonly start: Place;
	private pointer: Place;
	private readonly exact: Place;

	constructor(
		private readonly object: THREE.Object3D,
		/** From where the steps count. */
		private readonly origin: Triple,
		/** Metres, or shares of the size. */
		private readonly step: number
	) {
		this.start = placeOf(object);
		this.pointer = placeOf(object);
		this.exact = placeOf(object);
	}

	follow({ isFine, inSteps }: DragKeys): void {
		const { object, pointer, exact } = this;
		const next = placeOf(object);
		let share = 1;
		if (isFine) {
			share = fineShare;
		}
		exact.position.addScaledVector(next.position.clone().sub(pointer.position), share);
		const turned = next.quaternion.clone().multiply(pointer.quaternion.clone().invert());
		exact.quaternion.premultiply(still.clone().slerp(turned, share)).normalize();
		const grown = next.scale.clone().divide(pointer.scale).toArray();
		exact.scale.multiply(new THREE.Vector3(...grown.map((times) => Math.abs(times) ** share)));
		this.pointer = next;

		object.position.copy(exact.position);
		object.quaternion.copy(exact.quaternion);
		object.scale.copy(exact.scale);
		if (inSteps) {
			this.stepped(object.position, this.start.position, this.origin);
			this.stepped(object.scale, this.start.scale, [0, 0, 0]);
		}
	}

	private stepped(place: THREE.Vector3, start: THREE.Vector3, origin: Triple): void {
		const { step } = this;
		for (const axis of [0, 1, 2]) {
			const value = place.getComponent(axis);
			if (Math.abs(value - start.getComponent(axis)) > unchanged) {
				const steps = Math.round((value - origin[axis]) / step);
				place.setComponent(axis, origin[axis] + steps * step);
			}
		}
	}
}
