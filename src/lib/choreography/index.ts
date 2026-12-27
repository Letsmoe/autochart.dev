/** Writes basic light shows in the visitor's browser. */
import type { ElementShow } from '#lib/elements/model.ts';
import type { BasicShowOptions } from './basicShow';
import type { SketchAnswer, SketchJob } from './sketchMessages';
import { measureRate, stretchBeats } from './songMeasures';

export { basicShowPrefix, type BasicShowOptions } from './basicShow';
export { showThemeIds, themeLabel, type ShowThemeId } from './showThemes';

/** One channel, at the rate the network hears songs at. */
export async function heardSamples(song: Uint8Array): Promise<Float32Array> {
	const context = new OfflineAudioContext(1, 1, measureRate);
	const audio = await context.decodeAudioData(song.slice().buffer);
	const mixed = new Float32Array(audio.length);
	for (let channel = 0; channel < audio.numberOfChannels; channel++) {
		const samples = audio.getChannelData(channel);
		samples.forEach((sample, index) => (mixed[index] += sample / audio.numberOfChannels));
	}
	return mixed;
}

/** When every beat of a song begins, and when the last whole one ends. */
export function beatTimes(durationSeconds: number, secondsOf: (beat: number) => number): number[] {
	const times: number[] = [];
	for (let beat = 0; secondsOf(beat) <= durationSeconds; beat++) {
		times.push(secondsOf(beat));
	}
	return times;
}

/** Runs in a worker of its own, which ends with the signal. */
export async function writeBasicShow(
	samples: Float32Array,
	beatSeconds: number[],
	options: BasicShowOptions,
	signal: AbortSignal
): Promise<ElementShow> {
	if (beatSeconds.length <= stretchBeats) {
		throw new Error('The song is too short for a light show.');
	}
	const worker = new Worker(new URL('./sketchWorker.ts', import.meta.url), { type: 'module' });
	const answer = new Promise<ElementShow>((resolve, reject) => {
		const cancelled = new DOMException('The show was cancelled.', 'AbortError');
		signal.addEventListener('abort', () => reject(cancelled), { once: true });
		worker.onerror = () => reject(new Error('The generator for light shows stopped unexpectedly.'));
		worker.onmessage = ({ data }: MessageEvent<SketchAnswer>) => {
			if ('problem' in data) {
				reject(new Error(data.problem));
				return;
			}
			resolve(data.show);
		};
	});
	const job: SketchJob = { samples, beatSeconds, options };
	worker.postMessage(job);
	return answer.finally(() => worker.terminate());
}
