import { strFromU8, unzipSync } from 'fflate';
import type { TensorConstructor } from 'onnxruntime-web';
import { describe, expect, it } from 'vitest';
import { GraphBridge } from './bridge';
import { levelZip } from './levelZip';

class PlainTensor {
	disposed = false;

	constructor(
		readonly type: string,
		readonly data: Float32Array,
		readonly dims: number[]
	) {}

	dispose(): void {
		this.disposed = true;
	}
}

describe('levelZip', () => {
	it('keeps every file and writes the given name and artist', () => {
		const info = new TextEncoder().encode('{"_songName":"file","_songAuthorName":"Unknown"}');
		const files = new Map([
			['Info.dat', info],
			['song.egg', new Uint8Array([1, 2, 3])]
		]);

		const entries = unzipSync(
			levelZip(files, {
				difficulties: ['Hard'],
				lights: true,
				extras: { arcs: true, chains: true, bombs: true, walls: true },
				songName: 'Tune',
				songAuthorName: 'Some Band'
			})
		);

		expect(Array.from(entries['song.egg'])).toEqual([1, 2, 3]);
		expect(JSON.parse(strFromU8(entries['Info.dat']))).toEqual({
			_songName: 'Tune',
			_songAuthorName: 'Some Band'
		});
	});
});

describe('GraphBridge', () => {
	const bridge = new GraphBridge(PlainTensor as unknown as TensorConstructor, () => {});

	it('empties one dimension and forgets released tensors', () => {
		const id = bridge.create('float32', new Float32Array(6), [2, 3]);
		const empty = bridge.emptyAlong(id, 1);

		expect(bridge.data(empty)).toHaveLength(0);
		bridge.release(id);
		expect(() => bridge.data(id)).toThrow('gone');
	});

	it('opens a model that was left out, but does not run it', async () => {
		bridge.leaveOut('decoder.onnx');
		const session = bridge.session('decoder.onnx');
		await expect(bridge.run(session, [], [])).rejects.toThrow('left out');
	});

	it('names a missing model file', () => {
		expect(() => bridge.session('encoder.onnx')).toThrow('encoder.onnx');
	});
});
