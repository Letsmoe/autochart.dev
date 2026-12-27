/** How the light elements shine. Every copy brings the colours of its three channels and the strength of its haze. */
import * as THREE from 'three';
import { pieceGlow, shapeGlow, shapeLevelShader } from '#lib/elements/effects.ts';
import type { Look } from '#lib/elements/model.ts';
import { effectStep } from '#lib/elements/showPlayer.ts';
import { hazeShare } from '../lightHazePass';

/** How much light the elements give to the air, compared with the lamps of the stage. */
const hazeStrength = 0.45;
/** Colours are mixed as the screen shows them, but light adds up in linear numbers. */
export const linearLightShader = /* glsl */ `
	vec4 linear(vec4 light) {
		vec3 dark = light.rgb / 12.92;
		vec3 bright = pow((light.rgb + 0.055) / 1.055, vec3(2.4));
		return vec4(mix(bright, dark, vec3(lessThanEqual(light.rgb, vec3(0.04045)))), light.w);
	}
`;

/** How much of what is behind it a piece of glass hides. */
const glassOpacity = 0.5;

/** `facing` turns a flat piece to the viewer: a dot as a whole, a line around its own length. */
export type Facing = 'none' | 'dot' | 'line';

const vertexShader = /* glsl */ `
	attribute vec3 paint;
	attribute float phase;
	attribute vec4 channelA;
	attribute vec4 channelB;
	attribute vec4 channelC;
	attribute float haze;
	varying vec3 paintHere;
	varying float phaseHere;
	varying vec2 cornerHere;
	flat varying vec4 lightA;
	flat varying vec4 lightB;
	flat varying vec4 lightC;
	flat varying float hazeHere;
	${linearLightShader}
	void main() {
		paintHere = paint;
		phaseHere = phase;
		cornerHere = position.xy * 2.0;
		lightA = linear(channelA);
		lightB = linear(channelB);
		lightC = linear(channelC);
		hazeHere = haze;
		mat4 place = modelViewMatrix * instanceMatrix;
		#if defined(FACING_DOT)
			vec4 seen = place * vec4(0.0, 0.0, 0.0, 1.0);
			seen.xy += position.xy * vec2(length(place[0].xyz), length(place[1].xyz));
		#elif defined(FACING_LINE)
			vec4 seen = place * vec4(0.0, position.y, 0.0, 1.0);
			vec3 side = cross(place[1].xyz, seen.xyz);
			seen.xyz += side * position.x * length(place[0].xyz) / max(length(side), 0.000001);
		#else
			vec4 seen = place * vec4(position, 1.0);
		#endif
		gl_Position = projectionMatrix * seen;
	}
`;

const fragmentShader = /* glsl */ `
	uniform float strength;
	uniform float opacity;
	uniform float hazeShare;
	varying vec3 paintHere;
	varying float phaseHere;
	varying vec2 cornerHere;
	flat varying vec4 lightA;
	flat varying vec4 lightB;
	flat varying vec4 lightC;
	flat varying float hazeHere;
	${shapeLevelShader}
	vec3 lit(vec4 light, float share) {
		float effect = floor(light.w / ${effectStep.toFixed(1)});
		return light.rgb * share * shapeLevel(effect, light.w - effect * ${effectStep.toFixed(1)}, phaseHere);
	}
	void main() {
		vec3 color = lit(lightA, paintHere.x) + lit(lightB, paintHere.y) + lit(lightC, paintHere.z);
		#ifdef IS_CORE
			color = vec3(max(color.r, max(color.g, color.b)));
		#else
			color *= strength;
		#endif
		#if defined(FACING_DOT) && defined(IS_SURFACE)
			if (dot(cornerHere, cornerHere) > 1.0) discard;
		#elif defined(FACING_DOT)
			float edge = max(0.0, 1.0 - dot(cornerHere, cornerHere));
			color *= edge * edge;
		#elif defined(FACING_LINE) && !defined(IS_SURFACE)
			color *= 1.0 - cornerHere.x * cornerHere.x;
		#endif
		color *= mix(1.0, hazeHere * ${hazeStrength.toFixed(2)}, hazeShare);
		#ifdef IS_DARK
			color = vec3(0.0);
		#endif
		gl_FragColor = vec4(color, opacity);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`;

interface LightOptions {
	strength?: number;
	facing?: Facing;
	defines?: Record<string, number>;
}

function shining({ strength = shapeGlow, facing = 'none', defines = {} }: LightOptions) {
	const material = new THREE.ShaderMaterial({
		vertexShader,
		fragmentShader,
		uniforms: { strength: { value: strength }, opacity: { value: 1 }, hazeShare },
		blending: THREE.AdditiveBlending,
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide
	});
	Object.assign(material.defines, defines);
	if (facing !== 'none') {
		material.defines[`FACING_${facing.toUpperCase()}`] = 1;
	}
	return material;
}

/** Hides what is behind it like any solid thing. */
function covering(options: LightOptions): THREE.ShaderMaterial {
	const material = shining(options);
	material.defines.IS_SURFACE = 1;
	material.blending = THREE.NoBlending;
	material.transparent = false;
	material.depthWrite = true;
	return material;
}

function glass(facing: Facing): THREE.ShaderMaterial {
	const material = shining({ strength: 1, facing, defines: { IS_SURFACE: 1 } });
	material.blending = THREE.NormalBlending;
	material.uniforms.opacity.value = glassOpacity;
	return material;
}

/** In which of the picture's passes a material is drawn. */
export type PassName = 'solid' | 'light' | 'core' | 'front';

export interface DrawnMaterial {
	material: THREE.Material;
	pass: PassName;
}

/** The coloured light, the white middle and the dark body of a ready-made shape. */
export function shapeMaterials(): Record<'glow' | 'core' | 'body', DrawnMaterial> {
	const body = new THREE.MeshStandardMaterial({
		color: 0x141826,
		metalness: 0.75,
		roughness: 0.32,
		side: THREE.DoubleSide
	});
	return {
		glow: { material: shining({}), pass: 'light' },
		core: { material: shining({ defines: { IS_CORE: 1 } }), pass: 'core' },
		body: { material: body, pass: 'solid' }
	};
}

/** A lamp is dark and solid first, and then shines where it is, so that no air dims it. */
function lampMaterials(facing: Facing): DrawnMaterial[] {
	const light = shining({ strength: pieceGlow, facing });
	light.polygonOffset = true;
	light.polygonOffsetFactor = -1;
	light.polygonOffsetUnits = -1;
	return [
		{ material: covering({ facing, defines: { IS_DARK: 1 } }), pass: 'solid' },
		{ material: light, pass: 'light' }
	];
}

export function pieceMaterials(look: Look, facing: Facing): DrawnMaterial[] {
	if (look === 'lamp') {
		return lampMaterials(facing);
	}
	if (look === 'solid') {
		return [{ material: covering({ strength: 1, facing }), pass: 'solid' }];
	}
	if (look === 'glass') {
		return [{ material: glass(facing), pass: 'front' }];
	}
	return [{ material: shining({ strength: pieceGlow, facing }), pass: 'light' }];
}
