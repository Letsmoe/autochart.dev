/** Sabers made up for tests, as the .glb files a modelling program exports. */
import { strToU8 } from 'fflate';
import { tinyPng } from './levelFixture';

type Json = Record<string, unknown>;

export interface GlbOptions {
	/** Changes the description before it is written. */
	change?: (json: Json) => void;
	/** Of the blade, in metres. */
	height?: number;
	/** The name of the blade's material. */
	material?: string;
	/** Put into the file as its picture. */
	picture?: Uint8Array;
}

function padded(bytes: Uint8Array, filler: number): Uint8Array {
	const result = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(filler);
	result.set(bytes);
	return result;
}

/** The container around a description and its bytes. */
export function packGlb(json: string, binary: Uint8Array): Uint8Array {
	const description = padded(strToU8(json), 0x20);
	const content = padded(binary, 0);
	const bytes = new Uint8Array(28 + description.length + content.length);
	const view = new DataView(bytes.buffer);
	const header = [0x46546c67, 2, bytes.length, description.length, 0x4e4f534a];
	header.forEach((value, index) => view.setUint32(index * 4, value, true));
	bytes.set(description, 20);
	view.setUint32(20 + description.length, content.length, true);
	view.setUint32(24 + description.length, 0x004e4942, true);
	bytes.set(content, 28 + description.length);
	return bytes;
}

/** A blade of four sides with a dark handle below it, textured with a 2 × 2 picture. */
export function createGlb(options: GlbOptions = {}): Uint8Array {
	const { height = 1, material = 'SaberColor', picture = tinyPng() } = options;
	const corners = [
		...[-0.01, 0, 0.01, 0.01, 0, 0.01, 0.01, 0, -0.01, -0.01, 0, -0.01],
		...[-0.01, height, 0.01, 0.01, height, 0.01, 0.01, height, -0.01, -0.01, height, -0.01]
	];
	const sides = [0, 1, 2, 3].flatMap((side) => {
		const next = (side + 1) % 4;
		return [side, next, next + 4, side, next + 4, side + 4];
	});
	const positions = new Uint8Array(new Float32Array(corners).buffer);
	const indices = new Uint8Array(new Uint16Array(sides).buffer);
	const pictureStart = positions.length + indices.length;
	const binary = new Uint8Array(pictureStart + picture.length);
	binary.set(positions);
	binary.set(indices, positions.length);
	binary.set(picture, pictureStart);
	const json: Json = {
		asset: { version: '2.0', generator: 'a program on the PC of a person' },
		scene: 0,
		scenes: [{ nodes: [0, 1] }],
		nodes: [
			{ name: 'Blade', mesh: 0 },
			{ name: 'Handle', mesh: 1, translation: [0, -0.2, 0], scale: [1.5, 0.2 / height, 1.5] }
		],
		meshes: [
			{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] },
			{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 1 }] }
		],
		materials: [
			{ name: material },
			{
				name: 'Leather',
				pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0.25 }
			}
		],
		textures: [{ source: 0 }],
		images: [{ bufferView: 2, mimeType: 'image/png' }],
		accessors: [
			{ bufferView: 0, componentType: 5126, count: 8, type: 'VEC3' },
			{ bufferView: 1, componentType: 5123, count: sides.length, type: 'SCALAR' }
		],
		bufferViews: [
			{ buffer: 0, byteOffset: 0, byteLength: positions.length },
			{ buffer: 0, byteOffset: positions.length, byteLength: indices.length },
			{ buffer: 0, byteOffset: pictureStart, byteLength: picture.length }
		],
		buffers: [{ byteLength: binary.length }]
	};
	options.change?.(json);
	return packGlb(JSON.stringify(json), binary);
}
