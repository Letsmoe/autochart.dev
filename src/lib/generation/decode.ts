/** Turns a dropped file into samples with the browser's decoder, which only the page itself has. */
import type { DecodedSong } from './messages';

const sampleRate = 44_100;
const shortestSeconds = 5;
const longestSeconds = 20 * 60;
const largestFileBytes = 300 * 1024 * 1024;

async function decodeAudio(bytes: ArrayBuffer): Promise<AudioBuffer> {
	const context = new OfflineAudioContext(2, 1, sampleRate);
	try {
		return await context.decodeAudioData(bytes);
	} catch {
		throw new Error(
			'This file could not be read as audio. Try an mp3, ogg, m4a, flac, wav or opus file.'
		);
	}
}

export async function decodeSong(file: File): Promise<DecodedSong> {
	if (file.size > largestFileBytes) {
		throw new Error('The song file is larger than 300 MB.');
	}
	const bytes = await file.arrayBuffer();
	// Decoding detaches the buffer it is given.
	const audio = await decodeAudio(bytes.slice(0));
	if (audio.duration < shortestSeconds) {
		throw new Error('The song is shorter than 5 seconds.');
	}
	if (audio.duration > longestSeconds) {
		throw new Error('The song is longer than 20 minutes.');
	}
	const channelCount = Math.min(2, audio.numberOfChannels);
	const left = audio.getChannelData(0).slice();
	const right = audio.getChannelData(channelCount - 1).slice();
	return {
		fileName: file.name,
		bytes: new Uint8Array(bytes),
		left,
		right,
		sampleRate,
		channelCount
	};
}
