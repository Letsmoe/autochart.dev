/** The dark room with one lamp in which pages show a single model. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { SaberMesh } from '#lib/sabers/model.ts';
import { bloom, darkness, disposeObject } from './models/look';

/** Of the two hands, or of the first and second channel of a shape. */
export interface SaberColors {
	left: string;
	right: string;
}

/** What shows a model for `ModelViewer.svelte`. */
export interface ModelStudio {
	/** `onload` is told once textures can be seen that were still missing. */
	show(mesh: SaberMesh, colors: SaberColors, onload: () => void): void;
	setColors(colors: SaberColors): void;
	resize(width: number, height: number): void;
	/** Shows the model turned to the side and tilted towards the viewer, in radians. */
	render(turn: number, tilt: number): void;
	dispose(): void;
}

const fieldOfView = 28;
/** Lower than in levels: nothing else is in the picture, and dark colours shall glow as well as light ones. */
const bloomThreshold = 0.35;
/** The width of a picture, compared to its height, below which the camera moves back. */
const narrow = 1.45;
const mostPixels = 2;

export class StudioRoom {
	/** What is on it turns with it. */
	readonly table = new THREE.Group();
	readonly camera = new THREE.PerspectiveCamera(fieldOfView, 1, 0.1, 20);
	private readonly renderer: THREE.WebGLRenderer;
	private readonly composer: EffectComposer;
	private readonly scene = new THREE.Scene();
	private readonly surroundings: THREE.Texture;
	private distance = 1;

	constructor(
		readonly canvas: HTMLCanvasElement,
		background = darkness
	) {
		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
		this.renderer.toneMapping = THREE.NeutralToneMapping;
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mostPixels));
		const generator = new THREE.PMREMGenerator(this.renderer);
		this.surroundings = generator.fromScene(new RoomEnvironment(), 0.04).texture;
		generator.dispose();
		this.scene.background = new THREE.Color(background);
		this.scene.environment = this.surroundings;
		this.scene.environmentIntensity = 0.7;
		const key = new THREE.DirectionalLight(0xffffff, 1.8);
		key.position.set(1, 2, 3);
		this.scene.add(key, this.table);
		const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
		this.composer = new EffectComposer(this.renderer, target);
		this.composer.addPass(new RenderPass(this.scene, this.camera));
		const size = new THREE.Vector2(1, 1);
		this.composer.addPass(new UnrealBloomPass(size, bloom.strength, bloom.radius, bloomThreshold));
		this.composer.addPass(new OutputPass());
	}

	/** Metres from the camera to the middle of the table. */
	stepBack(distance: number): void {
		this.distance = distance;
		this.camera.near = distance / 100;
		this.camera.far = distance * 10;
		this.placeCamera();
	}

	resize(width: number, height: number): void {
		if (width === 0 || height === 0) {
			return;
		}
		this.renderer.setSize(width, height, false);
		this.composer.setPixelRatio(this.renderer.getPixelRatio());
		this.composer.setSize(width, height);
		this.camera.aspect = width / height;
		this.placeCamera();
	}

	render(turn: number, tilt: number): void {
		this.table.rotation.set(tilt, turn, 0);
		this.composer.render();
	}

	dispose(): void {
		disposeObject(this.scene);
		this.surroundings.dispose();
		this.composer.dispose();
		this.renderer.dispose();
		this.renderer.forceContextLoss();
	}

	private placeCamera(): void {
		this.camera.position.z = this.distance * Math.max(1, narrow / this.camera.aspect);
		this.camera.updateProjectionMatrix();
	}
}
