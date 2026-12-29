/** The sound of a clip: the song with the cut sounds, mixed without playing it. */
import { audibleCuts, scheduleCutSounds, type AudibleCut } from '#lib/preview/cutSounds.ts';
import { handOf, within } from '#lib/preview/timeline.ts';
import type { Recording } from '#lib/shared/rankings/recording.ts';
import type { Span } from './span';
import { fadeInSeconds, fadeOutSeconds, sampleRate } from './timing';

const songVolume = 0.75;
const cutVolume = 0.45;
const highestPeak = 0.97;
/** A sound that began this long before a span can still be heard in it. */
const soundTailSeconds = 1.5;

/** The cuts of a play as they are heard. */
export function playedCuts({ head, events }: Recording): AudibleCut[] {
	const cuts = events
		.filter(({ kind, isLink }) => kind === 'cut' && !isLink)
		.toSorted((first, second) => first.seconds - second.seconds)
		.map(({ seconds, color }) => {
			// Left-handed players cut a mirrored level
			let ownColor = color;
			if (head.isLeftHanded) ownColor = 1 - color;
			return { seconds, hand: handOf(ownColor) };
		});
	return audibleCuts(cuts);
}

export async function decodedSong(song: Uint8Array): Promise<AudioBuffer> {
	const context = new OfflineAudioContext(2, 1, sampleRate);
	// Decoding detaches the buffer it is given
	return context.decodeAudioData(new Uint8Array(song).buffer);
}

function fadingOutput(context: OfflineAudioContext, seconds: number): AudioNode {
	const master = context.createGain();
	master.gain.setValueAtTime(0, 0);
	master.gain.linearRampToValueAtTime(1, fadeInSeconds);
	master.gain.setValueAtTime(1, seconds - fadeOutSeconds);
	master.gain.linearRampToValueAtTime(0, seconds);
	master.connect(context.destination);
	return master;
}

function volumeInto(context: BaseAudioContext, output: AudioNode, volume: number): AudioNode {
	const gain = context.createGain();
	gain.gain.value = volume;
	gain.connect(output);
	return gain;
}

function loudestMoment(samples: Float32Array): number {
	return samples.reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
}

/** Turns the whole mix down where it would clip, which keeps every moment in its place. */
function limited(mix: AudioBuffer): AudioBuffer {
	const channels = [mix.getChannelData(0), mix.getChannelData(1)];
	const peak = Math.max(...channels.map(loudestMoment));
	if (peak <= highestPeak) return mix;
	for (const channel of channels) {
		channel.forEach((sample, index) => (channel[index] = (sample * highestPeak) / peak));
	}
	return mix;
}

export async function mixedSoundtrack(
	song: AudioBuffer,
	cuts: AudibleCut[],
	{ start }: Span,
	sampleCount: number
): Promise<AudioBuffer> {
	const context = new OfflineAudioContext(2, sampleCount, sampleRate);
	const seconds = sampleCount / sampleRate;
	const output = fadingOutput(context, seconds);
	const source = context.createBufferSource();
	source.buffer = song;
	source.connect(volumeInto(context, output, songVolume));
	source.start(0, start);
	const heard = within(cuts, start - soundTailSeconds, start + seconds);
	scheduleCutSounds(context, volumeInto(context, output, cutVolume), heard, start);
	return limited(await context.startRendering());
}
