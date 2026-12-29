/** What every AAC encoder of a clip takes and gives. */
import type { EncodedSample } from './mp4';
import { sampleRate } from './timing';

export const audioFrameSize = 1024;

export const audioConfiguration = {
	codec: 'mp4a.40.2',
	sampleRate,
	numberOfChannels: 2,
	bitrate: 192_000
};

/** The channels one after the other. */
export interface SoundBlock {
	data: Float32Array<ArrayBuffer>;
	firstSample: number;
}

/** Up to a second each. */
export function soundBlocks(channels: Float32Array[]): SoundBlock[] {
	const blocks: SoundBlock[] = [];
	const { length } = channels[0];
	for (let firstSample = 0; firstSample < length; firstSample += sampleRate) {
		const count = Math.min(sampleRate, length - firstSample);
		const data = new Float32Array(count * channels.length);
		channels.forEach((channel, index) => {
			data.set(channel.subarray(firstSample, firstSample + count), index * count);
		});
		blocks.push({ data, firstSample });
	}
	return blocks;
}

export function bytesOf(source: AllowSharedBufferSource): Uint8Array {
	if (ArrayBuffer.isView(source)) {
		return new Uint8Array(source.buffer, source.byteOffset, source.byteLength).slice();
	}
	return new Uint8Array(source).slice();
}

export class EncodedFrames {
	readonly samples: EncodedSample[] = [];
	private configuration: Uint8Array | undefined;

	add(data: Uint8Array, metadata: EncodedAudioChunkMetadata | undefined): void {
		const presentation = this.samples.length * audioFrameSize;
		this.samples.push({ data, presentation, duration: audioFrameSize, isKey: true });
		const description = metadata?.decoderConfig?.description;
		if (description !== undefined) this.configuration = bytesOf(description);
	}

	finished(): { samples: EncodedSample[]; configuration: Uint8Array } {
		const { samples, configuration } = this;
		if (configuration === undefined) throw new Error('The encoder did not describe its stream.');
		return { samples, configuration };
	}
}
