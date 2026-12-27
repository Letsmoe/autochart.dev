import { zip } from '#lib/level/zip.ts';
import { describe, expect, it } from 'vitest';
import { black, type Rgb } from '../lights/rgb';
import type { StageLights } from '../lights/stageLights';
import { IdleMotions } from '../lights/stageMotions';
import { readStagePack } from './format';
import { packedStageModel } from './model';

const encoder = new TextEncoder();

/** A model of one triangle per named node. */
function glb(nodes: string[], extra: object = {}): Uint8Array {
	const positions = new Uint8Array(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
	const document = {
		asset: { version: '2.0' },
		scene: 0,
		scenes: [{ nodes: nodes.map((_, index) => index) }],
		nodes: nodes.map((name) => ({ name, mesh: 0 })),
		meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
		accessors: [
			{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }
		],
		bufferViews: [{ buffer: 0, byteLength: positions.length }],
		buffers: [{ byteLength: positions.length }],
		...extra
	};
	const text = JSON.stringify(document);
	const json = encoder.encode(text.padEnd(Math.ceil(text.length / 4) * 4));
	const model = new Uint8Array(28 + json.length + positions.length);
	const view = new DataView(model.buffer);
	[0x46546c67, 2, model.length, json.length, 0x4e4f534a].forEach((word, index) =>
		view.setUint32(index * 4, word, true)
	);
	model.set(json, 20);
	view.setUint32(20 + json.length, positions.length, true);
	view.setUint32(24 + json.length, 0x004e4942, true);
	model.set(positions, 28 + json.length);
	return model;
}

const motion = { turnDegrees: 90, twistDegrees: 5, turnRate: 4, moveRate: 5 };

function pack(model: Uint8Array, changes: object = {}, packChanges: object = {}): Uint8Array {
	const manifest = {
		format: 'autochart-stage-pack',
		version: 1,
		stages: [
			{
				environment: 'DefaultEnvironment',
				model: 'stage.glb',
				lamps: [{ node: 'event-1', event: 1 }],
				rings: [{ node: 'ring-0', index: 2, spacing: 8, closeSpacing: 3, farSpacing: 8, motion }],
				lasers: [{ node: 'laser-0', side: 'left', number: 0, axis: [0, 0, 1], factor: 2 }],
				...changes
			}
		],
		...packChanges
	};
	return zip(
		new Map([
			['pack.json', encoder.encode(JSON.stringify(manifest))],
			['stage.glb', model]
		])
	);
}

function lights(color: Rgb): StageLights {
	return {
		seconds: 1,
		motions: new IdleMotions({ seconds: 1 }, true),
		event: (type) => {
			if (type === 1) {
				return color;
			}
			return black;
		},
		color: () => black,
		ringAngle: () => 0,
		ringDistance: ({ near }) => near,
		laserAngle: () => 45,
		lamp: () => black,
		rotation: () => 0,
		translation: () => 0
	};
}

describe('stage packs', () => {
	it('lights the lamps and closes the rings of a packed stage', async () => {
		const { stages } = readStagePack(pack(glb(['event-1', 'ring-0', 'laser-0'])));
		const model = await packedStageModel(stages[0]);
		model.pose(lights([1, 0, 0]));

		const lamp = model.object.getObjectByName('event-1') as unknown as {
			material: { color: { r: number; g: number } };
		};
		expect(lamp.material.color.r).toBeGreaterThan(1);
		expect(lamp.material.color.g).toBe(0);
		expect(model.object.getObjectByName('ring-0')?.position.z).toBe(10);
		expect(model.object.getObjectByName('laser-0')?.rotation.z).toBeCloseTo(Math.PI / 2);
		model.dispose();
	});

	it('reads cut sounds, and refuses a pack that names missing ones', () => {
		const model = glb(['event-1']);
		const cutSounds = { beatSeconds: 0.2, short: ['stage.glb'], long: ['stage.glb'] };

		expect(readStagePack(pack(model)).cutSounds).toBeUndefined();
		expect(readStagePack(pack(model, {}, { cutSounds })).cutSounds?.short).toEqual([model]);
		const missing = { cutSounds: { ...cutSounds, long: ['other.wav'] } };
		expect(() => readStagePack(pack(model, {}, missing))).toThrow('not a stage pack');
	});

	it('refuses models that would fetch something', () => {
		const remote = glb(['event-1'], { images: [{ uri: 'https://example.com/a.png' }] });

		expect(() => readStagePack(pack(remote))).toThrow('not a stage pack');
	});

	it('refuses events the site does not know and other files', () => {
		const model = glb(['event-1']);

		expect(() => readStagePack(pack(model, { lamps: [{ node: 'a', event: 9 }] }))).toThrow();
		expect(() => readStagePack(pack(model, { model: 'other.glb' }))).toThrow();
		expect(() => readStagePack(zip(new Map([['a.txt', model]])))).toThrow();
	});
});
