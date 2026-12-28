/**
 * Notes seen again in the polished parts of a track: the same shapes upside down, drawn only where a line of sight
 * meets such a part.
 */
import * as THREE from 'three';
import { airDensity, frontLayer } from './look';

export const mostFloors = 8;
/** How much of a note the floor shows. */
const mirrorStrength = 0.34;

/** The polished parts, all at the height of the floor: least x, most x, least z, most z. */
export const floors = {
	places: { value: Array.from({ length: mostFloors }, () => new THREE.Vector4()) },
	count: { value: 0 }
};

export function setFloors(places: THREE.Vector4[]): void {
	const shown = places.slice(0, mostFloors);
	shown.forEach((place, index) => floors.places.value[index].copy(place));
	floors.count.value = shown.length;
}

/** `mirrorDown` moves a corner; the eye goes below the floor as well where a surface asks for it. */
export const mirrorVertex = /* glsl */ `
	#ifdef IS_MIRRORED
		varying vec3 mirroredPlace;
		varying vec2 depthTerms;
	#endif

	vec3 eyePlace() {
		#ifdef IS_MIRRORED
			return cameraPosition * vec3(1.0, -1.0, 1.0);
		#else
			return cameraPosition;
		#endif
	}

	vec4 mirrorDown(vec4 placed) {
		#ifdef IS_MIRRORED
			placed.y = -placed.y;
			mirroredPlace = placed.xyz;
			depthTerms = vec2(projectionMatrix[2][2], projectionMatrix[3][2]);
		#endif
		return placed;
	}
`;

/** Returns how much of a surface can be seen, which is all of it without a mirror. */
export const mirrorFragment = /* glsl */ `
	#ifdef IS_MIRRORED
		uniform vec4 floorPlaces[${mostFloors}];
		uniform int floorCount;
		varying vec3 mirroredPlace;
		varying vec2 depthTerms;
	#endif

	float mirroredShare() {
		#ifdef IS_MIRRORED
			if (mirroredPlace.y > 0.0 || cameraPosition.y < 0.0) discard;
			float share = cameraPosition.y / (cameraPosition.y - mirroredPlace.y);
			vec3 surface = cameraPosition + (mirroredPlace - cameraPosition) * share;
			bool isOnFloor = false;
			for (int index = 0; index < floorCount; index++) {
				vec4 place = floorPlaces[index];
				bvec4 isWithin = bvec4(
					surface.x > place.x, surface.x < place.y, surface.z > place.z, surface.z < place.w
				);
				isOnFloor = isOnFloor || all(isWithin);
			}
			if (!isOnFloor) discard;
			float ahead = -(viewMatrix * vec4(surface, 1.0)).z;
			gl_FragDepth = (depthTerms.y / ahead - depthTerms.x) * 0.5 + 0.5 - 1e-5;
			float thickness = length(mirroredPlace - cameraPosition) * ${airDensity.toFixed(4)};
			return ${mirrorStrength.toFixed(2)} * exp(-thickness * thickness);
		#else
			return 1.0;
		#endif
	}
`;

/** Turns a material with the shaders above into its mirror image. */
export function mirrored<Material extends THREE.ShaderMaterial>(material: Material): Material {
	material.defines.IS_MIRRORED = 1;
	material.uniforms.floorPlaces = floors.places;
	material.uniforms.floorCount = floors.count;
	material.transparent = true;
	material.depthWrite = false;
	// Upside down, the corners of every face run the other way round
	material.side = THREE.BackSide;
	return material;
}

/** Another look at an object in the floor, to be put next to it. */
export function mirrorImage(object: THREE.Mesh, material: THREE.Material): THREE.Mesh {
	const image = new THREE.Mesh(object.geometry, material);
	image.position.copy(object.position);
	image.frustumCulled = false;
	image.layers.set(frontLayer);
	return image;
}
