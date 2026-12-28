/** What the parts of measured stages look like: solids in the light of their stage, lamps, and the sky. */
import * as THREE from 'three';
import { airShare, hazeShare, workLightShare } from '../lightHazePass';
import type { StageAir, StageLook, StageWater } from './measuredTable';

/** The game has room for as many lamps that light solid parts. */
export const directionalCount = 5;
const mostSkyStops = 8;
/** The pass that draws the air strengthens its lights by this. */
const hazeStrength = 2.6;

type Uniforms = Record<string, THREE.IUniform>;

export interface DirectionalUniforms {
	places: THREE.IUniform<THREE.Vector3[]>;
	directions: THREE.IUniform<THREE.Vector3[]>;
	colors: THREE.IUniform<THREE.Color[]>;
	radii: THREE.IUniform<number[]>;
}

export function directionalUniforms(): DirectionalUniforms {
	const vectors = () => Array.from({ length: directionalCount }, () => new THREE.Vector3());
	return {
		places: { value: vectors() },
		directions: { value: vectors() },
		colors: { value: Array.from({ length: directionalCount }, () => new THREE.Color(0)) },
		radii: { value: Array.from({ length: directionalCount }, () => 1) }
	};
}

export function airUniforms({ density, offset, floor, height }: StageAir): Uniforms {
	return {
		stageDensity: { value: density },
		stageFog: { value: new THREE.Vector3(offset, floor, height) },
		airShare,
		hazeShare,
		workLightShare,
		flowSeconds: { value: 0 }
	};
}

/** `solidLeft` and `lightLeft` tell how much of a part or of a lamp is left behind the stage's fog. */
const airShader = /* glsl */ `
	uniform float stageDensity;
	uniform vec3 stageFog;
	uniform float airShare;
	uniform float hazeShare;

	float aboveFloor(vec3 place) {
		float share = clamp((place.y - stageFog.y) / stageFog.z, 0.0, 1.0);
		return share * share * (3.0 - 2.0 * share);
	}

	float thickness(vec3 place, float scale, float start) {
		vec3 way = place - cameraPosition;
		float squared = max(dot(way, way) - stageFog.x - start, 0.0);
		return squared * stageDensity * scale * airShare * airShare;
	}

	float solidLeft(vec3 place, float scale, float start) {
		return aboveFloor(place) / (1.0 + thickness(place, scale, start));
	}

	float lightLeft(vec3 place) {
		return aboveFloor(place) / (1.0 + 0.15 * sqrt(thickness(place, 1.0, 0.0)));
	}
`;

const solidVertex = /* glsl */ `
	#include <common>
	#include <batching_pars_vertex>
	varying vec3 place;
	varying vec3 ownLight;
	void main() {
		#include <batching_vertex>
		vec4 placed = batchingMatrix * vec4(position, 1.0);
		place = placed.xyz;
		ownLight = vec3(0.0);
		#ifdef USE_BATCHING_COLOR
			ownLight = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;
		#endif
		gl_Position = projectionMatrix * viewMatrix * placed;
	}
`;

const solidFragment = /* glsl */ `
	uniform vec3 albedo;
	uniform vec4 surface;
	uniform vec2 ownFog;
	uniform vec3 lampPlaces[${directionalCount}];
	uniform vec3 lampDirections[${directionalCount}];
	uniform vec3 lampColors[${directionalCount}];
	uniform float lampRadii[${directionalCount}];
	uniform float workLightShare;
	#ifdef USE_FOG
		uniform vec3 fogColor;
	#endif
	varying vec3 place;
	varying vec3 ownLight;
	${airShader}
	void main() {
		vec3 toEye = normalize(cameraPosition - place);
		vec3 normal = normalize(cross(dFdx(place), dFdy(place)));
		normal *= sign(dot(normal, toEye));
		vec3 matt = vec3(0.0);
		vec3 gloss = vec3(0.0);
		for (int index = 0; index < ${directionalCount}; index++) {
			float reach = clamp(1.0 - length(place - lampPlaces[index]) / lampRadii[index], 0.0, 1.0);
			vec3 light = lampColors[index] * mix(1.0, reach, surface.w);
			matt += light * max(dot(normal, -lampDirections[index]), 0.0);
			vec3 mirrored = reflect(lampDirections[index], normal);
			gloss += light * pow(max(dot(mirrored, toEye), 0.0), surface.z);
		}
		// So that shapes stay visible while the stage is dark
		vec3 glimmer = vec3(0.022, 0.026, 0.04) * (0.6 + 0.4 * normal.y);
		vec3 color = albedo * (matt * surface.x + glimmer) + gloss * surface.y * 0.2 + ownLight;
		// The least albedo lets nearly black parts show their shape to whoever edits
		float worked = 0.45 + 0.55 * max(dot(normal, normalize(vec3(-0.4, 0.6, 0.7))), 0.0);
		color += workLightShare * max(albedo, vec3(0.16)) * vec3(0.8, 0.9, 1.1) * worked * 0.6;
		// Some parts are given so much fog of their own that no work light would show them
		vec2 workedFog = vec2(min(ownFog.x, 1.0), max(ownFog.y, 0.0));
		vec2 fog = mix(ownFog, workedFog, min(workLightShare, 1.0));
		float left = solidLeft(place, fog.x, fog.y);
		#ifdef USE_FOG
			gl_FragColor = vec4(mix(fogColor, color, left), 1.0);
		#else
			// The pass that fills the air reads from the alpha how much to leave
			gl_FragColor = vec4(color, 1.0 + clamp(left, 0.001, 1.0));
		#endif
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`;

/** Glossiness as high as the game's would only show as single sparks on flat faces. */
const mostHardness = 48;

export function solidMaterial(
	look: StageLook,
	air: Uniforms,
	lamps: DirectionalUniforms
): THREE.ShaderMaterial {
	const { color, matt, gloss, hardness = mostHardness, fog, fogStart, falloff } = look;
	const albedo = new THREE.Color().setRGB(...color, THREE.SRGBColorSpace);
	const surface = new THREE.Vector4(matt, gloss, Math.min(hardness, mostHardness), falloff);
	if (look.kind === 'mirror') {
		albedo.set(0x0b0d14);
		surface.set(1, 1, 24, falloff);
	}
	return new THREE.ShaderMaterial({
		vertexShader: solidVertex,
		fragmentShader: solidFragment,
		fog: true,
		side: THREE.DoubleSide,
		uniforms: {
			...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
			...air,
			albedo: { value: albedo },
			surface: { value: surface },
			ownFog: { value: new THREE.Vector2(fog, fogStart) },
			lampPlaces: lamps.places,
			lampDirections: lamps.directions,
			lampColors: lamps.colors,
			lampRadii: lamps.radii
		}
	});
}

const noiseShader = /* glsl */ `
	float hash(vec2 cell) {
		return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
	}

	float noise(vec2 at) {
		vec2 cell = floor(at);
		vec2 share = fract(at);
		share *= share * (3.0 - 2.0 * share);
		float near = mix(hash(cell), hash(cell + vec2(1.0, 0.0)), share.x);
		float far = mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), share.x);
		return mix(near, far, share.y);
	}
`;

/** `way` grows along the stream, over the edge and down, so that the pattern does not break there. */
const waterFragment = /* glsl */ `
	uniform vec2 ownFog;
	uniform vec3 lampColors[${directionalCount}];
	uniform float workLightShare;
	uniform float flowSeconds;
	#ifdef USE_FOG
		uniform vec3 fogColor;
	#endif
	varying vec3 place;
	${airShader}
	${noiseShader}

	float waves(vec2 at) {
		return noise(at * vec2(1.6, 1.1)) * 0.6 + noise(at * vec2(4.3, 3.1) + 7.0) * 0.3;
	}

	void main() {
		vec3 light = vec3(0.02, 0.024, 0.034);
		for (int index = 0; index < ${directionalCount}; index++) {
			light += lampColors[index] * 0.16;
		}
		light += workLightShare * vec3(0.22, 0.26, 0.32);
		float falling = smoothstep(-0.02, -1.2, place.y);
		float way = place.z - place.y;
		float dropped = max(-place.y, 0.0);

		vec2 at = vec2(place.x, way - flowSeconds * 2.2);
		float near = 1.0 / (1.0 + 0.004 * dot(place - cameraPosition, place - cameraPosition));
		float here = waves(at);
		vec2 slope = vec2(waves(at + vec2(0.08, 0.0)) - here, waves(at + vec2(0.0, 0.08)) - here);
		vec3 normal = normalize(vec3(-slope.x * near, 0.35, -slope.y * near));
		vec3 toEye = normalize(cameraPosition - place);
		float facing = clamp(dot(normal, toEye), 0.0, 1.0);
		float mirror = 0.08 + 0.92 * pow(1.0 - facing, 4.0);
		float crest = smoothstep(0.55, 0.8, here) * near;
		vec3 level = vec3(0.012, 0.02, 0.03) + light * (mirror * 0.75 + crest * 0.16);

		// Water that falls speeds up, which draws its streaks out
		float fallen = sqrt(dropped + 0.3) * 1.6 - flowSeconds * 1.9;
		float streaks = noise(vec2(place.x * 17.0, fallen * 1.3)) * 0.5 + noise(vec2(place.x * 41.0, fallen * 2.1)) * 0.5;
		float edge = smoothstep(2.25, 1.7, abs(place.x) + noise(vec2(fallen, 3.0)) * 0.25);
		vec3 fall = vec3(0.012, 0.02, 0.03) + light * (0.05 + 1.1 * streaks * streaks * streaks) * (0.55 + 0.45 * edge);
		float foam = smoothstep(0.0, -0.25, place.y) * smoothstep(-1.4, -0.3, place.y);
		fall += light * foam * smoothstep(0.45, 0.8, streaks) * 0.35;

		vec3 color = mix(level, fall, falling);
		float left = solidLeft(place, ownFog.x, ownFog.y);
		#ifdef USE_FOG
			gl_FragColor = vec4(mix(fogColor, color, left), 1.0);
		#else
			gl_FragColor = vec4(color, 1.0 + clamp(left, 0.001, 1.0));
		#endif
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}
`;

export function waterMaterial(
	{ fog, fogStart }: StageLook,
	air: Uniforms,
	lamps: DirectionalUniforms
): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		vertexShader: solidVertex,
		fragmentShader: waterFragment,
		fog: true,
		side: THREE.DoubleSide,
		uniforms: {
			...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
			...air,
			ownFog: { value: new THREE.Vector2(fog, fogStart) },
			lampColors: lamps.colors
		}
	});
}

function lampMaterial(
	vertexShader: string,
	fragmentShader: string,
	uniforms: Uniforms
): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		vertexShader,
		fragmentShader,
		uniforms,
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false,
		side: THREE.DoubleSide
	});
}

const lampEnd = /* glsl */ `
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
`;

const lightFragment = /* glsl */ `
	varying vec3 place;
	varying vec3 ownLight;
	${airShader}
	void main() {
		gl_FragColor = vec4(ownLight * lightLeft(place) * (1.0 - hazeShare), 1.0);
		${lampEnd}
	}
`;

const cloudVertex = /* glsl */ `
	#include <common>
	#include <batching_pars_vertex>
	attribute float softness;
	varying float softShare;
	varying vec3 place;
	void main() {
		#include <batching_vertex>
		vec4 placed = batchingMatrix * vec4(position, 1.0);
		place = placed.xyz;
		softShare = softness;
		gl_Position = projectionMatrix * viewMatrix * placed;
	}
`;

const cloudFragment = /* glsl */ `
	uniform vec3 albedo;
	uniform vec2 ownFog;
	uniform vec3 lampColors[${directionalCount}];
	varying float softShare;
	varying vec3 place;
	${airShader}
	${noiseShader}
	void main() {
		vec3 light = vec3(0.022, 0.026, 0.04);
		for (int index = 0; index < ${directionalCount}; index++) {
			light += lampColors[index] * 0.25;
		}
		vec2 at = vec2(place.x * 0.28 - place.z * 0.21, place.y * 0.3 + place.z * 0.05);
		float puffs = noise(at) * 0.55 + noise(at * 2.3) * 0.3 + noise(at * 5.1) * 0.15;
		float soft = softShare * softShare * (3.0 - 2.0 * softShare);
		float cover = soft * smoothstep(0.25, 0.75, puffs) * 0.22;
		float left = solidLeft(place, ownFog.x, ownFog.y);
		gl_FragColor = vec4(albedo * light * cover * left * (1.0 - hazeShare), 1.0);
		${lampEnd}
	}
`;

/** Clouds only add the light they catch, so whatever is behind them stays in sight. */
export function cloudMaterial(
	{ color, fog, fogStart }: StageLook,
	air: Uniforms,
	lamps: DirectionalUniforms
): THREE.ShaderMaterial {
	return lampMaterial(cloudVertex, cloudFragment, {
		...air,
		albedo: { value: new THREE.Color().setRGB(...color, THREE.SRGBColorSpace) },
		ownFog: { value: new THREE.Vector2(fog, fogStart) },
		lampColors: lamps.colors
	});
}

/** For parts that are only light. */
export function lightMaterial(air: Uniforms): THREE.ShaderMaterial {
	return lampMaterial(solidVertex, lightFragment, air);
}

const tubeVertex = /* glsl */ `
	uniform float middle;
	attribute vec4 ends;
	attribute vec2 shares;
	varying vec3 place;
	varying vec3 ownLight;
	uniform float hazeShare;
	void main() {
		float along = position.y + 0.5;
		float width = mix(ends.z, ends.w, along) * mix(1.0, 0.45, middle);
		vec4 placed = instanceMatrix * vec4(position.x * width, position.y, position.z * width, 1.0);
		place = placed.xyz;
		float strongest = max(instanceColor.r, max(instanceColor.g, instanceColor.b));
		vec3 color = mix(instanceColor, vec3(min(strongest, 1.5)), middle);
		ownLight = color * mix(ends.x, ends.y, along) * mix(shares.y, shares.x, hazeShare);
		gl_Position = projectionMatrix * viewMatrix * placed;
	}
`;

const tubeFragment = /* glsl */ `
	varying vec3 place;
	varying vec3 ownLight;
	${airShader.replace('uniform float hazeShare;', '')}
	void main() {
		gl_FragColor = vec4(ownLight * lightLeft(place), 1.0);
		${lampEnd}
	}
`;

/** `isMiddle` is for the white middle of the tubes. */
export function tubeMaterial(air: Uniforms, isMiddle: boolean): THREE.ShaderMaterial {
	const material = lampMaterial(tubeVertex, tubeFragment, {
		...air,
		middle: { value: Number(isMiddle) }
	});
	material.userData.isCore = isMiddle;
	return material;
}

/** Turns a flat strip around its own length towards the viewer. */
const shineVertex = /* glsl */ `
	attribute vec4 ends;
	attribute vec2 shine;
	varying vec2 across;
	varying float reach;
	varying float isAlone;
	varying float roundness;
	varying vec3 place;
	varying vec3 ownLight;
	void main() {
		vec3 way = instanceMatrix[1].xyz;
		vec3 along = normalize(way);
		vec3 middle = instanceMatrix[3].xyz + way * position.y;
		vec3 side = normalize(cross(along, cameraPosition - middle) + vec3(1e-6));
		float share = position.y + 0.5;
		float width = shine.x * mix(ends.z, ends.w, share);
		place = middle + side * position.x * width;
		across = position.xy * 2.0;
		reach = length(way) * 0.5;
		roundness = max(width * 0.5, 1e-4);
		isAlone = shine.y;
		ownLight = instanceColor * mix(ends.x, ends.y, share);
		gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
	}
`;

const shineFragment = /* glsl */ `
	varying vec2 across;
	varying float reach;
	varying float isAlone;
	varying float roundness;
	varying vec3 place;
	varying vec3 ownLight;
	${airShader}
	void main() {
		float outside = clamp(abs(across.x), 0.0, 1.0);
		// Per pixel, because the strip only has corners at its ends
		float ending = smoothstep(0.0, roundness, (1.0 - abs(across.y)) * reach);
		float shine = pow(1.0 - outside, 3.0) * 0.3 * ending;
		float strongest = max(ownLight.r, max(ownLight.g, ownLight.b));
		vec3 color = ownLight * shine;
		// A lamp without a tube shows its middle in the shine itself
		float middle = smoothstep(0.16, 0.02, outside) * isAlone * ending;
		color += mix(ownLight, vec3(strongest), 0.5) * middle;
		gl_FragColor = vec4(color * lightLeft(place) * (1.0 - hazeShare), 1.0);
		${lampEnd}
	}
`;

export function shineMaterial(air: Uniforms): THREE.ShaderMaterial {
	return lampMaterial(shineVertex, shineFragment, air);
}

/** `outline` is 1 for round ones, for those that fade from their middle, and for those that always face the viewer. */
const pictureVertex = /* glsl */ `
	attribute vec3 outline;
	varying vec2 across;
	varying vec2 roundShare;
	varying vec3 place;
	varying vec3 ownLight;
	void main() {
		vec4 placed = instanceMatrix * vec4(position, 1.0);
		vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
		vec2 aside = position.xy * size;
		vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
		vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
		vec4 facing = vec4(instanceMatrix[3].xyz + right * aside.x + up * aside.y, 1.0);
		placed = mix(placed, facing, outline.z);
		place = placed.xyz;
		across = position.xy * 2.0;
		roundShare = outline.xy;
		ownLight = instanceColor;
		gl_Position = projectionMatrix * viewMatrix * placed;
	}
`;

const pictureFragment = /* glsl */ `
	varying vec2 across;
	varying vec2 roundShare;
	varying vec3 place;
	varying vec3 ownLight;
	${airShader}
	void main() {
		vec2 square = smoothstep(vec2(1.0), vec2(0.8), abs(across));
		float disc = smoothstep(1.0, 0.85, length(across));
		float shape = mix(square.x * square.y, disc, roundShare.x);
		shape = mix(shape, pow(max(1.0 - length(across), 0.0), 2.0), roundShare.y);
		gl_FragColor = vec4(ownLight * shape * lightLeft(place) * (1.0 - hazeShare), 1.0);
		${lampEnd}
	}
`;

export function pictureMaterial(air: Uniforms): THREE.ShaderMaterial {
	return lampMaterial(pictureVertex, pictureFragment, air);
}

const skyVertex = /* glsl */ `
	varying vec3 direction;
	void main() {
		direction = position;
		vec4 placed = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
		gl_Position = placed.xyww;
	}
`;

/** Only drawn into the air, which then shows it wherever nothing else is. */
const skyFragment = /* glsl */ `
	uniform float hazeShare;
	uniform vec4 stops[${mostSkyStops}];
	uniform float exponents[${mostSkyStops}];
	uniform int stopCount;
	varying vec3 direction;
	void main() {
		float height = normalize(direction).y * 0.5 + 0.5;
		vec3 color = stops[0].rgb;
		for (int index = 0; index + 1 < stopCount; index++) {
			float from = stops[index].a;
			float to = stops[index + 1].a;
			if (height >= from && to > from) {
				float share = pow(clamp((height - from) / (to - from), 0.0, 1.0), exponents[index]);
				color = mix(stops[index].rgb, stops[index + 1].rgb, share);
			}
		}
		gl_FragColor = vec4(color * hazeShare / ${hazeStrength.toFixed(1)}, 1.0);
	}
`;

export interface SkyUniforms {
	/** Colours with their heights. */
	stops: THREE.IUniform<THREE.Vector4[]>;
	exponents: THREE.IUniform<number[]>;
	stopCount: THREE.IUniform<number>;
}

export function skyUniforms(): SkyUniforms {
	return {
		stops: { value: Array.from({ length: mostSkyStops }, () => new THREE.Vector4()) },
		exponents: { value: Array.from({ length: mostSkyStops }, () => 1) },
		stopCount: { value: 0 }
	};
}

export function skyMaterial(sky: SkyUniforms): THREE.ShaderMaterial {
	const material = lampMaterial(skyVertex, skyFragment, { ...sky, hazeShare });
	material.depthTest = false;
	return material;
}

const mirroredVertexEnd = /* glsl */ `
	place.y = -place.y;
	depthTerms = vec2(projectionMatrix[2][2], projectionMatrix[3][2]);
	gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}
`;

const mirroredFragmentStart = /* glsl */ `
	float share = cameraPosition.y / (cameraPosition.y - place.y);
	vec3 surface = cameraPosition + (place - cameraPosition) * share;
	bool isOnWater = place.y < 0.0 && cameraPosition.y > 0.0 && abs(surface.x) < water.x;
	if (!isOnWater || surface.z < water.y || surface.z > water.z) discard;
	float ahead = -(viewMatrix * vec4(surface, 1.0)).z;
	gl_FragDepth = (depthTerms.y / ahead - depthTerms.x) * 0.5 + 0.5 - 1e-5;
	float ripple = noise(vec2(surface.x * 5.0, (surface.z - flowSeconds * 2.2) * 1.6));
	float mirrorShare = 0.12 + 0.5 * smoothstep(0.25, 0.8, ripple);
`;

/** The same lamps upside down, seen only through the surface of the water. */
export function mirrored(material: THREE.ShaderMaterial, water: StageWater): THREE.ShaderMaterial {
	const { vertexShader, fragmentShader } = material;
	const vertexEnd = vertexShader.lastIndexOf('}');
	material.vertexShader = `varying vec2 depthTerms;\n${vertexShader.slice(0, vertexEnd)}${mirroredVertexEnd}`;
	const declarations = `varying vec2 depthTerms;\nuniform vec3 water;\nuniform float flowSeconds;\n${noiseShader}`;
	material.fragmentShader =
		declarations +
		fragmentShader
			.replace('void main() {', `void main() {${mirroredFragmentStart}`)
			.replace(lampEnd, `gl_FragColor.rgb *= mirrorShare;${lampEnd}`);
	material.uniforms.water = {
		value: new THREE.Vector3(water.halfWidth, water.from, water.to)
	};
	return material;
}
