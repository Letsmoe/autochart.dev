import { zlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createGlb, packGlb, type GlbOptions } from '../../../tests/support/saberFixture';
import { tinyPng } from '../../../tests/support/levelFixture';
import { ownSaberMesh } from './designs';
import { readSaber, writeSaber } from './format';
import { assertFitsHand } from './glb/fit';
import { readGlb } from './glb/readGlb';
import { SaberError, saberLimits } from './model';
import { ownSabers } from './ownSabers';
import { readPng, writePng } from './png';

type Entries = Record<string, unknown>[];
type Json = Record<string, Entries>;

function changed(change: (json: Json) => void): GlbOptions {
	return { change: change as GlbOptions['change'] };
}

function problemOf(options: GlbOptions): string {
	try {
		readGlb(createGlb(options));
	} catch (failure) {
		expect(failure).toBeInstanceOf(SaberError);
		return (failure as Error).message;
	}
	return 'none';
}

describe('own sabers', () => {
	it.each(ownSabers.map(({ id }) => id))('%s fits the hand and stays small', (id) => {
		const mesh = ownSaberMesh(id);
		assertFitsHand(mesh);
		expect(mesh.indices.length / 3).toBeLessThan(12_000);
		expect(mesh.parts.some(({ role }) => role === 'glow')).toBe(true);
		const bytes = writeSaber(mesh);
		expect(writeSaber(readSaber(bytes))).toEqual(bytes);
	});
});

describe('saber files', () => {
	const bytes = writeSaber(readGlb(createGlb()));

	it('refuse what is cut off, longer or not a saber', () => {
		for (const length of [0, 3, 31, 40, bytes.length - 1]) {
			expect(() => readSaber(bytes.slice(0, length))).toThrow(SaberError);
		}
		expect(() => readSaber(new Uint8Array([...bytes, 0]))).toThrow(SaberError);
	});

	it('never read or write beyond what they hold, whatever byte is changed', () => {
		for (let position = 0; position < 200; position++) {
			const damaged = bytes.slice();
			damaged[position] ^= 0xff;
			try {
				const mesh = readSaber(damaged);
				const corners = mesh.positions.length / 3;
				expect(mesh.indices.every((index) => index < corners)).toBe(true);
			} catch (failure) {
				expect(failure).toBeInstanceOf(SaberError);
			}
		}
	});
});

describe('shapes for light shows', () => {
	const shape = (options: GlbOptions) => readGlb(createGlb(options), 'shape');

	it.each([
		['ShapeColor', 'lit'],
		['ShapeGlow.001', 'glow'],
		['OtherColor', 'other'],
		['Wood', 'own']
	])('know the material “%s”', (material, role) => {
		expect(shape({ material }).parts[0].role).toBe(role);
	});

	it('may be larger than a saber, up to 100 m from the origin', () => {
		expect(Math.max(...shape({ height: 99 }).positions)).toBeCloseTo(99);
		expect(() => shape({ height: 101 })).toThrow('100 m');
	});

	it('have files that are not taken for sabers, and the other way around', () => {
		const mesh = readGlb(createGlb());
		expect(new TextDecoder().decode(writeSaber(mesh, 'shape').slice(0, 4))).toBe('ACSM');
		expect(() => readSaber(writeSaber(mesh, 'shape'), 'saber')).toThrow(SaberError);
		expect(() => readSaber(writeSaber(mesh, 'saber'), 'shape')).toThrow(SaberError);
	});
});

describe('uploaded sabers', () => {
	it('keep shape, roles, colours and textures', () => {
		const mesh = readGlb(createGlb());
		expect(mesh.indices).toHaveLength(48);
		expect(mesh.parts).toMatchObject([
			{ role: 'lit', texture: undefined, firstIndex: 0, indexCount: 24 },
			{ role: 'own', texture: 0, metalness: 0.25, firstIndex: 24, indexCount: 24 }
		]);
		expect(Math.min(...mesh.positions)).toBeCloseTo(-0.2);
		expect(Math.max(...mesh.positions)).toBeCloseTo(1);
		expect(readPng(mesh.textures[0], 16)).toEqual(readPng(tinyPng(), 16));
	});

	it('leave behind what does not belong to a saber', () => {
		const secret = 'private note';
		const options = changed((json) => {
			json.nodes[0].extras = { script: secret };
			json.nodes[0].name = secret;
			Object.assign(json, { extensionsUsed: [secret], animations: [{ name: secret }] });
		});
		const written = new TextDecoder('latin1').decode(writeSaber(readGlb(createGlb(options))));
		expect(written).not.toContain(secret);
		expect(written).not.toContain('person');
	});

	it.each([
		['SaberColor.001', 'lit'],
		['saberglow', 'glow'],
		['SaberGlow.12', 'glow']
	])('know the material “%s”', (material, role) => {
		expect(readGlb(createGlb({ material })).parts[0].role).toBe(role);
	});

	it('point the normals outwards, also of mirrored parts', () => {
		const mesh = readGlb(createGlb(changed((json) => (json.nodes[0].scale = [-1, 1, 1]))));
		for (let corner = 0; corner < 8; corner++) {
			const [x, z] = [mesh.positions[corner * 3], mesh.positions[corner * 3 + 2]];
			const outwards = x * mesh.normals[corner * 3] + z * mesh.normals[corner * 3 + 2];
			expect(outwards).toBeGreaterThan(0);
		}
	});

	it('say what is wrong with the size and the materials', () => {
		expect(problemOf({ material: 'Blue' })).toContain('SaberColor');
		expect(problemOf({ height: 100 })).toContain('100.00 m');
		expect(problemOf({ height: 0.1 })).toContain('point up');
		expect(problemOf(changed((json) => (json.nodes[0].translation = [2, 0, 0])))).toContain(
			'to the side'
		);
		expect(problemOf({ picture: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]) })).toContain('PNG');
	});
});

describe('hostile .glb files', () => {
	const hostile: [string, (json: Json) => void][] = [
		['a file of its own as buffer', (json) => (json.buffers[0].uri = 'https://example.org/a.bin')],
		['a picture from elsewhere', (json) => (json.images[0].uri = 'file:///etc/passwd')],
		['a required extension', (json) => Object.assign(json, { extensionsRequired: ['KHR_draco'] })],
		['a node below itself', (json) => (json.nodes[0].children = [0])],
		['a node met twice', (json) => (json.scenes[0].nodes = [0, 0])],
		['a missing node', (json) => (json.scenes[0].nodes = [7])],
		['a negative index', (json) => (json.scenes[0].nodes = [-1])],
		['a list that is none', (json) => Object.assign(json, { nodes: { length: 5 } })],
		['too many nodes', (json) => (json.nodes = Array<Entries[0]>(5000).fill({}))],
		['more corners than bytes', (json) => (json.accessors[0].count = 9000)],
		['a huge count', (json) => (json.accessors[1].count = 3e9)],
		['a count that is no number', (json) => (json.accessors[0].count = '8')],
		['an offset beyond the end', (json) => (json.bufferViews[0].byteOffset = 1e9)],
		['no step from corner to corner', (json) => (json.bufferViews[0].byteStride = 0)],
		['indices without corners', (json) => (json.accessors[1].bufferView = 0)],
		['positions as whole numbers', (json) => (json.accessors[0].componentType = 5125)],
		['sparse numbers', (json) => (json.accessors[0].sparse = {})],
		['numbers that are none', (json) => (json.nodes[0].translation = [0, null, 0])],
		['a scale beyond all bounds', (json) => (json.nodes[0].scale = [1, 1e308, 1])],
		['no rotation', (json) => (json.nodes[0].rotation = [0, 0, 0, 0])],
		['bones', (json) => (json.nodes[0].skin = 0)],
		['loose lines', (json) => ((json.meshes[0].primitives as Entries)[0].mode = 1)],
		['a missing picture', (json) => (json.textures[0].source = 4)]
	];

	it.each(hostile)('are refused with %s', (_name, change) => {
		expect(problemOf(changed(change))).not.toBe('none');
	});

	it('are refused if few bytes are drawn many times', () => {
		const many = changed((json) => {
			const [primitive] = json.meshes[0].primitives as Entries;
			json.meshes[0].primitives = Array<Entries[0]>(150).fill(primitive);
			json.nodes = Array.from({ length: 200 }, () => ({ mesh: 0 }));
			json.scenes[0].nodes = json.nodes.map((_, index) => index);
		});
		expect(problemOf(many)).toContain('too many objects');
	});

	it('are refused if damaged anywhere in the container', () => {
		const glb = createGlb();
		for (const length of [0, 11, 12, 19, 30, glb.length - 8]) {
			expect(() => readGlb(glb.slice(0, length))).toThrow(SaberError);
		}
		for (const json of ['', 'null', '[]', '{', '['.repeat(100_000)]) {
			expect(() => readGlb(packGlb(json, new Uint8Array(4)))).toThrow(SaberError);
		}
		expect(() => readGlb(new Uint8Array(saberLimits.uploadBytes + 1))).toThrow('MB');
	});
});

describe('textures', () => {
	function chunk(type: string, data: Uint8Array): number[] {
		const { length } = data;
		const size = [length >>> 24, (length >> 16) & 255, (length >> 8) & 255, length & 255];
		return [...size, ...new TextEncoder().encode(type), ...data, 0, 0, 0, 0];
	}

	function pngOf(header: number[], ...others: [string, Uint8Array][]): Uint8Array {
		const chunks = others.flatMap(([type, data]) => chunk(type, data));
		const start = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
		return new Uint8Array([...start, ...chunk('IHDR', new Uint8Array(header)), ...chunks]);
	}

	it('survive being written and read', () => {
		const pixels = Uint8Array.from({ length: 5 * 7 * 3 }, (_, index) => (index * 37) % 256);
		const picture = { width: 5, height: 7, pixels };
		expect(readPng(writePng(picture), 16)).toEqual(picture);
	});

	it('are read with every filter', () => {
		const lines = [
			...[0, 10, 20, 30, 40, 50, 60],
			...[1, 5, 5, 5, 5, 5, 5],
			...[2, 1, 1, 1, 1, 1, 1],
			...[3, 2, 2, 2, 2, 2, 2],
			...[4, 3, 3, 3, 3, 3, 3]
		];
		const png = pngOf(
			[0, 0, 0, 2, 0, 0, 0, 5, 8, 2, 0, 0, 0],
			['IDAT', zlibSync(new Uint8Array(lines))]
		);
		expect([...readPng(png, 8).pixels]).toEqual([
			...[10, 20, 30, 40, 50, 60],
			...[5, 5, 5, 10, 10, 10],
			...[6, 6, 6, 11, 11, 11],
			...[5, 5, 5, 10, 10, 10],
			...[8, 8, 8, 13, 13, 13]
		]);
	});

	it('may have a palette with fewer than eight bits', () => {
		const png = pngOf(
			[0, 0, 0, 3, 0, 0, 0, 1, 1, 3, 0, 0, 0],
			['PLTE', new Uint8Array([1, 2, 3, 200, 201, 202])],
			['IDAT', zlibSync(new Uint8Array([0, 0b10100000]))]
		);
		expect([...readPng(png, 8).pixels]).toEqual([200, 201, 202, 1, 2, 3, 200, 201, 202]);
	});

	it('that unpack to more than their size are given up early', () => {
		const bomb = zlibSync(new Uint8Array(60_000_000));
		const png = pngOf([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0], ['IDAT', bomb]);
		const start = performance.now();
		expect(() => readPng(png, 1024)).toThrow(SaberError);
		expect(performance.now() - start).toBeLessThan(500);
	});

	it('are refused if too large, damaged or of an unusual kind', () => {
		const data = ['IDAT', zlibSync(new Uint8Array(14))] as [string, Uint8Array];
		const refused = [
			pngOf([0, 0, 255, 255, 0, 0, 0, 1, 8, 2, 0, 0, 0], data),
			pngOf([0, 0, 0, 0, 0, 0, 0, 1, 8, 2, 0, 0, 0], data),
			pngOf([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 1], data),
			pngOf([0, 0, 0, 2, 0, 0, 0, 2, 8, 9, 0, 0, 0], data),
			pngOf([0, 0, 0, 2, 0, 0, 0, 2, 8, 3, 0, 0, 0], data),
			pngOf([0, 0, 0, 2, 0, 0, 0, 9, 8, 2, 0, 0, 0], data),
			pngOf([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0], ['IDAT', new Uint8Array(30).fill(7)]),
			pngOf([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0])
		];
		for (const png of refused) {
			expect(() => readPng(png, 1024)).toThrow(SaberError);
		}
	});
});
