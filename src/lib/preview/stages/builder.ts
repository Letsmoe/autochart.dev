/** Puts a stage together from meshes whose colours follow the lights. */
import * as THREE from 'three';
import type { Rgb } from '../lights/rgb';
import type { StageLights } from '../lights/stageLights';
import { disposeObject, softSpotTexture } from '../models/look';
import type { StageModel } from './stageModel';
import { nameStagePart } from './stageParts';

export type LightSource = (lights: StageLights) => Rgb;

/** The basic event types of the classic stages' light groups. */
export const lightTypes = { back: 0, rings: 1, leftLasers: 2, rightLasers: 3, centre: 4 };

export const centreLight: LightSource = (lights) => lights.event(lightTypes.centre);

export const lampGlow = 1.6;
/** How much of a tube's thickness its white middle takes. */
const coreShare = 0.45;

export function setGlow(color: THREE.Color, rgb: Rgb, factor = lampGlow): void {
	color.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace).multiplyScalar(factor);
}

export function glowingMaterial(opacity = 1): THREE.MeshBasicMaterial {
	return new THREE.MeshBasicMaterial({
		color: 0,
		fog: false,
		transparent: true,
		opacity,
		blending: THREE.AdditiveBlending,
		depthWrite: false
	});
}

/** The middle of a lit tube, which is so bright that it looks white. */
export function coreMaterial(): THREE.MeshBasicMaterial {
	const material = glowingMaterial();
	material.userData.isCore = true;
	return material;
}

export function setCoreGlow(color: THREE.Color, rgb: Rgb): void {
	color.setScalar(Math.max(...rgb));
}

interface LitMaterial {
	material: THREE.MeshBasicMaterial | THREE.SpriteMaterial;
	source: LightSource;
	factor: number;
}

export class StageBuilder {
	readonly object = new THREE.Group();
	readonly airLight = new THREE.Color(0);
	readonly metal = new THREE.MeshStandardMaterial({
		color: 0x141722,
		metalness: 0.6,
		roughness: 0.45
	});
	private lit: LitMaterial[] = [];
	private shared = new Map<LightSource, Map<string, THREE.MeshBasicMaterial>>();
	private cores = new Map<LightSource, THREE.MeshBasicMaterial>();
	private animations: ((lights: StageLights) => void)[] = [];
	private airSources: { source: LightSource; share: number }[] = [];

	/**
	 * A material in the colour of a light; black, which adds nothing, while it is off. Materials are shared by
	 * the identity of `source`, so pass the same function for the same light.
	 */
	light(source: LightSource, opacity = 1, factor = lampGlow): THREE.MeshBasicMaterial {
		let materials = this.shared.get(source);
		if (materials === undefined) {
			materials = new Map();
			this.shared.set(source, materials);
		}
		const key = `${opacity}/${factor}`;
		let material = materials.get(key);
		if (material === undefined) {
			material = glowingMaterial(opacity);
			materials.set(key, material);
			this.lit.push({ material, source, factor });
		}
		return material;
	}

	private core(source: LightSource): THREE.MeshBasicMaterial {
		let material = this.cores.get(source);
		if (material === undefined) {
			material = coreMaterial();
			this.cores.set(source, material);
		}
		return material;
	}

	/** A coloured tube with a white-hot middle; its longest side is its length. */
	tube(
		size: [number, number, number],
		source: LightSource,
		position: [number, number, number],
		parent: THREE.Object3D = this.object
	): void {
		const length = Math.max(...size);
		const inner = size.map((side) => {
			if (side === length) {
				return side;
			}
			return side * coreShare;
		}) as [number, number, number];
		this.box(size, this.light(source), position, parent);
		this.box(inner, this.core(source), position, parent);
	}

	mesh(
		geometry: THREE.BufferGeometry,
		material: THREE.Material,
		x = 0,
		y = 0,
		z = 0,
		parent: THREE.Object3D = this.object
	): THREE.Mesh {
		const mesh = new THREE.Mesh(geometry, material);
		mesh.position.set(x, y, z);
		parent.add(mesh);
		return mesh;
	}

	box(
		size: [number, number, number],
		material: THREE.Material,
		position: [number, number, number],
		parent: THREE.Object3D = this.object
	): THREE.Mesh {
		return this.mesh(new THREE.BoxGeometry(...size), material, ...position, parent);
	}

	group(x = 0, y = 0, z = 0, parent: THREE.Object3D = this.object): THREE.Group {
		const group = new THREE.Group();
		group.position.set(x, y, z);
		parent.add(group);
		return group;
	}

	/** A soft cloud of one light's colour. */
	haze(
		source: LightSource,
		size: number,
		position: [number, number, number],
		strength = 0.1
	): THREE.Sprite {
		const material = new THREE.SpriteMaterial({
			map: softSpotTexture(),
			color: 0,
			fog: false,
			transparent: true,
			blending: THREE.AdditiveBlending,
			depthWrite: false
		});
		this.lit.push({ material, source, factor: strength });
		const sprite = new THREE.Sprite(material);
		sprite.scale.setScalar(size);
		sprite.position.set(...position);
		this.object.add(sprite);
		return sprite;
	}

	/** Colours the air by a light. */
	air(source: LightSource, share: number): void {
		this.airSources.push({ source, share });
	}

	animate(animation: (lights: StageLights) => void): void {
		this.animations.push(animation);
	}

	build(): StageModel {
		const addition = new THREE.Color();
		nameStagePart(this.object, 'Environment');
		return {
			object: this.object,
			airLight: this.airLight,
			pose: (lights) => {
				for (const { material, source, factor } of this.lit) {
					setGlow(material.color, source(lights), factor);
				}
				this.cores.forEach((material, source) => setCoreGlow(material.color, source(lights)));
				this.airLight.set(0);
				for (const { source, share } of this.airSources) {
					setGlow(addition, source(lights), share);
					this.airLight.add(addition);
				}
				this.animations.forEach((animation) => animation(lights));
			},
			dispose: () => disposeObject(this.object)
		};
	}
}
