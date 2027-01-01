/** Holds the objects of the preview turned to the side they come from. Within, every lane is the usual one. */
import * as THREE from 'three';
import { turnInScene } from '../laneTurns';

export class LaneGroups {
	readonly object = new THREE.Group();
	private readonly groups = new Map<number, THREE.Group>();

	/** Moves the object there if it is elsewhere. */
	put(object: THREE.Object3D, degrees: number): void {
		const group = this.groupAt(degrees);
		if (object.parent !== group) {
			group.add(object);
		}
	}

	private groupAt(degrees: number): THREE.Group {
		const known = this.groups.get(degrees);
		if (known !== undefined) {
			return known;
		}
		const group = new THREE.Group();
		group.rotation.y = turnInScene(degrees);
		this.groups.set(degrees, group);
		this.object.add(group);
		return group;
	}
}
