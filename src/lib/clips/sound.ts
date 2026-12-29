/** The sound of a clip as AAC. */
import { movieFile, type AudioTrack } from './mp4';
import {
	audioConfiguration,
	audioFrameSize,
	EncodedFrames,
	soundBlocks,
	type SoundBlock
} from './soundFrames';
import { sampleRate } from './timing';

type Encode = (blocks: SoundBlock[]) => Promise<EncodedFrames>;

/** Silence after the sound, so that the encoder's delay does not cut off its end. */
const tailSamples = 4 * audioFrameSize;

async function encodeWithBrowser(blocks: SoundBlock[]): Promise<EncodedFrames> {
	const frames = new EncodedFrames();
	let failure: Error | undefined;
	const encoder = new AudioEncoder({
		output: (chunk, metadata) => {
			const data = new Uint8Array(chunk.byteLength);
			chunk.copyTo(data);
			frames.add(data, metadata);
		},
		error: (error) => (failure = error)
	});
	encoder.configure(audioConfiguration);
	const { numberOfChannels } = audioConfiguration;
	for (const { data, firstSample } of blocks) {
		const audio = new AudioData({
			format: 'f32-planar',
			sampleRate,
			numberOfFrames: data.length / numberOfChannels,
			numberOfChannels,
			timestamp: Math.round((firstSample * 1_000_000) / sampleRate),
			data
		});
		encoder.encode(audio);
		audio.close();
	}
	await encoder.flush();
	encoder.close();
	if (failure !== undefined) throw failure;
	return frames;
}

/** Chrome borrows the encoder of the operating system, and Linux has none. */
async function hasBrowserEncoder(): Promise<boolean> {
	if (typeof AudioEncoder === 'undefined') return false;
	const { supported } = await AudioEncoder.isConfigSupported(audioConfiguration);
	return supported === true;
}

async function chooseEncoder(): Promise<Encode> {
	if (await hasBrowserEncoder()) return encodeWithBrowser;
	const { encodeWithOwnEncoder } = await import('./ownAacEncoder');
	return encodeWithOwnEncoder;
}

async function encodedSound(encode: Encode, channels: Float32Array[]) {
	const padded = channels.map((channel) => {
		const longer = new Float32Array(channel.length + tailSamples);
		longer.set(channel);
		return longer;
	});
	return (await encode(soundBlocks(padded))).finished();
}

const clickSecond = 0.5;
const clickSamples = 48;

/** By how many samples sound is late after a round through the encoder. */
async function encoderDelay(encode: Encode): Promise<number> {
	const click = new Float32Array(sampleRate);
	const clickAt = clickSecond * sampleRate;
	click.fill(0.9, clickAt, clickAt + clickSamples);
	const track = await encodedSound(encode, [click, click]);
	const probe = { ...track, sampleRate, channelCount: 2, leadIn: 0 };
	const seconds = (probe.samples.length * audioFrameSize) / sampleRate;
	const file = movieFile({ seconds, audio: probe });
	const context = new OfflineAudioContext(2, 1, sampleRate);
	const heard = (await context.decodeAudioData(await file.arrayBuffer())).getChannelData(0);
	const found = heard.findIndex((sample) => Math.abs(sample) > 0.45);
	return Math.max(0, found - clickAt);
}

export async function audioTrack(sound: AudioBuffer): Promise<AudioTrack> {
	const encode = await chooseEncoder();
	const leadIn = await encoderDelay(encode);
	const track = await encodedSound(encode, [sound.getChannelData(0), sound.getChannelData(1)]);
	return { ...track, sampleRate, channelCount: 2, leadIn };
}
