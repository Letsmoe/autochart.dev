/** FFmpeg's AAC encoder as WebAssembly, for browsers without one. About 1 MB, so load it only then. */
import { registerAacEncoder } from '@mediabunny/aac-encoder';
import { AudioSample, AudioSampleSource, Mp4OutputFormat, NullTarget, Output } from 'mediabunny';
import { audioConfiguration, EncodedFrames, type SoundBlock } from './soundFrames';

registerAacEncoder();

export async function encodeWithOwnEncoder(blocks: SoundBlock[]): Promise<EncodedFrames> {
	const frames = new EncodedFrames();
	const source = new AudioSampleSource({
		codec: 'aac',
		bitrate: audioConfiguration.bitrate,
		onEncodedPacket: ({ data }, metadata) => frames.add(data, metadata)
	});
	const output = new Output({ format: new Mp4OutputFormat(), target: new NullTarget() });
	output.addAudioTrack(source);
	await output.start();
	for (const { data, firstSample } of blocks) {
		const { sampleRate, numberOfChannels } = audioConfiguration;
		const timestamp = firstSample / sampleRate;
		const sample = new AudioSample({
			format: 'f32-planar',
			sampleRate,
			numberOfChannels,
			timestamp,
			data
		});
		await source.add(sample);
		sample.close();
	}
	await output.finalize();
	return frames;
}
