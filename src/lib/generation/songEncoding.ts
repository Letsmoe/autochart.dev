/** The level's song file, written by another worker while the generator is busy with the notes. */
import type { EncoderCode, SongEncoderMessage, SongSamples } from './messages';

export class SongEncoding {
	private readonly worker = new Worker(new URL('./songWorker.ts', import.meta.url), {
		type: 'module'
	});
	/**
	 * To be awaited before the generator starts. It leaves its worker no pause, and browsers need one there to
	 * start another worker.
	 */
	readonly ready: Promise<void>;
	private readonly result: Promise<Uint8Array>;
	private started = false;

	constructor(code: EncoderCode) {
		const ready = Promise.withResolvers<void>();
		const result = Promise.withResolvers<Uint8Array>();
		const fail = (failure: string) => {
			console.error(failure);
			const error = new Error('The song could not be written.');
			ready.reject(error);
			result.reject(error);
		};
		this.worker.onerror = (event) => fail(event.message);
		this.worker.onmessage = ({ data }: MessageEvent<SongEncoderMessage>) => {
			if (data.kind === 'ready') ready.resolve();
			if (data.kind === 'done') result.resolve(data.song);
			if (data.kind === 'failed') fail(data.message);
		};
		this.worker.postMessage(code);
		this.ready = ready.promise;
		this.result = result.promise;
	}

	/** Takes the samples away. Only the first call counts. */
	start({ left, right, sampleRate, channelCount }: SongSamples): void {
		if (this.started) return;
		this.started = true;
		const samples: SongSamples = { left, right, sampleRate, channelCount };
		this.worker.postMessage(samples, [left.buffer, right.buffer]);
	}

	file(): Promise<Uint8Array> {
		return this.result;
	}
}
