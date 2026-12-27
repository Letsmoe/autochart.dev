/**
 * Draws the scene in air that takes on the colour of the lights near it: the lights are drawn small and
 * blurred widely, and whatever is far away fades into that picture instead of into one colour.
 */
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { airDensity, frontLayer } from './models/look';

/** Lights that colour the air. */
export const lightLayer = 1;
/** The white cores of lights, which would wash the air's colour out. */
export const coreLayer = 2;

/** 1 while the lights are drawn that colour the air, so that materials can shine more or less there. */
export const hazeShare = { value: 0 };

/** How thick the air is, compared with the site's own. */
export const airShare = { value: 1 };
/** A fog this dense in the game, or denser, is drawn as the site's own air, so that notes stay in sight. */
const usualFogDensity = 0.0005;

/** `density` is what a light show says; undefined if it says nothing. */
export function thinAir(density: number | undefined): void {
	airShare.value = 1;
	if (density !== undefined) {
		airShare.value = Math.min(1, Math.max(0, density / usualFogDensity));
	}
}

/** How strongly the editor's work light shines on stages, whose materials know no lamps but their own. */
export const workLightShare = { value: 0 };

const hazeSize = { width: 256, height: 144 };
/** Steps between the blur's samples, in pixels of the small picture. */
const blurSteps = [1, 2.5, 5];
const hazeStrength = 2.6;
/** Keeps notes in sight however many lights a level piles up. */
const brightestAir = 0.75;

const copyVertex = /* glsl */ `
	varying vec2 place;
	void main() {
		place = uv;
		gl_Position = vec4(position.xy, 0.0, 1.0);
	}
`;

// One direction of a separable blur: 13 samples in a bell curve whose weights add up to 1.
const blurFragment = /* glsl */ `
	uniform sampler2D source;
	uniform vec2 offset;
	varying vec2 place;
	void main() {
		vec4 sum = texture2D(source, place) * 0.1329;
		sum += (texture2D(source, place + offset) + texture2D(source, place - offset)) * 0.1259;
		sum += (texture2D(source, place + offset * 2.0) + texture2D(source, place - offset * 2.0)) * 0.1069;
		sum += (texture2D(source, place + offset * 3.0) + texture2D(source, place - offset * 3.0)) * 0.0813;
		sum += (texture2D(source, place + offset * 4.0) + texture2D(source, place - offset * 4.0)) * 0.0554;
		sum += (texture2D(source, place + offset * 5.0) + texture2D(source, place - offset * 5.0)) * 0.0338;
		sum += (texture2D(source, place + offset * 6.0) + texture2D(source, place - offset * 6.0)) * 0.0302;
		gl_FragColor = vec4(sum.rgb, 1.0);
	}
`;

// `distanceOf` turns a perspective depth back into metres. The air thickens with the square of the distance,
// and dividing the light by its strongest part keeps bright air from clipping while it keeps its hue.
const airFragment = /* glsl */ `
	uniform sampler2D solid;
	uniform sampler2D solidDepth;
	uniform sampler2D haze;
	uniform vec3 night;
	uniform float near;
	uniform float far;
	uniform float airShare;
	varying vec2 place;

	float distanceOf(float depth) {
		float clip = depth * 2.0 - 1.0;
		return 2.0 * near * far / (far + near - clip * (far - near));
	}

	/** Breaks up the bands that slow gradients show in the dark. */
	float grain(vec2 pixel) {
		return fract(sin(dot(pixel, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
	}

	void main() {
		float depth = texture2D(solidDepth, place).r;
		float thickness = distanceOf(depth) * airShare * ${airDensity.toFixed(4)};
		float share = 1.0 - exp(-thickness * thickness);
		// Where nothing is, there is only air
		if (depth == 1.0) share = 1.0;
		vec4 behind = texture2D(solid, place);
		// Parts of a stage tell by an alpha above 1 how much of them the stage's own fog leaves
		if (behind.a > 1.0) share = 2.0 - min(behind.a, 2.0);
		vec3 lit = texture2D(haze, place).rgb * ${hazeStrength.toFixed(2)};
		float strongest = max(lit.r, max(lit.g, lit.b));
		vec3 air = night + lit / max(1.0 + 0.35 * strongest, strongest / ${brightestAir.toFixed(2)});
		vec3 color = mix(behind.rgb, air, share);
		gl_FragColor = vec4(max(color + grain(gl_FragCoord.xy) / 300.0, 0.0), 1.0);
		gl_FragDepth = depth;
	}
`;

function smallTarget(samples: number): THREE.WebGLRenderTarget {
	return new THREE.WebGLRenderTarget(hazeSize.width, hazeSize.height, {
		type: THREE.HalfFloatType,
		depthBuffer: false,
		samples
	});
}

function fullScreenMaterial(
	fragmentShader: string,
	uniforms: Record<string, THREE.IUniform>
): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({ vertexShader: copyVertex, fragmentShader, uniforms });
}

/** Sorts a stage's glowing parts into the layers the pass draws apart. */
export function layerLights(stage: THREE.Object3D): void {
	stage.traverse((child) => {
		const { material } = child as Partial<THREE.Mesh>;
		if (material === undefined || Array.isArray(material)) {
			return;
		}
		if (material.blending !== THREE.AdditiveBlending) {
			return;
		}
		child.layers.set(lightLayer);
		if (material.userData.isCore === true) {
			child.layers.set(coreLayer);
		}
	});
}

export class LightHazePass extends Pass {
	private solid: THREE.WebGLRenderTarget;
	private lights = smallTarget(4);
	private blurred = [smallTarget(0), smallTarget(0)];
	private blurOffset = new THREE.Vector2();
	private blur = fullScreenMaterial(blurFragment, {
		source: { value: null },
		offset: { value: this.blurOffset }
	});
	private air = fullScreenMaterial(airFragment, {
		solid: { value: null },
		solidDepth: { value: null },
		haze: { value: null },
		night: { value: new THREE.Color() },
		near: { value: 0.1 },
		far: { value: 100 },
		airShare
	});
	private blurQuad = new FullScreenQuad(this.blur);
	private airQuad = new FullScreenQuad(this.air);

	constructor(
		private scene: THREE.Scene,
		private camera: THREE.PerspectiveCamera,
		samples: number
	) {
		super();
		this.needsSwap = false;
		this.solid = new THREE.WebGLRenderTarget(1, 1, {
			type: THREE.HalfFloatType,
			depthTexture: new THREE.DepthTexture(1, 1),
			samples
		});
		this.air.depthFunc = THREE.AlwaysDepth;
	}

	/** The colour of air that no light reaches. */
	set night(color: THREE.ColorRepresentation) {
		(this.air.uniforms.night.value as THREE.Color).set(color);
	}

	override setSize(width: number, height: number): void {
		this.solid.setSize(width, height);
	}

	override render(
		renderer: THREE.WebGLRenderer,
		_writeBuffer: THREE.WebGLRenderTarget,
		readBuffer: THREE.WebGLRenderTarget
	): void {
		const { background, fog } = this.scene;
		const { mask } = this.camera.layers;
		const { autoClear } = renderer;
		this.scene.background = null;
		this.scene.fog = null;
		renderer.autoClear = true;

		this.camera.layers.set(0);
		renderer.setRenderTarget(this.solid);
		renderer.render(this.scene, this.camera);
		this.camera.layers.set(lightLayer);
		renderer.setRenderTarget(this.lights);
		hazeShare.value = 1;
		renderer.render(this.scene, this.camera);
		hazeShare.value = 0;
		this.blurLights(renderer);
		this.fillAir(renderer, readBuffer);

		renderer.autoClear = false;
		this.camera.layers.enable(coreLayer);
		this.camera.layers.enable(frontLayer);
		renderer.render(this.scene, this.camera);

		renderer.autoClear = autoClear;
		this.camera.layers.mask = mask;
		this.scene.background = background;
		this.scene.fog = fog;
	}

	override dispose(): void {
		this.solid.depthTexture?.dispose();
		[this.solid, this.lights, ...this.blurred].forEach((target) => target.dispose());
		this.blur.dispose();
		this.air.dispose();
		this.blurQuad.dispose();
		this.airQuad.dispose();
	}

	private blurLights(renderer: THREE.WebGLRenderer): void {
		const [across, down] = this.blurred;
		let source = this.lights;
		for (const step of blurSteps) {
			this.blurOnce(renderer, source, across, step / hazeSize.width, 0);
			this.blurOnce(renderer, across, down, 0, step / hazeSize.height);
			source = down;
		}
	}

	private blurOnce(
		renderer: THREE.WebGLRenderer,
		source: THREE.WebGLRenderTarget,
		target: THREE.WebGLRenderTarget,
		offsetX: number,
		offsetY: number
	): void {
		this.blur.uniforms.source.value = source.texture;
		this.blurOffset.set(offsetX, offsetY);
		renderer.setRenderTarget(target);
		this.blurQuad.render(renderer);
	}

	/** Also hands the depth on, so that the lights drawn next stay behind what hides them. */
	private fillAir(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): void {
		const { uniforms } = this.air;
		uniforms.solid.value = this.solid.texture;
		uniforms.solidDepth.value = this.solid.depthTexture;
		uniforms.haze.value = this.blurred[1].texture;
		uniforms.near.value = this.camera.near;
		uniforms.far.value = this.camera.far;
		renderer.setRenderTarget(target);
		this.airQuad.render(renderer);
	}
}
