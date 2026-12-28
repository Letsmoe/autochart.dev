/** Whether the timeline shows the song's spectrogram, which is only worked out once somebody wants to see it. */
import { heardSamples } from '#lib/choreography/index.ts';
import type { Spectrogram } from './spectrogram';
import { spectrogramTiles, type SpectrogramTile } from './spectrogramPicture';

const storageKey = 'editor-spectrogram';

async function workOut(song: Uint8Array, signal: AbortSignal): Promise<Spectrogram> {
	const samples = await heardSamples(song);
	signal.throwIfAborted();
	const worker = new Worker(new URL('./spectrogramWorker.ts', import.meta.url), {
		type: 'module'
	});
	const answer = new Promise<Spectrogram>((resolve, reject) => {
		signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
		worker.onerror = () => reject(new Error('The spectrogram stopped unexpectedly.'));
		worker.onmessage = ({ data }: MessageEvent<Spectrogram>) => resolve(data);
	});
	worker.postMessage(samples, [samples.buffer]);
	return answer.finally(() => worker.terminate());
}

export class SongSpectrogram {
	isShown = $state(false);
	tiles = $state.raw<SpectrogramTile[]>([]);
	private drawnSong: Uint8Array | undefined;

	restore(): void {
		this.isShown = localStorage.getItem(storageKey) === 'on';
	}

	toggle(): void {
		this.isShown = !this.isShown;
		if (this.isShown) {
			localStorage.setItem(storageKey, 'on');
			return;
		}
		localStorage.removeItem(storageKey);
	}

	async draw(song: Uint8Array, signal: AbortSignal): Promise<void> {
		if (song === this.drawnSong) {
			return;
		}
		this.tiles = [];
		this.drawnSong = undefined;
		const spectrogram = await workOut(song, signal);
		signal.throwIfAborted();
		this.tiles = spectrogramTiles(spectrogram);
		this.drawnSong = song;
	}
}
