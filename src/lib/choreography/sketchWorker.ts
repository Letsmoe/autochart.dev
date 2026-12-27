/** Writes basic shows apart from the page, so that the editor goes on smoothly meanwhile. */
import { basicShow } from './basicShow';
import { ShowNetwork } from './showNetwork';
import networkAddress from './showNetwork.bin?url';
import type { SketchAnswer, SketchJob } from './sketchMessages';
import { songMeasures } from './songMeasures';

async function loadNetwork(): Promise<ShowNetwork> {
	const response = await fetch(networkAddress);
	if (!response.ok) {
		throw new Error('The generator for light shows could not be loaded. Try again in a moment.');
	}
	return new ShowNetwork(await response.arrayBuffer());
}

async function answerTo({ samples, beatSeconds, options }: SketchJob): Promise<SketchAnswer> {
	try {
		const network = await loadNetwork();
		return { show: basicShow(network, songMeasures(samples, beatSeconds), options) };
	} catch (failure) {
		return { problem: (failure as Error).message };
	}
}

self.onmessage = async ({ data }: MessageEvent<SketchJob>) => {
	self.postMessage(await answerTo(data));
};
