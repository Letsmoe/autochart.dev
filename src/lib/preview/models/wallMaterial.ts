/** Walls as tinted glass with a glowing frame. They are drawn last, so they fade into the air by themselves. */
import * as THREE from 'three';
import { visibleColor } from '../visibleColor';
import { airDensity, glow } from './look';

const vertexShader = `
varying vec3 fromEdges;
varying vec3 place;
varying float awayFromCamera;

void main() {
	// Walls are unit boxes that are only stretched, so the columns' lengths are their size in metres.
	vec3 size = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
	place = position * size;
	// The direction a face looks in has no edges on that face.
	fromEdges = size * 0.5 + abs(normal) * 1000.0;
	vec4 seen = modelViewMatrix * vec4(position, 1.0);
	awayFromCamera = -seen.z;
	gl_Position = projectionMatrix * seen;
}
`;

const fragmentShader = `
uniform vec3 bodyColor;
uniform vec3 frameColor;
varying vec3 fromEdges;
varying vec3 place;
varying float awayFromCamera;

const float airDensity = ${airDensity.toFixed(4)};
const float frameWidth = 0.034;
const float shineWidth = 0.075;
const float bodyOpacity = 0.16;

void main() {
	vec3 distances = fromEdges - abs(place);
	// At least two pixels wide, however far away the wall is
	vec3 widths = max(vec3(frameWidth), fwidth(place) * 2.0);
	vec3 frames = 1.0 - smoothstep(widths * 0.7, widths, distances);
	float frame = max(frames.x, max(frames.y, frames.z));
	float nearest = min(distances.x, min(distances.y, distances.z));
	float shine = exp(-max(nearest, 0.0) / shineWidth) * 0.5;
	vec3 color = mix(bodyColor * (0.35 + shine), frameColor, frame);
	float thickness = max(awayFromCamera, 0.0) * airDensity;
	float clearness = exp(-thickness * thickness);
	gl_FragColor = vec4(color, mix(bodyOpacity + shine, 1.0, frame) * clearness);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

export class WallMaterial extends THREE.ShaderMaterial {
	private bodyColor = new THREE.Color();
	private frameColor = new THREE.Color();

	constructor() {
		super({
			vertexShader,
			fragmentShader,
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide
		});
		this.uniforms = {
			bodyColor: { value: this.bodyColor },
			frameColor: { value: this.frameColor }
		};
	}

	setColor(wallColor: string): void {
		const color = visibleColor(wallColor);
		this.bodyColor.set(wallColor);
		const white = new THREE.Color('white');
		this.frameColor.set(color).lerp(white, 0.7).multiplyScalar(glow.wallEdge);
	}
}
