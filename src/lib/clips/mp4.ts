/**
 * Puts H.264 and AAC, as WebCodecs encodes them, into an MP4 file with its index in front. See ISO/IEC
 * 14496-12 for the boxes and 14496-14 for the sound.
 */
export interface EncodedSample {
	data: Uint8Array;
	/** In the track's timescale. */
	presentation: number;
	duration: number;
	isKey: boolean;
}

export interface VideoTrack {
	width: number;
	height: number;
	/** The `avcC` record of the encoder. */
	configuration: Uint8Array;
	timescale: number;
	samples: EncodedSample[];
}

export interface AudioTrack {
	sampleRate: number;
	channelCount: number;
	/** The `AudioSpecificConfig` of the encoder. */
	configuration: Uint8Array;
	samples: EncodedSample[];
	/** Samples the encoder put before the sound, which players skip. */
	leadIn: number;
}

export interface Movie {
	/** Of picture and sound alike. */
	seconds: number;
	video?: VideoTrack;
	audio?: AudioTrack;
}

type Content = Uint8Array | number[];

const movieTimescale = 48_000;
/** Samples of one track that stand next to each other in the file. */
const chunkSeconds = 0.5;
const unityMatrix = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000];

function joined(parts: Content[]): Uint8Array {
	const length = parts.reduce((sum, part) => sum + part.length, 0);
	const result = new Uint8Array(length);
	let offset = 0;
	for (const part of parts) {
		result.set(part, offset);
		offset += part.length;
	}
	return result;
}

function words(...values: number[]): Uint8Array {
	const result = new Uint8Array(values.length * 4);
	const view = new DataView(result.buffer);
	values.forEach((value, index) => view.setUint32(index * 4, value >>> 0));
	return result;
}

function halves(...values: number[]): number[] {
	return values.flatMap((value) => [(value >> 8) & 0xff, value & 0xff]);
}

function text(value: string): number[] {
	return [...value].map((letter) => letter.charCodeAt(0));
}

function box(type: string, ...content: Content[]): Uint8Array {
	const body = joined(content);
	return joined([words(body.length + 8), text(type), body]);
}

/** A box that begins with a version and flags. */
function fullBox(type: string, version: number, flags: number, ...content: Content[]): Uint8Array {
	return box(type, words(version * 0x1000000 + flags), ...content);
}

/** Of a sample table: how often the same values follow each other. */
function runs(values: number[]): number[][] {
	const result: number[][] = [];
	for (const value of values) {
		const latest = result.at(-1);
		if (latest !== undefined && latest[1] === value) {
			latest[0]++;
			continue;
		}
		result.push([1, value]);
	}
	return result;
}

function table(type: string, rows: number[][], version = 0): Uint8Array {
	return fullBox(type, version, 0, words(rows.length, ...rows.flat()));
}

interface Track {
	id: number;
	handler: string;
	timescale: number;
	samples: EncodedSample[];
	leadIn: number;
	width: number;
	height: number;
	description: Uint8Array;
	/** Sample counts of the chunks. */
	chunks: number[];
	offsets: number[];
}

function visualEntry({ width, height, configuration }: VideoTrack): Uint8Array {
	const reserved = new Array<number>(16).fill(0);
	const resolution = words(0x00480000, 0x00480000, 0);
	const name = new Array<number>(32).fill(0);
	const colour = box('colr', text('nclx'), halves(1, 1, 1), [0]);
	return box(
		'avc1',
		[0, 0, 0, 0, 0, 0],
		halves(1),
		reserved,
		halves(width, height),
		resolution,
		halves(1),
		name,
		halves(0x18, 0xffff),
		box('avcC', configuration),
		colour
	);
}

/** A descriptor of MPEG-4, which all are short enough here for one byte of length. */
function descriptor(tag: number, ...content: Content[]): Uint8Array {
	const body = joined(content);
	return joined([[tag, body.length], body]);
}

function soundEntry({ sampleRate, channelCount, configuration }: AudioTrack): Uint8Array {
	const decoder = descriptor(
		0x04,
		[0x40, 0x15, 0, 0, 0],
		words(192_000, 192_000),
		descriptor(0x05, configuration)
	);
	const stream = descriptor(0x03, halves(1), [0], decoder, descriptor(0x06, [0x02]));
	return box(
		'mp4a',
		[0, 0, 0, 0, 0, 0],
		halves(1),
		words(0, 0),
		halves(channelCount, 16, 0, 0),
		words(sampleRate * 0x10000),
		fullBox('esds', 0, 0, stream)
	);
}

/** How many samples go into each chunk. */
function chunksOf(samples: EncodedSample[], timescale: number): number[] {
	const chunks: number[] = [];
	let chunk = 0;
	let filled = 0;
	for (const { duration } of samples) {
		chunk++;
		filled += duration;
		if (filled >= chunkSeconds * timescale) {
			chunks.push(chunk);
			chunk = 0;
			filled = 0;
		}
	}
	if (chunk > 0) chunks.push(chunk);
	return chunks;
}

function tracksOf({ video, audio }: Movie): Track[] {
	const tracks: Track[] = [];
	if (video !== undefined) {
		const { width, height, timescale, samples } = video;
		const description = visualEntry(video);
		const chunks = chunksOf(samples, timescale);
		const shared = { id: 1, handler: 'vide', leadIn: 0, offsets: [] };
		tracks.push({ ...shared, width, height, timescale, samples, description, chunks });
	}
	if (audio !== undefined) {
		const { sampleRate: timescale, samples, leadIn } = audio;
		const description = soundEntry(audio);
		const chunks = chunksOf(samples, timescale);
		const shared = { id: tracks.length + 1, handler: 'soun', width: 0, height: 0, offsets: [] };
		tracks.push({ ...shared, leadIn, timescale, samples, description, chunks });
	}
	return tracks;
}

/** Samples are decoded in their order, however they are shown. */
function reordering(samples: EncodedSample[]): number[] {
	const shown = samples.map(({ presentation }) => presentation).sort((a, b) => a - b);
	return samples.map(({ presentation }, index) => presentation - shown[index]);
}

function sampleTable(track: Track): Uint8Array {
	const { samples, chunks, offsets, description } = track;
	const boxes = [
		fullBox('stsd', 0, 0, words(1), description),
		table('stts', runs(samples.map(({ duration }) => duration)))
	];
	const shifts = reordering(samples);
	if (shifts.some((shift) => shift !== 0)) boxes.push(table('ctts', runs(shifts), 1));
	if (samples.some(({ isKey }) => !isKey)) {
		const keys = samples.flatMap(({ isKey }, index) => {
			if (isKey) return [index + 1];
			return [];
		});
		boxes.push(fullBox('stss', 0, 0, words(keys.length, ...keys)));
	}
	const chunkRows = chunks.map((count, index) => [index + 1, count, 1]);
	const sizes = samples.map(({ data }) => data.length);
	boxes.push(
		table('stsc', chunkRows),
		fullBox('stsz', 0, 0, words(0, sizes.length, ...sizes)),
		fullBox('stco', 0, 0, words(offsets.length, ...offsets))
	);
	return box('stbl', ...boxes);
}

function mediaHeader({ handler }: Track): Uint8Array {
	if (handler === 'vide') return fullBox('vmhd', 0, 1, words(0, 0));
	return fullBox('smhd', 0, 0, words(0));
}

function mediaBox(track: Track): Uint8Array {
	const { timescale, samples, handler } = track;
	const duration = samples.reduce((sum, sample) => sum + sample.duration, 0);
	const address = fullBox('url ', 0, 1);
	const data = box('dinf', fullBox('dref', 0, 0, words(1), address));
	return box(
		'mdia',
		fullBox('mdhd', 0, 0, words(0, 0, timescale, duration), halves(0x55c4, 0)),
		fullBox('hdlr', 0, 0, words(0), text(handler), words(0, 0, 0), [0]),
		box('minf', mediaHeader(track), data, sampleTable(track))
	);
}

function trackBox(track: Track, seconds: number): Uint8Array {
	const duration = Math.round(seconds * movieTimescale);
	const { id, width, height, leadIn, handler } = track;
	let volume = 0;
	if (handler === 'soun') volume = 0x0100;
	const header = fullBox(
		'tkhd',
		0,
		3,
		words(0, 0, id, 0, duration, 0, 0),
		halves(0, 0, volume, 0),
		words(...unityMatrix, width * 0x10000, height * 0x10000)
	);
	const edit = fullBox('elst', 0, 0, words(1, duration, leadIn, 0x00010000));
	return box('trak', header, box('edts', edit), mediaBox(track));
}

function movieBox(tracks: Track[], seconds: number): Uint8Array {
	const header = fullBox(
		'mvhd',
		0,
		0,
		words(0, 0, movieTimescale, Math.round(seconds * movieTimescale), 0x00010000),
		halves(0x0100, 0),
		words(0, 0, ...unityMatrix, 0, 0, 0, 0, 0, 0, tracks.length + 1)
	);
	return box('moov', header, ...tracks.map((track) => trackBox(track, seconds)));
}

interface Chunk {
	track: Track;
	seconds: number;
	samples: EncodedSample[];
}

function chunkList(track: Track): Chunk[] {
	let first = 0;
	let time = 0;
	return track.chunks.map((count) => {
		const samples = track.samples.slice(first, first + count);
		const chunk = { track, seconds: time / track.timescale, samples };
		first += count;
		time += samples.reduce((sum, sample) => sum + sample.duration, 0);
		return chunk;
	});
}

/** The parts of the file, in order. */
export function movieParts(movie: Movie): Uint8Array[] {
	const tracks = tracksOf(movie);
	const chunks = tracks.flatMap(chunkList).sort((first, second) => first.seconds - second.seconds);
	const data = chunks.flatMap((chunk) => chunk.samples.map((sample) => sample.data));
	const dataLength = data.reduce((sum, part) => sum + part.length, 0);
	const start = box('ftyp', text('isom'), words(512), text('isomiso2avc1mp41'));
	// The offsets do not change the size of the index, so it is measured with empty ones
	tracks.forEach((track) => (track.offsets = track.chunks.map(() => 0)));
	let offset = start.length + movieBox(tracks, movie.seconds).length + 8;
	tracks.forEach((track) => (track.offsets = []));
	for (const chunk of chunks) {
		chunk.track.offsets.push(offset);
		offset += chunk.samples.reduce((sum, sample) => sum + sample.data.length, 0);
	}
	const dataStart = joined([words(dataLength + 8), text('mdat')]);
	return [start, movieBox(tracks, movie.seconds), dataStart, ...data];
}

export function movieFile(movie: Movie): Blob {
	return new Blob(movieParts(movie) as BlobPart[], { type: 'video/mp4' });
}
