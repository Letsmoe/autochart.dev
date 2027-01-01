/** Generates one level. The page ends the worker to cancel, which also frees the module's memory. */
import type * as Ort from 'onnxruntime-web';
import { isOggVorbis } from '#lib/level/oggTags.ts';
import { GraphBridge } from './bridge';
import {
	clipAround,
	clippedSong,
	continuationInFrames,
	onlyListening,
	songSeconds,
	type Clip,
	type ContinuationInFrames
} from './clip';
import { makeCover } from './cover';
import { levelZip } from './levelZip';
import {
	onlyBeatWorker,
	type DecodedSong,
	type GenerationJob,
	turningWorker,
	type TurningJob,
	type WorkerMessage
} from './messages';
import { addressOf, listFiles, loadFiles, turningModels, type ListedFile } from './modelFiles';
import { SongEncoding } from './songEncoding';
import type { GeneratedLevel, GenerationOptions } from './types';

/** The parts of the Emscripten module used here. */
interface GeneratorModule {
	HEAPF32: Float32Array;
	FS: {
		mkdir(path: string): void;
		writeFile(path: string, data: Uint8Array): void;
		readFile(path: string): Uint8Array;
		readdir(path: string): string[];
	};
	_malloc(bytes: number): number;
	ccall(
		name: string,
		returnType: 'string',
		argumentTypes: ('string' | 'number')[],
		values: (string | number)[],
		options: { async: true }
	): Promise<string>;
	/** Asked for by the module when it puts the level's files together, unless the song can stay as it is. */
	encodedSong(): Promise<Uint8Array>;
}

interface Generator {
	module: GeneratorModule;
	songEncoding: SongEncoding;
}

type GeneratorFactory = (settings: {
	wasmBinary: ArrayBuffer;
	bridge: GraphBridge;
}) => Promise<GeneratorModule>;

interface GenerationAnswer {
	beatTimes: number[];
	seconds: Record<string, number>;
}

interface TurningAnswer {
	turns: number[];
}

/** Addresses of the left and the right samples in the module's memory, their count, rate and channels. */
type HeldSong = [number, number, number, number, number];

const modelFolder = '/models';
/** What finds the beat, see `GenerationOptions.onlyBeat`. */
const beatModels = ['features.onnx', 'encoder_int8.onnx'];
/** The models of the workers that do not need all of them. */
const modelsByWorker: Partial<Record<string, string[]>> = {
	[onlyBeatWorker]: beatModels,
	[turningWorker]: [...beatModels, ...turningModels]
};
const isOnlyBeat = self.name === onlyBeatWorker;
const inputFolder = '/input';
const levelFolder = '/level';

function send(message: WorkerMessage, transfer: Transferable[] = []): void {
	postMessage(message, { transfer });
}

function reportProgress(stage: string, fraction: number): void {
	send({ kind: 'progress', progress: { stage, fraction } });
}

/** What the module says about its steps, which are about notes. */
function reportStep(stage: string, fraction: number): void {
	if (isOnlyBeat) {
		reportProgress('Finding the beat', fraction);
		return;
	}
	reportProgress(stage, fraction);
}

function isWanted(fileName: string): boolean {
	if (!fileName.endsWith('.onnx')) return true;
	const models = modelsByWorker[self.name];
	if (models === undefined) return !turningModels.includes(fileName);
	return models.includes(fileName);
}

function scriptAddress(files: ListedFile[], fileName: string): string {
	const file = files.find((listed) => listed.name === fileName);
	if (!file) {
		throw new Error('The level generator on this server is incomplete.');
	}
	return new URL(addressOf(file), location.origin).href;
}

/** Scripts served beside the models, outside the site's bundle. */
async function importScript<Module>(
	files: ListedFile[],
	fileName: string
): Promise<{ default: Module } & Module> {
	const address = scriptAddress(files, fileName);
	return import(/* @vite-ignore */ address) as Promise<{ default: Module } & Module>;
}

async function loadSessions(
	runtime: typeof Ort,
	contents: Map<string, ArrayBuffer>,
	bridge: GraphBridge
): Promise<void> {
	for (const [name, bytes] of contents) {
		if (!name.endsWith('.onnx')) {
			continue;
		}
		const session = await runtime.InferenceSession.create(new Uint8Array(bytes), {
			executionProviders: ['wasm']
		});
		bridge.addSession(name, session);
	}
}

function leaveOutUnwanted(files: ListedFile[], bridge: GraphBridge): void {
	for (const { name } of files) {
		if (!isWanted(name)) bridge.leaveOut(name);
	}
}

async function prepareRuntime(
	files: ListedFile[],
	contents: Map<string, ArrayBuffer>
): Promise<typeof Ort> {
	const runtime = await importScript<typeof Ort>(files, 'ort.wasm.min.mjs');
	runtime.env.wasm.wasmPaths = `${location.origin}/generation/`;
	runtime.env.wasm.wasmBinary = contents.get('ort-wasm-simd-threaded.wasm');
	runtime.env.wasm.numThreads = 1;
	// Threads need shared memory, which only cross-origin isolated pages have. Firefox often never starts them
	// when only the few models for the beat are loaded.
	if (crossOriginIsolated && !isOnlyBeat) {
		runtime.env.wasm.numThreads = Math.min(4, Math.ceil(navigator.hardwareConcurrency / 2));
	}
	return runtime;
}

async function loadGenerator(): Promise<Generator> {
	reportProgress('Downloading the model', 0);
	const files = await listFiles();
	const contents = await loadFiles(files, isWanted, (fraction) =>
		reportProgress('Downloading the model', fraction)
	);
	reportProgress('Starting the model', 0);
	const wasmBinary = contents.get('generator.wasm');
	const encoderBinary = contents.get('song_encoder.wasm');
	const manifest = contents.get('manifest.json');
	if (!wasmBinary || !encoderBinary || !manifest) {
		throw new Error('The level generator on this server is incomplete.');
	}
	const songEncoding = new SongEncoding({
		scriptAddress: scriptAddress(files, 'song_encoder.mjs'),
		wasmBinary: encoderBinary
	});
	const runtime = await prepareRuntime(files, contents);
	const bridge = new GraphBridge(runtime.Tensor, reportStep);
	await loadSessions(runtime, contents, bridge);
	leaveOutUnwanted(files, bridge);

	const factory = await importScript<GeneratorFactory>(files, 'generator.mjs');
	const module = await factory.default({ wasmBinary, bridge });
	await songEncoding.ready;
	module.FS.mkdir(modelFolder);
	module.FS.writeFile(`${modelFolder}/manifest.json`, new Uint8Array(manifest));
	return { module, songEncoding };
}

/** The generator takes the song's name and artist from its file's name. */
function songPath(fileName: string): string {
	const cleaned = fileName.replaceAll(/[/\\\p{Cc}]/gu, '').slice(-120);
	return `${inputFolder}/${cleaned || 'song'}`;
}

/** Writes the input files and returns the request the module reads. */
async function prepareRequest(
	module: GeneratorModule,
	song: DecodedSong,
	options: GenerationOptions,
	clip: Clip
): Promise<string> {
	const path = songPath(song.fileName);
	const title = options.songName || song.fileName.replace(/\.[^.]*$/, '');
	const cover = await makeCover(title, options.cover);
	module.FS.mkdir(inputFolder);
	module.FS.writeFile(path, song.bytes);
	module.FS.writeFile(`${inputFolder}/${cover.fileName}`, cover.bytes);
	let stage = '';
	if (options.stage) {
		stage = options.stage;
	}
	let continuation: ContinuationInFrames | undefined;
	if (options.continuation) {
		continuation = continuationInFrames(options.continuation, clip);
	}
	if (isOnlyBeat) {
		continuation = onlyListening;
	}
	return JSON.stringify({
		difficulties: options.difficulties,
		densities: options.densities,
		extras: options.extras,
		amounts: options.amounts,
		lights: options.lights,
		seed: options.seed,
		stage,
		coverPixels: cover.pixels,
		songPath: path,
		coverPath: `${inputFolder}/${cover.fileName}`,
		levelFolder,
		continuation
	});
}

/** A light show needs the whole song; notes for a span only what is around it. */
function clipOf(song: DecodedSong, options: GenerationOptions): Clip {
	if (options.continuation === undefined || options.lights) {
		return { startSeconds: 0, endSeconds: songSeconds(song) };
	}
	return clipAround(options.continuation, songSeconds(song));
}

function copyToHeap(module: GeneratorModule, samples: Float32Array): number {
	const address = module._malloc(samples.byteLength);
	if (address === 0) {
		throw new Error('There is not enough memory for this song.');
	}
	module.HEAPF32.set(samples, address / Float32Array.BYTES_PER_ELEMENT);
	return address;
}

function copySong(module: GeneratorModule, song: DecodedSong): HeldSong {
	const left = copyToHeap(module, song.left);
	const right = copyToHeap(module, song.right);
	return [left, right, song.left.length, song.sampleRate, song.channelCount];
}

/** Asks one of the module's entry points, see wasm/bridge. */
async function ask<Answer>(
	module: GeneratorModule,
	entryPoint: string,
	request: string,
	song: HeldSong
): Promise<Answer> {
	const text = await module.ccall(
		entryPoint,
		'string',
		['string', 'number', 'number', 'number', 'number', 'number'],
		[request, ...song],
		{ async: true }
	);
	const answer = JSON.parse(text) as Answer & { error?: string };
	if (answer.error) {
		throw new Error(answer.error);
	}
	return answer;
}

function levelFiles(module: GeneratorModule): Map<string, Uint8Array> {
	const names = module.FS.readdir(levelFolder).filter((name) => name !== '.' && name !== '..');
	return new Map(names.map((name) => [name, module.FS.readFile(`${levelFolder}/${name}`)]));
}

/** Encodes the song meanwhile. Takes its samples away, so the module needs to have its copy already. */
function encodeBeside({ module, songEncoding }: Generator, song: DecodedSong): void {
	module.encodedSong = () => {
		songEncoding.start(song);
		return songEncoding.file();
	};
	if (!isOggVorbis(song.bytes)) {
		songEncoding.start(song);
	}
}

async function generate(job: GenerationJob): Promise<GeneratedLevel> {
	const generator = await loading;
	const { module } = generator;
	const { options } = job;
	const clip = clipOf(job.song, options);
	const song = clippedSong(job.song, clip);
	const request = await prepareRequest(module, song, options, clip);
	const held = copySong(module, song);
	encodeBeside(generator, song);
	const answer = await ask<GenerationAnswer>(module, 'autochart_generate', request, held);
	const archive = levelZip(levelFiles(module), options);
	const { startSeconds } = clip;
	const beatTimes = answer.beatTimes.map((seconds) => seconds + startSeconds);
	return { archive, startSeconds, beatTimes, seconds: answer.seconds };
}

async function chooseTurns({ song, turning }: TurningJob): Promise<number[]> {
	const { module } = await loading;
	const held = copySong(module, song);
	const { turns } = await ask<TurningAnswer>(
		module,
		'autochart_turn',
		JSON.stringify(turning),
		held
	);
	return turns;
}

function messageOf(failure: unknown): string {
	if (failure instanceof Error) {
		return failure.message;
	}
	return 'The level could not be generated. The song may be too long for this device.';
}

function reportFailure(failure: unknown): void {
	console.error(failure);
	send({ kind: 'failed', message: messageOf(failure) });
}

// The module never returns from a call to the page that failed, so nobody else would hear of it
addEventListener('unhandledrejection', (event) => reportFailure(event.reason));

/** Starts before there is a job, while the page is still decoding the song. */
const loading = loadGenerator();

async function work(job: GenerationJob | TurningJob): Promise<void> {
	if ('turning' in job) {
		send({ kind: 'done', result: await chooseTurns(job) });
		return;
	}
	const level = await generate(job);
	send({ kind: 'done', result: level }, [level.archive.buffer]);
}

addEventListener('message', ({ data }: MessageEvent<GenerationJob | TurningJob>) => {
	work(data).catch(reportFailure);
});
