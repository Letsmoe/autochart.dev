/** The picture of a clip as H.264 by WebCodecs. */
import type { EncodedSample } from './mp4';
import { bytesOf } from './soundFrames';
import { clipSize } from './timing';

export interface ClipFormat {
	video: VideoEncoderConfig;
	framesPerSecond: number;
}

/** 60 frames where the encoder can do them, else 30. High profile first, then main and baseline. */
const videoChoices = [60, 30].flatMap((framesPerSecond) =>
	['avc1.64002a', 'avc1.4d002a', 'avc1.42002a'].map((codec) => ({ codec, framesPerSecond }))
);
const videoBitrate = 12_000_000;
export const videoTimescale = 60_000;
const keyFrameSeconds = 2;
/** Frames that may wait for the encoder, which keeps memory small. */
const mostWaiting = 4;

/** Undefined where this browser cannot make clips. */
export async function clipFormat(): Promise<ClipFormat | undefined> {
	if (typeof VideoEncoder === 'undefined') return undefined;
	for (const { codec, framesPerSecond } of videoChoices) {
		const video: VideoEncoderConfig = {
			...clipSize,
			codec,
			framerate: framesPerSecond,
			bitrate: videoBitrate,
			avc: { format: 'avc' }
		};
		const { supported } = await VideoEncoder.isConfigSupported(video);
		if (supported) return { video, framesPerSecond };
	}
	return undefined;
}

function dataOf(chunk: EncodedVideoChunk): Uint8Array {
	const data = new Uint8Array(chunk.byteLength);
	chunk.copyTo(data);
	return data;
}

/** What an encoder gave out, and what went wrong. */
class Encoded {
	readonly samples: EncodedSample[] = [];
	configuration: Uint8Array | undefined;
	failure: Error | undefined;

	describe(description: AllowSharedBufferSource | undefined): void {
		if (description !== undefined) this.configuration = bytesOf(description);
	}

	check(): void {
		if (this.failure !== undefined) throw this.failure;
	}

	finished(): { samples: EncodedSample[]; configuration: Uint8Array } {
		this.check();
		const { samples, configuration } = this;
		if (configuration === undefined) throw new Error('The encoder did not describe its stream.');
		return { samples, configuration };
	}
}

export class ClipVideo {
	private readonly encoded = new Encoded();
	private readonly encoder: VideoEncoder;
	private frameCount = 0;

	constructor(private readonly format: ClipFormat) {
		const duration = videoTimescale / format.framesPerSecond;
		this.encoder = new VideoEncoder({
			output: (chunk, metadata) => {
				this.encoded.describe(metadata?.decoderConfig?.description);
				const presentation = Math.round((chunk.timestamp * videoTimescale) / 1_000_000);
				const isKey = chunk.type === 'key';
				this.encoded.samples.push({ data: dataOf(chunk), presentation, duration, isKey });
			},
			error: (failure) => {
				this.encoded.failure = failure;
				this.encoder.dispatchEvent(new Event('dequeue'));
			}
		});
		this.encoder.configure(format.video);
	}

	async add(canvas: HTMLCanvasElement): Promise<void> {
		const { framesPerSecond } = this.format;
		const timestamp = Math.round((this.frameCount * 1_000_000) / framesPerSecond);
		const frame = new VideoFrame(canvas, { timestamp });
		const keyFrame = this.frameCount % (keyFrameSeconds * framesPerSecond) === 0;
		this.encoder.encode(frame, { keyFrame });
		frame.close();
		this.frameCount++;
		while (this.encoder.encodeQueueSize > mostWaiting && this.encoded.failure === undefined) {
			await new Promise((resolve) => {
				this.encoder.addEventListener('dequeue', resolve, { once: true });
			});
		}
		this.encoded.check();
	}

	async finish(): Promise<{ samples: EncodedSample[]; configuration: Uint8Array }> {
		await this.encoder.flush();
		return this.encoded.finished();
	}

	close(): void {
		if (this.encoder.state !== 'closed') this.encoder.close();
	}
}
