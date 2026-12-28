/** How notes shine: polished, coloured metal in a made-up room, whatever the lights of the stage do. */
import * as THREE from 'three';
import { mirrorFragment, mirrorVertex } from './floorMirror';
import { glow } from './look';
import { noteRoom } from './noteRoom';

const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);

const vertexShader = /* glsl */ `
	varying vec3 outward;
	varying vec3 seenFrom;
	varying vec3 place;
	varying mat3 turn;
	#include <fog_pars_vertex>
	${mirrorVertex}
	void main() {
		vec4 placed = modelMatrix * vec4(position, 1.0);
		// Halves shrink, which is not a part of the turn
		turn = mat3(
			normalize(modelMatrix[0].xyz),
			normalize(modelMatrix[1].xyz),
			normalize(modelMatrix[2].xyz)
		);
		outward = normal;
		place = position;
		seenFrom = eyePlace() - placed.xyz;
		vec4 mvPosition = viewMatrix * mirrorDown(placed);
		gl_Position = projectionMatrix * mvPosition;
		#include <fog_vertex>
	}
`;

/**
 * The front's shape is worked out for every pixel, so that its reflections stay smooth: a slight dome that falls ever
 * more steeply into a groove, and a round frame behind it.
 */
const frontShader = /* glsl */ `
	uniform vec2 halfSize;
	const float cornerRadius = 0.063;
	const float frameWidth = 0.034;

	/** The way to the nearest edge, and how far it is. */
	vec3 edgeFrom(vec2 at) {
		vec2 beyond = abs(at) - halfSize + cornerRadius;
		vec2 corner = max(beyond, 0.0);
		float reach = length(corner);
		vec2 way = vec2(step(beyond.y, beyond.x), step(beyond.x, beyond.y));
		if (reach > 0.0) way = corner / reach;
		return vec3(sign(at) * way, cornerRadius - reach - min(max(beyond.x, beyond.y), 0.0));
	}

	/** How far past its middle a place is, and how deep. Seen from afar it gets wide and shallow instead of jagged. */
	vec2 grooveAt(float distance, float width) {
		float seenWidth = length(vec2(width, 1.5 * fwidth(distance)));
		float past = distance / seenWidth;
		return vec2(past, exp(-past * past) * width / seenWidth);
	}

	vec2 slopeAt(vec2 at, vec3 edge) {
		vec2 inside = max(halfSize - abs(at) - frameWidth, 0.0);
		vec2 dome = sign(at) * (0.34 * abs(at) + 0.72 * exp(-inside / 0.02));
		vec2 frame = edge.xy * (1.25 - 0.55 * edge.z / frameWidth);
		vec2 groove = grooveAt(edge.z - frameWidth, 0.008);
		return mix(frame, dome, smoothstep(-0.7, 0.7, groove.x)) - edge.xy * 0.6 * groove.y;
	}

	/** The sides bulge a little too. */
	vec3 sideNormal(vec3 at, vec3 outward) {
		vec3 straight = normalize(outward);
		return normalize(straight + 1.8 * (at - straight * dot(at, straight)));
	}

	/** The outermost edge is that of the shape itself. */
	vec3 shapedNormal(vec3 at, vec3 outward) {
		vec3 edge = edgeFrom(at.xy);
		float share = smoothstep(0.0, 0.014, edge.z) * step(0.0, at.z);
		return normalize(mix(sideNormal(at, outward), normalize(vec3(slopeAt(at.xy, edge), 1.0)), share));
	}

	/** Little light finds its way into the groove. */
	float openness(vec3 at) {
		float depth = grooveAt(edgeFrom(at.xy).z - frameWidth - 0.004, 0.0075).y;
		return 1.0 - 0.8 * depth * step(0.0, at.z);
	}
`;

/** Cut halves glow along the cut and fall apart into flakes with glowing rims. */
const cutShader = /* glsl */ `
	#ifdef IS_CUT
		uniform float gone;

		float corner(vec3 cell) {
			return fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
		}

		float flakes(vec3 at) {
			vec3 cell = floor(at);
			vec3 share = fract(at);
			vec2 off = vec2(1.0, 0.0);
			vec4 low = vec4(corner(cell), corner(cell + off.xyy), corner(cell + off.yxy), corner(cell + off.xxy));
			vec4 high = vec4(corner(cell + off.yyx), corner(cell + off.xyx), corner(cell + off.yxx), corner(cell + 1.0));
			vec4 level = mix(low, high, share.z);
			vec2 row = mix(level.xz, level.yw, share.x);
			return mix(row.x, row.y, share.y);
		}
	#endif

	/** 1 where a half glows. Leaves out what is gone already. */
	float glowOfCut(vec3 at) {
		#ifdef IS_CUT
			float left = flakes(at * 7.0 + 3.0) - gone * 1.1;
			if (left < 0.0) discard;
			float rim = step(left, 0.075) * step(0.001, gone);
			return max(rim, step(abs(at.x), CUT_BAND));
		#else
			return 0.0;
		#endif
	}
`;

const bodyFragment = /* glsl */ `
	uniform vec3 color;
	uniform samplerCube room;
	varying vec3 outward;
	varying vec3 seenFrom;
	varying vec3 place;
	varying mat3 turn;
	#include <fog_pars_fragment>
	${frontShader}
	${mirrorFragment}
	${cutShader}
	void main() {
		float seen = mirroredShare();
		vec3 normal = turn * shapedNormal(place, outward);
		float root = textureCube(room, reflect(-normalize(seenFrom), normal)).r;
		vec3 shown = color * max(0.0, root * root - 0.02) * openness(place);
		if (!gl_FrontFacing) shown = color * 0.04;
		shown = mix(shown, vec3(${glow.cutFace.toFixed(2)}), glowOfCut(place));
		gl_FragColor = vec4(shown, seen);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		#include <fog_fragment>
	}
`;

/** The headset shows notes richer than their plain colour: what red, green and blue make of each part. */
const richness = new THREE.Matrix3(1.06, -0.08, -0.02, -0.05, 1.22, -0.2, -0.02, -0.08, 1.05);

function enriched(css: string): THREE.Color {
	const color = new THREE.Color(css).applyMatrix3(richness);
	return color.setRGB(Math.max(0, color.r), Math.max(0, color.g), Math.max(0, color.b));
}

let sharedRoom: THREE.CubeTexture | undefined;

/** Kept for good: it is small, and the next view needs it again. */
function roomTexture(): THREE.CubeTexture {
	if (sharedRoom === undefined) {
		sharedRoom = noteRoom();
	}
	return sharedRoom;
}

export class NoteMaterial extends THREE.ShaderMaterial {
	private readonly color = new THREE.Color();

	/** Takes half the width and height of the block. */
	constructor(halfWidth: number, halfHeight: number) {
		super({ vertexShader, fragmentShader: bodyFragment, fog: true, uniforms: fogUniforms() });
		this.uniforms.color = { value: this.color };
		this.uniforms.halfSize = { value: new THREE.Vector2(halfWidth, halfHeight) };
		this.uniforms.room = { value: roomTexture() };
	}

	setColor(css: string): void {
		this.color.copy(enriched(css)).multiplyScalar(1.48);
	}
}

const signVertex = /* glsl */ `
	varying vec2 place;
	#include <fog_pars_vertex>
	${mirrorVertex}
	void main() {
		place = position.xy;
		vec4 mvPosition = viewMatrix * mirrorDown(modelMatrix * vec4(position, 1.0));
		gl_Position = projectionMatrix * mvPosition;
		#include <fog_vertex>
	}
`;

/** Shapes are given by the distance from their outline, which keeps them sharp from everywhere. */
const signDistances = /* glsl */ `
	uniform vec4 measures;

	/** measures: half width, height of the base, of the shoulders and of the tip */
	float arrowDistance(vec2 at) {
		at.x = abs(at.x);
		vec2 slope = vec2(measures.x, measures.z - measures.w);
		vec2 across = normalize(vec2(slope.y, -slope.x));
		float edge = dot(at - vec2(0.0, measures.w), across);
		return max(max(at.x - measures.x, at.y - measures.y), edge);
	}

	/** measures: radius */
	float dotDistance(vec2 at) {
		return length(at) - measures.x;
	}
`;

const signFragment = /* glsl */ `
	uniform vec3 color;
	varying vec2 place;
	#include <fog_pars_fragment>
	${signDistances}
	${mirrorFragment}
	void main() {
		float distance = SIGN_DISTANCE(place);
		float softness = max(fwidth(distance), 0.0005);
		float core = 1.0 - smoothstep(-softness, softness, distance);
		float halo = exp(-max(distance, 0.0) / 0.016) * 0.9;
		float cover = max(core, halo) * mirroredShare();
		if (cover < 0.01) discard;
		gl_FragColor = vec4(mix(color, vec3(${glow.noteFace.toFixed(2)}), core), 1.0);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		#include <fog_fragment>
		gl_FragColor = vec4(gl_FragColor.rgb * cover, cover);
	}
`;

export interface SignShape {
	distance: 'arrowDistance' | 'dotDistance';
	measures: [number, number, number, number];
}

/** The glowing sign on a note's face and the light around it, in the note's colour. */
export class SignMaterial extends THREE.ShaderMaterial {
	private readonly color = new THREE.Color();

	constructor({ distance, measures }: SignShape) {
		super({
			vertexShader: signVertex,
			fragmentShader: signFragment,
			defines: { SIGN_DISTANCE: distance },
			fog: true,
			uniforms: fogUniforms(),
			transparent: true,
			depthWrite: false,
			// Leaves the alpha of what is behind it alone, by which the air knows how clear it is there
			blending: THREE.CustomBlending,
			blendSrc: THREE.OneFactor,
			blendDst: THREE.OneMinusSrcAlphaFactor,
			blendSrcAlpha: THREE.ZeroFactor,
			blendDstAlpha: THREE.OneFactor
		});
		this.uniforms.color = { value: this.color };
		this.uniforms.measures = { value: new THREE.Vector4(...measures) };
	}

	setColor(css: string): void {
		this.color.copy(enriched(css)).multiplyScalar(1.5);
	}
}

/** How far from the cut the outside glows. */
const cutBand = 0.045;
/** How far the glow reaches into the cut surface. */
const cutShell = 0.075;

/** The outside of a cut half. */
export class HalfMaterial extends NoteMaterial {
	constructor(halfWidth: number, halfHeight: number, gone: THREE.IUniform<number>) {
		super(halfWidth, halfHeight);
		this.defines.IS_CUT = 1;
		this.defines.CUT_BAND = cutBand.toFixed(3);
		this.uniforms.gone = gone;
		this.side = THREE.DoubleSide;
	}
}

const cutVertex = /* glsl */ `
	varying vec3 place;
	#include <fog_pars_vertex>
	void main() {
		place = vec3(0.0, position.y, -position.x);
		vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
		gl_Position = projectionMatrix * mvPosition;
		#include <fog_vertex>
	}
`;

const cutFragment = /* glsl */ `
	uniform vec3 color;
	varying vec3 place;
	#include <fog_pars_fragment>
	${cutShader}
	void main() {
		vec2 away = abs(place.zy) - vec2(HALF_SIDE - CORNER);
		float inside = CORNER - length(max(away, 0.0)) - min(max(away.x, away.y), 0.0);
		if (inside < 0.0) discard;
		float edge = 1.0 - smoothstep(CUT_SHELL - fwidth(inside), CUT_SHELL, inside);
		// Off the cut, so that only the rims of the flakes count
		float rim = glowOfCut(place + vec3(1.0, 0.0, 0.0));
		gl_FragColor = vec4(mix(color * 0.06, vec3(${glow.cutFace.toFixed(2)}), max(edge, rim)), 1.0);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		#include <fog_fragment>
	}
`;

/** A cut surface: a glowing shell around a dark inside. */
export class CutMaterial extends THREE.ShaderMaterial {
	private readonly color = new THREE.Color();

	constructor(halfSide: number, corner: number, gone: THREE.IUniform<number>) {
		super({
			vertexShader: cutVertex,
			fragmentShader: cutFragment,
			defines: {
				IS_CUT: 1,
				HALF_SIDE: halfSide.toFixed(4),
				CORNER: corner.toFixed(4),
				CUT_BAND: cutBand.toFixed(3),
				CUT_SHELL: cutShell.toFixed(3)
			},
			fog: true,
			uniforms: fogUniforms(),
			side: THREE.DoubleSide
		});
		this.uniforms.color = { value: this.color };
		this.uniforms.gone = gone;
	}

	setColor(css: string): void {
		this.color.copy(enriched(css));
	}
}
