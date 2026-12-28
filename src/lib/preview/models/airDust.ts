/** Fine dust that floats around the viewer and drifts towards them. It is grey in every light, as in the game. */
import * as THREE from 'three';
import { frontLayer } from './look';

const count = 420;
/** The box of air that is filled, in metres; what drifts out on one side comes in on the other. */
const room = new THREE.Vector3(26, 14, 26);
/** Of that box, from the viewer. */
const middle = new THREE.Vector3(0, 0, -7);
/** Metres per second. */
const drift = new THREE.Vector3(0.05, -0.04, 0.24);
const diameter = 0.022;

const vertexShader = /* glsl */ `
	attribute vec3 own;
	uniform float seconds;
	uniform float pixelsPerMetre;
	uniform float pixelRatio;
	varying float strength;
	const vec3 room = vec3(${room.toArray().join('.0, ')}.0);
	const vec3 middle = vec3(${middle.toArray().join('.0, ')}.0);
	void main() {
		// The place in the room does not follow the viewer, only which of its copies is shown
		vec3 low = cameraPosition + middle - room * 0.5;
		vec3 sway = sin(seconds * (0.3 + own.zxy * 0.5) + own.yzx * 40.0) * 0.12;
		vec3 place = position * room + seconds * vec3(${drift.toArray().join(', ')}) * (0.6 + own.x) + sway;
		vec3 share = fract((place - low) / room);
		vec4 seen = viewMatrix * vec4(low + share * room, 1.0);
		float away = -seen.z;
		vec3 rim = min(share, 1.0 - share);
		float inside = smoothstep(0.0, 0.08, min(rim.x, min(rim.y, rim.z)));
		float size = ${diameter.toFixed(3)} * (0.7 + 0.6 * own.y) * pixelsPerMetre / max(away, 0.1);
		// Grains smaller than a dot of the screen get dimmer instead of smaller
		float least = 2.6 * pixelRatio;
		float shown = clamp(size, least, 5.5 * pixelRatio);
		strength = inside * smoothstep(0.8, 2.2, away) * (0.25 + 0.75 * own.z) * min(1.0, size / least);
		gl_PointSize = shown;
		gl_Position = projectionMatrix * seen;
	}
`;

const fragmentShader = /* glsl */ `
	varying float strength;
	void main() {
		float away = length(gl_PointCoord - 0.5) * 2.0;
		float cover = smoothstep(1.0, 0.25, away) * strength;
		gl_FragColor = vec4(vec3(0.62, 0.68, 0.7), cover);
		#include <colorspace_fragment>
	}
`;

/** Looks random but is the same in every preview. */
function scattered(seed: number): number {
	const value = Math.sin(seed * 78.233) * 43758.5453;
	return value - Math.floor(value);
}

function dustGeometry(): THREE.BufferGeometry {
	const numbers = (offset: number) =>
		Float32Array.from({ length: count * 3 }, (_, index) => scattered(index + 1 + offset));
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute('position', new THREE.BufferAttribute(numbers(0), 3));
	geometry.setAttribute('own', new THREE.BufferAttribute(numbers(count * 3), 3));
	return geometry;
}

export class AirDust {
	readonly object: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

	constructor() {
		const material = new THREE.ShaderMaterial({
			vertexShader,
			fragmentShader,
			transparent: true,
			depthWrite: false,
			uniforms: { seconds: { value: 0 }, pixelsPerMetre: { value: 1 }, pixelRatio: { value: 1 } }
		});
		this.object = new THREE.Points(dustGeometry(), material);
		this.object.frustumCulled = false;
		this.object.layers.set(frontLayer);
		// Nobody means the dust when they click
		this.object.raycast = () => {};
	}

	/** Follows from the moment alone, so that jumping in the song or pausing shows the right place. */
	pose(seconds: number): void {
		this.object.material.uniforms.seconds.value = seconds;
	}

	/** How large the picture is, in pixels, and the camera's opening from top to bottom, in degrees. */
	resize(height: number, fieldOfView: number, pixelRatio: number): void {
		const { uniforms } = this.object.material;
		const halfView = Math.tan(THREE.MathUtils.degToRad(fieldOfView / 2));
		uniforms.pixelsPerMetre.value = (height * pixelRatio) / 2 / halfView;
		uniforms.pixelRatio.value = (height * pixelRatio) / 1080;
	}

	dispose(): void {
		this.object.geometry.dispose();
		this.object.material.dispose();
	}
}
