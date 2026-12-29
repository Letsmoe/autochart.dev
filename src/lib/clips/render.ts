/** Makes the video of a clip, frame by frame, so that a slow machine loses none. */
import { ClipVideo, videoTimescale, type ClipFormat } from './encoding';
import { movieFile } from './mp4';
import { audioTrack } from './sound';
import type { ClipStudio } from './studio';
import { clipSize, frameCountOf, sampleCountOf } from './timing';

export interface RenderWatch {
	signal: AbortSignal;
	/** From 0 to 1. */
	onprogress: (fraction: number) => void;
}

/** Every so many frames the page gets to answer, to show progress and take a click on cancel. */
const framesPerAnswer = 4;

/** A message to itself is not slowed down in background tabs, unlike a timer. */
function pageAnswers(): Promise<void> {
	return new Promise((resolve) => {
		const { port1, port2 } = new MessageChannel();
		port1.onmessage = () => {
			port1.close();
			resolve();
		};
		port2.postMessage(null);
	});
}

async function drawFrames(
	studio: ClipStudio,
	video: ClipVideo,
	format: ClipFormat,
	{ signal, onprogress }: RenderWatch
): Promise<void> {
	const { framesPerSecond } = format;
	const count = frameCountOf(studio.span.length, framesPerSecond);
	for (let index = 0; index < count; index++) {
		signal.throwIfAborted();
		studio.draw(index / framesPerSecond);
		await video.add(studio.canvas);
		if (index % framesPerAnswer === 0) {
			onprogress(index / count);
			await pageAnswers();
		}
	}
}

/** Rejects with the signal's reason once it is aborted. */
export async function renderClip(
	studio: ClipStudio,
	format: ClipFormat,
	watch: RenderWatch
): Promise<Blob> {
	const { framesPerSecond } = format;
	const { length } = studio.span;
	const seconds = frameCountOf(length, framesPerSecond) / framesPerSecond;
	const sound = await studio.soundtrack(sampleCountOf(length, framesPerSecond));
	const audio = await audioTrack(sound);
	const video = new ClipVideo(format);
	try {
		await drawFrames(studio, video, format, watch);
		const picture = { ...clipSize, timescale: videoTimescale, ...(await video.finish()) };
		watch.signal.throwIfAborted();
		return movieFile({ seconds, video: picture, audio });
	} finally {
		video.close();
	}
}
