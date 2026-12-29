/** Cuts out what the model needs to write a span of a song: hearing all of it again would only take longer. */
import type { DecodedSong } from './messages';
import type { Continuation, GivenInstant, GivenNote } from './types';

const framesPerSecond = 100;
/** The model reads the notes of the eight seconds before those it writes. */
const secondsBefore = 8;
/** It also listens a little ahead. */
const secondsAfter = 2;
const shortestSeconds = 6;

export interface Clip {
	startSeconds: number;
	endSeconds: number;
}

/** As the module reads it: a frame of 10 ms from the clip's start, then the left and the right note. */
type InstantInFrames = [number, GivenNote, GivenNote];

export interface ContinuationInFrames {
	given: InstantInFrames[];
	firstFrame: number;
	endFrame: number;
	examples: InstantInFrames[];
	instantsPerSecond?: number;
}

/** A span without any time, so the model only listens. The generator does not make levels without a note. */
export const onlyListening: ContinuationInFrames = {
	given: [[0, [1, 0, 1], null]],
	firstFrame: 0,
	endFrame: 0,
	examples: []
};

export function songSeconds(song: DecodedSong): number {
	return song.left.length / song.sampleRate;
}

export function clipAround(continuation: Continuation, durationSeconds: number): Clip {
	const start = Math.max(0, continuation.firstSeconds - secondsBefore);
	const wantedEnd = Math.max(continuation.endSeconds + secondsAfter, start + shortestSeconds);
	const endSeconds = Math.min(durationSeconds, wantedEnd);
	const latestStart = Math.max(0, endSeconds - shortestSeconds);
	const startSeconds = Math.floor(Math.min(start, latestStart) * framesPerSecond) / framesPerSecond;
	return { startSeconds, endSeconds };
}

/** The file stays whole, since only the samples are listened to. */
export function clippedSong(song: DecodedSong, clip: Clip): DecodedSong {
	const first = Math.round(clip.startSeconds * song.sampleRate);
	const end = Math.round(clip.endSeconds * song.sampleRate);
	return { ...song, left: song.left.slice(first, end), right: song.right.slice(first, end) };
}

export function continuationInFrames(continuation: Continuation, clip: Clip): ContinuationInFrames {
	const frameOf = (seconds: number) =>
		Math.round((Math.min(seconds, clip.endSeconds) - clip.startSeconds) * framesPerSecond);
	const inFrames = ({ seconds, left, right }: GivenInstant): InstantInFrames => [
		frameOf(seconds),
		left,
		right
	];
	const isInClip = ({ seconds }: GivenInstant) =>
		seconds >= clip.startSeconds && seconds < clip.endSeconds;
	return {
		given: continuation.given.filter(isInClip).map(inFrames),
		firstFrame: frameOf(continuation.firstSeconds),
		endFrame: frameOf(continuation.endSeconds),
		examples: continuation.given.map(inFrames),
		instantsPerSecond: continuation.instantsPerSecond
	};
}
