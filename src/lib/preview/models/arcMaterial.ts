/** Arcs as glowing lines. They are drawn after the stage's lights, so they fade into the air by themselves. */
import * as THREE from 'three';
import { visibleColor } from '../visibleColor';
import { airDensity, glow } from './look';

const vertexShader = `
varying float awayFromCamera;

void main() {
	vec4 seen = modelViewMatrix * vec4(position, 1.0);
	awayFromCamera = -seen.z;
	gl_Position = projectionMatrix * seen;
}
`;

const fragmentShader = `
uniform vec3 color;
varying float awayFromCamera;

const float airDensity = ${airDensity.toFixed(4)};

void main() {
	float thickness = max(awayFromCamera, 0.0) * airDensity;
	gl_FragColor = vec4(color, 0.95 * exp(-thickness * thickness));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

export class ArcMaterial extends THREE.ShaderMaterial {
	private color = new THREE.Color();

	constructor() {
		super({ vertexShader, fragmentShader, transparent: true, depthWrite: false });
		this.uniforms = { color: { value: this.color } };
	}

	setColor(saberColor: string): void {
		this.color.set(visibleColor(saberColor)).multiplyScalar(glow.arc);
	}
}
