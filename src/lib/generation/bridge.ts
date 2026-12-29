/** The JavaScript side of wasm/bridge: the sessions and tensors the module refers to by numbers. */
import type { InferenceSession, Tensor, TensorConstructor } from 'onnxruntime-web';

/** A tensor stays alive until the module releases it by its id. */
export class GraphBridge {
	private sessions: (InferenceSession | undefined)[] = [];
	private sessionIds = new Map<string, number>();
	private tensors = new Map<number, Tensor>();
	private nextTensorId = 1;

	constructor(
		private tensorType: TensorConstructor,
		readonly progress: (stage: string, fraction: number) => void
	) {}

	addSession(fileName: string, session: InferenceSession): void {
		this.sessions.push(session);
		this.sessionIds.set(fileName, this.sessions.length - 1);
	}

	/** The module opens all models at its start, also those that a job does not use. */
	leaveOut(fileName: string): void {
		this.sessions.push(undefined);
		this.sessionIds.set(fileName, this.sessions.length - 1);
	}

	session(fileName: string): number {
		const id = this.sessionIds.get(fileName);
		if (id === undefined) {
			throw new Error(`A model file is missing: ${fileName}`);
		}
		return id;
	}

	create(type: 'float32' | 'int64', data: Float32Array | BigInt64Array, shape: number[]): number {
		return this.keep(new this.tensorType(type, data, shape));
	}

	data(id: number): Float32Array {
		return this.tensor(id).data as Float32Array;
	}

	emptyAlong(id: number, dimension: number): number {
		const shape = [...this.tensor(id).dims];
		shape[dimension] = 0;
		return this.create('float32', new Float32Array(0), shape);
	}

	release(id: number): void {
		this.tensor(id).dispose();
		this.tensors.delete(id);
	}

	inputShape(session: number, input: number): number[] {
		const metadata = this.loaded(session).inputMetadata[input];
		if (!metadata.isTensor) {
			throw new Error('A model has an unexpected input.');
		}
		return metadata.shape.map(Number);
	}

	async run(session: number, feeds: [string, number][], outputNames: string[]): Promise<number[]> {
		const inputs = Object.fromEntries(feeds.map(([name, id]) => [name, this.tensor(id)]));
		const outputs = await this.loaded(session).run(inputs, outputNames);
		return outputNames.map((name) => this.keep(outputs[name]));
	}

	private loaded(id: number): InferenceSession {
		const session = this.sessions[id];
		if (!session) {
			throw new Error('The generator needs a model that was left out.');
		}
		return session;
	}

	private keep(tensor: Tensor): number {
		const id = this.nextTensorId;
		this.nextTensorId += 1;
		this.tensors.set(id, tensor);
		return id;
	}

	private tensor(id: number): Tensor {
		const tensor = this.tensors.get(id);
		if (!tensor) {
			throw new Error('The generator referred to data that is gone.');
		}
		return tensor;
	}
}
