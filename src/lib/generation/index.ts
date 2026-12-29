/** Generates levels in the visitor's browser. */
import { decodeSong } from './decode';
import {
	onlyBeatWorker,
	type DecodedSong,
	type GenerationJob,
	type WorkerMessage
} from './messages';
import { listFiles } from './modelFiles';
import type { GeneratedLevel, GenerationOptions, GenerationProgress } from './types';

export type { ExtraAmounts, GeneratedLevel, GenerationOptions, GenerationProgress } from './types';

export interface GenerationHooks {
	onProgress(progress: GenerationProgress): void;
	signal: AbortSignal;
}

/** The bytes a first generation downloads, before compression; missing if the server has no generator. */
export async function downloadSizeBytes(): Promise<number | undefined> {
	try {
		const files = await listFiles();
		return files.reduce((sum, file) => sum + file.bytes, 0);
	} catch {
		return undefined;
	}
}

function cancelled(): DOMException {
	return new DOMException('Generation was cancelled.', 'AbortError');
}

function startWorker({ onlyBeat }: GenerationOptions): Worker {
	if (onlyBeat) {
		return new Worker(new URL('./worker.ts', import.meta.url), {
			type: 'module',
			name: onlyBeatWorker
		});
	}
	return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
}

/** The worker gets the generator ready while the song is still being decoded. */
function runWorker(
	decoding: Promise<DecodedSong>,
	options: GenerationOptions,
	hooks: GenerationHooks
) {
	const worker = startWorker(options);
	const abort = new AbortController();
	const result = new Promise<GeneratedLevel>((resolve, reject) => {
		hooks.signal.addEventListener('abort', () => reject(cancelled()), { signal: abort.signal });
		worker.onerror = () => reject(new Error('The level generator stopped unexpectedly.'));
		worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
			if (data.kind === 'progress') {
				hooks.onProgress(data.progress);
				return;
			}
			if (data.kind === 'failed') {
				reject(new Error(data.message));
				return;
			}
			resolve(data.level);
		};
		decoding.then((song) => {
			const job: GenerationJob = { song, options };
			worker.postMessage(job, [song.bytes.buffer, song.left.buffer, song.right.buffer]);
		}, reject);
	});
	return result.finally(() => {
		abort.abort();
		worker.terminate();
	});
}

/**
 * Runs in a worker of its own. Aborting the signal ends it and rejects with a DOMException named `AbortError`;
 * other errors have messages for the visitor.
 */
export async function generateLevel(
	song: File,
	options: GenerationOptions,
	hooks: GenerationHooks
): Promise<GeneratedLevel> {
	if (hooks.signal.aborted) {
		throw cancelled();
	}
	hooks.onProgress({ stage: 'Reading the song', fraction: 0 });
	// Proxies, such as a reactive state's, cannot be sent to a worker.
	const plain: GenerationOptions = {
		...options,
		difficulties: [...options.difficulties],
		extras: { ...options.extras }
	};
	if (options.amounts) {
		plain.amounts = { ...options.amounts };
	}
	return runWorker(decodeSong(song), plain, hooks);
}
