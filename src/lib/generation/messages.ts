/** What the page and the generation worker send each other. */
import type { GenerationOptions, GenerationProgress, TurningOptions } from './types';

/** The worker's name if it only finds the beat or chooses turns, which it has to know before its job to load less. */
export const onlyBeatWorker = 'only the beat';
export const turningWorker = 'only the turns';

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

export interface TurningJob {
	song: DecodedSong;
	turning: TurningOptions;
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

export type WorkerMessage<Result = unknown> =
	| { kind: 'progress'; progress: GenerationProgress }
	| { kind: 'done'; result: Result }
	| { kind: 'failed'; message: string };
