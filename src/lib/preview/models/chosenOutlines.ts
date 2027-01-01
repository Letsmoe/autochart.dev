/** White rims around what is chosen in the editor. */
import * as THREE from 'three';

/** The name of the meshes that get a rim. */
export const solid = 'solid';
/** Metres. */
const rimWidth = 0.035;

export class ChosenOutlines {
	/** Only the far side is drawn, so that the rim shows around the mesh and never on it. */
	private material = new THREE.MeshBasicMaterial({
		color: 'white',
		side: THREE.BackSide,
		fog: false
	});
	private rims = new WeakMap<THREE.Object3D, THREE.Mesh[]>();

	/** Gives an object its rim or takes it away. */
	mark(object: THREE.Object3D, isChosen: boolean): void {
		const rims = this.rims.get(object);
		if (isChosen === (rims !== undefined)) {
			return;
		}
		if (rims !== undefined) {
			rims.forEach((rim) => rim.removeFromParent());
			this.rims.delete(object);
			return;
		}
		const meshes = object.getObjectsByProperty('name', solid) as THREE.Mesh[];
		this.rims.set(
			object,
			meshes.map((mesh) => this.addRim(mesh))
		);
	}

	dispose(): void {
		this.material.dispose();
	}

	private addRim(mesh: THREE.Mesh): THREE.Mesh {
		mesh.geometry.computeBoundingBox();
		const size = (mesh.geometry.boundingBox as THREE.Box3).getSize(new THREE.Vector3());
		const rim = new THREE.Mesh(mesh.geometry, this.material);
		const wider = (length: number) => 1 + (2 * rimWidth) / length;
		rim.scale.set(wider(size.x), wider(size.y), wider(size.z));
		mesh.add(rim);
		return rim;
	}
}
