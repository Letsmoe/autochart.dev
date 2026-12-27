/** Turns the materials of a .glb file into the few properties a model has here. Uploads are untrusted. */
import { isObject, numberOr, type JsonObject } from '#lib/level/json.ts';
import { SaberError, saberLimits, type SaberPart, type SaberRole } from '../model';
import { readPng, writePng } from '../png';
import { entryOf, wholeNumber, type Accessors } from './accessors';
import { listOf, type Glb } from './container';

export type PartLook = Omit<SaberPart, 'firstIndex' | 'indexCount'>;

const mostMaterials = 64;
const darkest = 0.02;
/** Blender adds a number to a name that is already taken. */
const roleNames: { pattern: RegExp; role: SaberRole }[] = [
	{ pattern: /^(Saber|Shape)Color(\.\d+)?$/i, role: 'lit' },
	{ pattern: /^(Saber|Shape)Glow(\.\d+)?$/i, role: 'glow' },
	{ pattern: /^OtherColor(\.\d+)?$/i, role: 'other' }
];

function objectOf(value: unknown): JsonObject {
	if (!isObject(value)) {
		return {};
	}
	return value;
}

function clamped(value: number, maximum: number): number {
	return Math.min(maximum, Math.max(0, value));
}

/** Of a linear colour, as glTF has them. */
function factorsOf(value: unknown, fallback: number): number[] {
	if (!Array.isArray(value)) {
		return Array<number>(3).fill(fallback);
	}
	return [0, 1, 2].map((channel) => clamped(numberOr(value[channel], fallback), 1));
}

function screenValue(linear: number): number {
	let share = linear * 12.92;
	if (linear > 0.0031308) {
		share = 1.055 * linear ** (1 / 2.4) - 0.055;
	}
	return Math.round(share * 255);
}

function roleOf(name: unknown): SaberRole {
	const found = roleNames.find(({ pattern }) => typeof name === 'string' && pattern.test(name));
	if (found === undefined) {
		return 'own';
	}
	return found.role;
}

/** How brightly the material shines, unless a picture says where. */
function glowOf(material: JsonObject): number {
	if (material.emissiveTexture !== undefined) {
		return 0;
	}
	const { emissiveStrength } = objectOf(
		objectOf(material.extensions).KHR_materials_emissive_strength
	);
	const strength = numberOr(emissiveStrength, 1);
	return clamped(Math.max(...factorsOf(material.emissiveFactor, 0)) * strength, saberLimits.glow);
}

export class MaterialReader {
	/** The pictures in use, written anew. */
	readonly textures: Uint8Array[] = [];
	private readonly textureOfImage = new Map<number, number>();
	private readonly materials: JsonObject[];

	constructor(
		private readonly glb: Glb,
		private readonly accessors: Accessors
	) {
		this.materials = listOf(glb.json, 'materials', mostMaterials);
	}

	/** Without an index, the look of what has no material. */
	read(index: unknown): PartLook {
		let material: JsonObject = {};
		if (index !== undefined) {
			material = entryOf(this.materials, index);
		}
		const surface = objectOf(material.pbrMetallicRoughness);
		const glow = glowOf(material);
		let color = factorsOf(surface.baseColorFactor, 1);
		if (glow > 0 && Math.max(...color) <= darkest) {
			color = factorsOf(material.emissiveFactor, 0);
		}
		return {
			role: roleOf(material.name),
			texture: this.textureFor(surface.baseColorTexture),
			color: color.map(screenValue) as PartLook['color'],
			metalness: clamped(numberOr(surface.metallicFactor, 1), 1),
			roughness: clamped(numberOr(surface.roughnessFactor, 1), 1),
			glow
		};
	}

	private textureFor(reference: unknown): number | undefined {
		if (!isObject(reference)) {
			return undefined;
		}
		if (wholeNumber(reference.texCoord, 0) !== 0) {
			throw new SaberError('Textures have to use the first UV map.');
		}
		const texture = entryOf(listOf(this.glb.json, 'textures', mostMaterials), reference.index);
		const image = wholeNumber(texture.source);
		const known = this.textureOfImage.get(image);
		if (known !== undefined) {
			return known;
		}
		if (this.textures.length === saberLimits.textures) {
			throw new SaberError(`A model may have up to ${saberLimits.textures} textures.`);
		}
		this.textures.push(this.rewrittenImage(image));
		this.textureOfImage.set(image, this.textures.length - 1);
		return this.textures.length - 1;
	}

	private rewrittenImage(index: number): Uint8Array {
		const image = entryOf(listOf(this.glb.json, 'images', mostMaterials), index);
		const bytes = this.accessors.bytesOf(image.bufferView);
		return writePng(readPng(bytes, saberLimits.textureSide));
	}
}
