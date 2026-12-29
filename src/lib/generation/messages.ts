/** What the page and the generation worker send each other. */
import type { GeneratedLevel, GenerationOptions, GenerationProgress } from './types';

/** The worker's name if it only finds the beat, which it has to know before its job to load less. */
export const onlyBeatWorker = 'only the beat';

export interface DecodedSong {
	fileName: string;
	bytes: Uint8Array;
	left: Float32Array;
	right: Float32Array;
	sampleRate: number;
	channelCount: number;
}

export interface GenerationJob {
	song: DecodedSong;
	options: GenerationOptions;
}

/** The first message to the song's worker: where its module is served, and the module's code. */
export interface EncoderCode {
	scriptAddress: string;
	wasmBinary: ArrayBuffer;
}

/** The second one. */
export type SongSamples = Pick<DecodedSong, 'left' | 'right' | 'sampleRate' | 'channelCount'>;

export type SongEncoderMessage =
	{ kind: 'ready' } | { kind: 'done'; song: Uint8Array } | { kind: 'failed'; message: string };

export type WorkerMessage =
	| { kind: 'progress'; progress: GenerationProgress }
	| { kind: 'done'; level: GeneratedLevel }
	| { kind: 'failed'; message: string };
