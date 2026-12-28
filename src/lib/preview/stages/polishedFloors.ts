/** Finds the polished parts of a stage's track. */
import * as THREE from 'three';
import type { StageTable } from './measuredTable';
import { shapeGeometry } from './plainShapes';

/** Metres above or below the floor, and also between the lowest and the highest corner. */
const flatness = 0.05;
/** Nothing is mirrored under the player's feet, where the platform has light of its own. */
const nearestZ = -2;

/** Least x, most x, least z and most z of each part, the largest first. */
export function polishedFloors({ solids, looks, shapes, nodes }: StageTable): THREE.Vector4[] {
	const boxes = solids.flatMap(([node, look, , shape, ...rest]) => {
		const { parent, at, turn, motions, ring } = nodes[node];
		const isStill = parent < 0 && !turn && !motions && !ring;
		if (looks[look].kind !== 'mirror' || !isStill) {
			return [];
		}
		const [x, y, z, turnX, turnY, turnZ, turnW, width, height, depth] = rest;
		const matrix = new THREE.Matrix4().compose(
			new THREE.Vector3(x, y, z).add(new THREE.Vector3(...at)),
			new THREE.Quaternion(turnX, turnY, turnZ, turnW).normalize(),
			new THREE.Vector3(width, height, depth)
		);
		const geometry = shapeGeometry(shapes[shape]).applyMatrix4(matrix);
		const box = new THREE.Box3().setFromBufferAttribute(
			geometry.getAttribute('position') as THREE.BufferAttribute
		);
		geometry.dispose();
		return [box];
	});
	return boxes
		.filter(({ min, max }) => min.y > -flatness && max.y < flatness && max.z < nearestZ)
		.map(({ min, max }) => new THREE.Vector4(min.x, max.x, min.z, max.z))
		.sort((first, second) => areaOf(second) - areaOf(first));
}

function areaOf({ x, y, z, w }: THREE.Vector4): number {
	return (y - x) * (w - z);
}
