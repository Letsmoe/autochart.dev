/** Generates levels in the visitor's browser. */
import { decodeSong } from './decode';
import {
	onlyBeatWorker,
	turningWorker,
	type DecodedSong,
	type GenerationJob,
	type TurningJob,
	type WorkerMessage
} from './messages';
import { listFiles, turningModels } from './modelFiles';
import type {
	GeneratedLevel,
	GenerationOptions,
	GenerationProgress,
	TurningOptions
} from './types';

export type { ExtraAmounts, GeneratedLevel, GenerationOptions, GenerationProgress } from './types';

export interface GenerationHooks {
	onProgress(progress: GenerationProgress): void;
	signal: AbortSignal;
}

/** The bytes a first generation downloads, before compression; missing if the server has no generator. */
export async function downloadSizeBytes(): Promise<number | undefined> {
	try {
		const files = await listFiles();
		const wanted = files.filter(({ name }) => !turningModels.includes(name));
		return wanted.reduce((sum, file) => sum + file.bytes, 0);
	} catch {
		return undefined;
	}
}

function cancelled(): DOMException {
	return new DOMException('Generation was cancelled.', 'AbortError');
}

/** The worker gets the generator ready while the song is still being decoded. */
function runWorker<Result>(
	song: File,
	work: Omit<GenerationJob, 'song'> | Omit<TurningJob, 'song'>,
	workerName: string | undefined,
	hooks: GenerationHooks
): Promise<Result> {
	if (hooks.signal.aborted) {
		return Promise.reject(cancelled());
	}
	hooks.onProgress({ stage: 'Reading the song', fraction: 0 });
	const decoding = decodeSong(song);
	const worker = new Worker(new URL('./worker.ts', import.meta.url), {
		type: 'module',
		name: workerName
	});
	const abort = new AbortController();
	const result = new Promise<Result>((resolve, reject) => {
		hooks.signal.addEventListener('abort', () => reject(cancelled()), { signal: abort.signal });
		worker.onerror = () => reject(new Error('The level generator stopped unexpectedly.'));
		worker.onmessage = ({ data }: MessageEvent<WorkerMessage<Result>>) => {
			if (data.kind === 'progress') {
				hooks.onProgress(data.progress);
				return;
			}
			if (data.kind === 'failed') {
				reject(new Error(data.message));
				return;
			}
			resolve(data.result);
		};
		decoding.then((decoded) => {
			const { bytes, left, right }: DecodedSong = decoded;
			const job = { ...work, song: decoded };
			worker.postMessage(job, [bytes.buffer, left.buffer, right.buffer]);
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
	// Proxies, such as a reactive state's, cannot be sent to a worker.
	const plain: GenerationOptions = {
		...options,
		difficulties: [...options.difficulties],
		extras: { ...options.extras }
	};
	if (options.amounts) {
		plain.amounts = { ...options.amounts };
	}
	let workerName: string | undefined;
	if (options.onlyBeat) {
		workerName = onlyBeatWorker;
	}
	return runWorker(song, { options: plain }, workerName, hooks);
}

/** The degrees that the player turns before each instant, clockwise, most of them 0. Ends like `generateLevel`. */
export function chooseTurns(
	song: File,
	turning: TurningOptions,
	hooks: GenerationHooks
): Promise<number[]> {
	return runWorker(song, { turning }, turningWorker, hooks);
}
