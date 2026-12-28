/** Shared looks. */
import * as THREE from 'three';

export const darkness = 0x04050a;

/** Air hides what is `distance` metres away by `1 - exp(-(distance * airDensity)²)`. */
export const airDensity = 0.021;

/** For what is see-through and stands in front of the stage: drawn after its lights, which would cover it. */
export const frontLayer = 3;

/** Brightness of glowing parts; what is above 1 blooms. */
export const glow = {
	noteFace: 1.24,
	cutFace: 1.24,
	blade: 1.6,
	sparks: 1.1,
	platformEdge: 1,
	arc: 1.25,
	wallEdge: 1.3
};

/** The light around what is brighter than `threshold`, for `UnrealBloomPass`. */
export const bloom = { strength: 0.07, radius: 0.25, threshold: 1.25 };

const softSpotSize = 128;
let softSpot: THREE.Texture | undefined;

/** A round spot that fades out from its centre. */
export function softSpotTexture(): THREE.Texture {
	if (softSpot !== undefined) {
		return softSpot;
	}
	const canvas = document.createElement('canvas');
	canvas.width = softSpotSize;
	canvas.height = softSpotSize;
	const context = canvas.getContext('2d') as CanvasRenderingContext2D;
	const middle = softSpotSize / 2;
	const gradient = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
	const stops = [1, 0.55, 0.2, 0.05, 0];
	stops.forEach((alpha, index) => {
		gradient.addColorStop(index / (stops.length - 1), `rgba(255, 255, 255, ${alpha})`);
	});
	context.fillStyle = gradient;
	context.fillRect(0, 0, softSpotSize, softSpotSize);
	softSpot = new THREE.CanvasTexture(canvas);
	return softSpot;
}

/** Frees the shapes and materials of an object and everything in it. */
export function disposeObject(object: THREE.Object3D): void {
	object.traverse((child) => {
		const mesh = child as Partial<THREE.Mesh>;
		mesh.geometry?.dispose();
		if (child instanceof THREE.InstancedMesh) {
			child.dispose();
		}
		const materials = [mesh.material].flat();
		materials.forEach((material) => material?.dispose());
	});
}
