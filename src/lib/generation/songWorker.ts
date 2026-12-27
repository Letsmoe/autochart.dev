/** Writes a song as the Ogg Vorbis file of a level, in the same quality as the headset's mod. */
import type { EncoderCode, SongEncoderMessage, SongSamples } from './messages';

/** The parts of the Emscripten module used here. */
interface EncoderModule {
	HEAPF32: Float32Array;
	FS: { readFile(path: string): Uint8Array };
	_malloc(bytes: number): number;
	ccall(
		name: string,
		returnType: 'string',
		argumentTypes: ('string' | 'number')[],
		values: (string | number)[]
	): string;
}

type EncoderFactory = (settings: { wasmBinary: ArrayBuffer }) => Promise<EncoderModule>;

const songFile = '/song.egg';

function copyToHeap(module: EncoderModule, samples: Float32Array): number {
	const address = module._malloc(samples.byteLength);
	if (address === 0) {
		throw new Error('There is not enough memory for this song.');
	}
	module.HEAPF32.set(samples, address / Float32Array.BYTES_PER_ELEMENT);
	return address;
}

async function loadEncoder({ scriptAddress, wasmBinary }: EncoderCode): Promise<EncoderModule> {
	const script = (await import(/* @vite-ignore */ scriptAddress)) as { default: EncoderFactory };
	return script.default({ wasmBinary });
}

function encode(module: EncoderModule, samples: SongSamples): Uint8Array {
	const { left, right, sampleRate, channelCount } = samples;
	const failure = module.ccall(
		'autochart_encode_song',
		'string',
		['number', 'number', 'number', 'number', 'number', 'string'],
		[
			copyToHeap(module, left),
			copyToHeap(module, right),
			left.length,
			sampleRate,
			channelCount,
			songFile
		]
	);
	if (failure) {
		throw new Error(failure);
	}
	return module.FS.readFile(songFile);
}

function send(message: SongEncoderMessage, transfer: Transferable[] = []): void {
	postMessage(message, { transfer });
}

function nextMessage<Content>(): Promise<Content> {
	return new Promise((resolve) => {
		addEventListener('message', (event: MessageEvent<Content>) => resolve(event.data), {
			once: true
		});
	});
}

async function run(): Promise<void> {
	const module = await loadEncoder(await nextMessage<EncoderCode>());
	const samples = nextMessage<SongSamples>();
	send({ kind: 'ready' });
	const song = encode(module, await samples);
	send({ kind: 'done', song }, [song.buffer]);
}

run().catch((failure: unknown) => send({ kind: 'failed', message: String(failure) }));
