/** A landscape of sound bars from pink to cyan, higher towards the sides, with its mirror image below. */
import * as THREE from 'three';

const columns = 77;
const rows = 28;
const columnStep = 0.56;
const rowStep = 0.95;
const nearestRow = 5;

const barVertex = /* glsl */ `
	attribute vec3 place;
	uniform float time;
	uniform float mirror;
	varying float share;
	varying float side;
	varying float distanceAway;
	varying vec3 facing;

	void main() {
		float slow = 0.5 + 0.5 * sin(place.x * 0.5 + time * 0.7 + place.y * 0.35);
		float quick = 0.5 + 0.5 * sin(place.x * 1.7 - time * 1.9 + place.z * 6.0);
		float pulse = pow(max(0.0, 0.5 + 0.5 * sin(time * 1.6 - abs(place.x) * 0.45 - place.y * 0.3)), 6.0);
		float rise = smoothstep(1.5, 15.0, abs(place.x));
		float height = 0.06 + rise * (0.5 + 1.9 * slow * quick + 1.1 * pulse * place.z);

		share = position.y;
		side = clamp(place.x / 16.0 * 0.5 + 0.5, 0.0, 1.0);
		facing = normal;
		vec3 corner = vec3(position.x * 0.36, position.y * height * mirror, position.z * 0.36);
		vec4 seen = modelViewMatrix * vec4(corner + vec3(place.x, 0.0, place.y), 1.0);
		distanceAway = -seen.z;
		gl_Position = projectionMatrix * seen;
	}
`;

const barFragment = /* glsl */ `
	uniform vec3 leftColor;
	uniform vec3 rightColor;
	uniform vec3 night;
	uniform float mirror;
	varying float share;
	varying float side;
	varying float distanceAway;
	varying vec3 facing;

	void main() {
		vec3 tint = mix(leftColor, rightColor, smoothstep(0.35, 0.65, side));
		// At smoothed edges the share can lie outside of 0 to 1, where pow() has no result.
		float up = clamp(share, 0.0, 1.0);
		float light = 0.05 + 0.5 * pow(up, 4.0) + 0.75 * step(0.5, facing.y);
		if (mirror < 0.0) {
			light *= 0.28 * (1.0 - 0.6 * up);
		}
		float air = 1.0 - exp(-pow(distanceAway * 0.045, 2.0));
		gl_FragColor = vec4(mix(tint * light, night + tint * 0.05, air), 1.0);
		#include <colorspace_fragment>
	}
`;

function places(): Float32Array {
	const values = new Float32Array(columns * rows * 3);
	for (let index = 0; index < columns * rows; index += 1) {
		const column = index % columns;
		const row = Math.floor(index / columns);
		const x = (column - (columns - 1) / 2) * columnStep;
		values.set([x, -nearestRow - row * rowStep, Math.random()], index * 3);
	}
	return values;
}

function barShape(): THREE.InstancedBufferGeometry {
	const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
	const shape = new THREE.InstancedBufferGeometry();
	shape.setIndex(box.getIndex());
	shape.setAttribute('position', box.getAttribute('position'));
	shape.setAttribute('normal', box.getAttribute('normal'));
	shape.setAttribute('place', new THREE.InstancedBufferAttribute(places(), 3));
	return shape;
}

export class SoundBars {
	readonly object = new THREE.Group();
	private time = { value: 0 };

	constructor(left: number, right: number, night: number) {
		const shape = barShape();
		for (const mirror of [1, -1]) {
			const look = new THREE.ShaderMaterial({
				vertexShader: barVertex,
				fragmentShader: barFragment,
				side: THREE.DoubleSide,
				uniforms: {
					time: this.time,
					mirror: { value: mirror },
					leftColor: { value: new THREE.Color(left) },
					rightColor: { value: new THREE.Color(right) },
					night: { value: new THREE.Color(night) }
				}
			});
			const bars = new THREE.Mesh(shape, look);
			// The shader moves the bars, so their real extent is unknown here.
			bars.frustumCulled = false;
			this.object.add(bars);
		}
	}

	pose(seconds: number): void {
		this.time.value = seconds;
	}
}
