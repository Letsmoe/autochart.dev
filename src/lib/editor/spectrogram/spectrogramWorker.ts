/** Works out spectrograms apart from the page, so that the editor goes on smoothly meanwhile. */
import { measureRate } from '#lib/choreography/songMeasures.ts';
import { spectrogramOf } from './spectrogram';

self.onmessage = ({ data }: MessageEvent<Float32Array>) => {
	const spectrogram = spectrogramOf(data, measureRate);
	self.postMessage(spectrogram, { transfer: [spectrogram.levels.buffer] });
};
