/** Arcs as bundles of glowing strands. They are drawn after the stage's lights, so they fade into the air by themselves. */
import * as THREE from 'three';
import { visibleColor } from '../visibleColor';
import { airDensity, glow } from './look';

/** Metres, from the middle of an arc to where its last strands fade out. */
const halfWidth = 0.11;
/** Of an arc's half width per metre away, so that it stays some four pixels wide. */
const widening = 0.003;

/** The strip is turned around the arc's own way to the viewer. */
const vertexShader = /* glsl */ `
	attribute vec3 way;
	/** -1 and 1 for the strip's sides, the metres since the arc's start, and those to the nearer end of the strip. */
	attribute vec3 place;
	varying float awayFromCamera;
	varying float across;
	varying float along;
	varying float fromEnd;

	void main() {
		vec4 seen = modelViewMatrix * vec4(position, 1.0);
		vec3 heading = mat3(modelViewMatrix) * way;
		vec3 aside = normalize(cross(heading, seen.xyz) + vec3(1e-6, 0.0, 0.0));
		awayFromCamera = -seen.z;
		across = place.x;
		along = place.y;
		fromEnd = place.z;
		seen.xyz += aside * place.x * max(${halfWidth.toFixed(2)}, awayFromCamera * ${widening.toFixed(4)});
		gl_Position = projectionMatrix * seen;
	}
`;

const fragmentShader = /* glsl */ `
	uniform vec3 color;
	varying float awayFromCamera;
	varying float across;
	varying float along;
	varying float fromEnd;

	const float airDensity = ${airDensity.toFixed(4)};

	/** Strands weave slowly around each other; from afar they melt into one. */
	float strands(float softness) {
		float light = 0.0;
		for (int index = 0; index < 9; index++) {
			float number = float(index);
			float drift = sin(along * (0.35 + 0.11 * number) + number * 2.4) * 0.12;
			float middle = (number - 4.0) * 0.17 + drift;
			float width = 0.028 + 0.03 * fract(number * 0.618) + softness;
			float away = (across - middle) / width;
			light += exp(-away * away) * (0.35 + 0.65 * fract(number * 0.382 + 0.2)) * 0.05 / width;
		}
		return light;
	}

	void main() {
		float edge = max(1.0 - across * across, 0.0);
		float light = (0.16 + strands(fwidth(across))) * edge * edge;
		light *= smoothstep(0.15, 0.7, fromEnd);
		float thickness = max(awayFromCamera, 0.0) * airDensity;
		float strongest = max(color.r, max(color.g, color.b));
		vec3 shown = mix(color, vec3(strongest), 0.35 * smoothstep(0.35, 1.1, light)) * light;
		gl_FragColor = vec4(shown, exp(-thickness * thickness));
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`;

export class ArcMaterial extends THREE.ShaderMaterial {
	private color = new THREE.Color();

	constructor() {
		super({
			vertexShader,
			fragmentShader,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			side: THREE.DoubleSide
		});
		this.uniforms = { color: { value: this.color } };
	}

	setColor(saberColor: string): void {
		this.color.set(visibleColor(saberColor)).multiplyScalar(glow.arc);
	}
}
