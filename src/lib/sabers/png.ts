/**
 * Reads pictures out of uploaded sabers and writes them anew, so that nothing but the pixels gets through.
 * Uploads are untrusted: sizes are checked before anything is unpacked.
 */
import { Unzlib, zlibSync } from 'fflate';
import { SaberError } from './model';

/** Opaque: red, green and blue of each pixel, from the top left. */
export interface Picture {
	width: number;
	height: number;
	pixels: Uint8Array;
}

interface Header {
	width: number;
	height: number;
	bitDepth: number;
	colorType: number;
}

interface Chunk {
	type: string;
	data: Uint8Array;
}

const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const greyscale = 0;
const trueColor = 2;
const indexed = 3;
const samplesOfType: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
/** Deflate makes at most about a thousand bytes out of one, so a piece stays small whatever it holds. */
const inputPiece = 4096;

function damaged(): SaberError {
	return new SaberError('A texture of the model is damaged.');
}

function* chunksOf(bytes: Uint8Array): Generator<Chunk> {
	if (signature.some((value, index) => bytes[index] !== value)) {
		throw new SaberError('Textures have to be PNG pictures. Choose PNG when exporting the model.');
	}
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let offset = signature.length;
	while (offset + 12 <= bytes.length) {
		const length = view.getUint32(offset);
		const end = offset + 8 + length;
		if (end + 4 > bytes.length) {
			throw damaged();
		}
		const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
		yield { type, data: bytes.subarray(offset + 8, end) };
		offset = end + 4;
	}
}

function readHeader(data: Uint8Array, longestSide: number): Header {
	if (data.length !== 13) {
		throw damaged();
	}
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const [width, height] = [view.getUint32(0), view.getUint32(4)];
	const [bitDepth, colorType, , , interlacing] = data.subarray(8);
	if (width === 0 || height === 0 || samplesOfType[colorType] === undefined) {
		throw damaged();
	}
	if (width > longestSide || height > longestSide) {
		throw new SaberError(`Textures may be up to ${longestSide} pixels wide and high.`);
	}
	const isPlainDepth = bitDepth === 8 || (bitDepth === 16 && colorType !== indexed);
	const isPackedIndex = colorType === indexed && [1, 2, 4].includes(bitDepth);
	if ((!isPlainDepth && !isPackedIndex) || interlacing !== 0) {
		throw new SaberError('Textures have to be ordinary PNG pictures without interlacing.');
	}
	return { width, height, bitDepth, colorType };
}

/** Throws as soon as more than the expected bytes come out. */
function inflate(parts: Uint8Array[], expected: number): Uint8Array {
	const result = new Uint8Array(expected);
	let filled = 0;
	const stream = new Unzlib((data) => {
		if (filled + data.length > expected) {
			throw damaged();
		}
		result.set(data, filled);
		filled += data.length;
	});
	try {
		for (const piece of piecesOf(parts)) {
			stream.push(piece);
		}
	} catch {
		throw damaged();
	}
	if (filled !== expected) {
		throw damaged();
	}
	return result;
}

function* piecesOf(parts: Uint8Array[]): Generator<Uint8Array> {
	for (const part of parts) {
		for (let start = 0; start < part.length; start += inputPiece) {
			yield part.subarray(start, start + inputPiece);
		}
	}
}

function paeth(left: number, above: number, corner: number): number {
	const guess = left + above - corner;
	const [toLeft, toAbove, toCorner] = [left, above, corner].map((value) => Math.abs(guess - value));
	if (toLeft <= toAbove && toLeft <= toCorner) {
		return left;
	}
	if (toAbove <= toCorner) {
		return above;
	}
	return corner;
}

type Predictor = (left: number, above: number, corner: number) => number;

const predictors: Predictor[] = [
	() => 0,
	(left) => left,
	(_left, above) => above,
	(left, above) => (left + above) >> 1,
	paeth
];

/** Turns the differences of one line back into values. `previous` is the finished line above. */
function unfilter(line: Uint8Array, previous: Uint8Array, filter: number, step: number): void {
	const predict = predictors[filter];
	if (predict === undefined) {
		throw damaged();
	}
	for (let index = 0; index < line.length; index++) {
		// Before the first pixel, everything counts as 0
		const left = line[index - step] | 0;
		const corner = previous[index - step] | 0;
		line[index] += predict(left, previous[index], corner);
	}
}

function linesOf(header: Header, compressed: Uint8Array[]): Uint8Array[] {
	const bitsPerPixel = samplesOfType[header.colorType] * header.bitDepth;
	const lineBytes = Math.ceil((header.width * bitsPerPixel) / 8);
	const step = Math.max(1, bitsPerPixel / 8);
	const data = inflate(compressed, (lineBytes + 1) * header.height);
	let previous: Uint8Array = new Uint8Array(lineBytes);
	return Array.from({ length: header.height }, (_, row) => {
		const start = row * (lineBytes + 1);
		const line = data.subarray(start + 1, start + 1 + lineBytes);
		unfilter(line, previous, data[start], step);
		previous = line;
		return line;
	});
}

type ColorReader = (line: Uint8Array, column: number) => ArrayLike<number>;

function colorReader(header: Header, palette: Uint8Array): ColorReader {
	const { bitDepth, colorType } = header;
	if (colorType === indexed) {
		return (line, column) => {
			const bit = column * bitDepth;
			const shift = 8 - bitDepth - (bit % 8);
			const index = (line[bit >> 3] >> shift) & ((1 << bitDepth) - 1);
			return palette.subarray(index * 3, index * 3 + 3);
		};
	}
	const sampleBytes = bitDepth / 8;
	const pixelBytes = samplesOfType[colorType] * sampleBytes;
	if (colorType === greyscale || colorType === 4) {
		return (line, column) => Array<number>(3).fill(line[column * pixelBytes]);
	}
	return (line, column) =>
		[0, 1, 2].map((channel) => line[column * pixelBytes + channel * sampleBytes]);
}

/** Drops transparency. Throws SaberError. */
export function readPng(bytes: Uint8Array, longestSide: number): Picture {
	let header: Header | undefined;
	let palette = new Uint8Array();
	const compressed: Uint8Array[] = [];
	for (const { type, data } of chunksOf(bytes)) {
		if (type === 'IHDR') header = readHeader(data, longestSide);
		if (type === 'PLTE') palette = new Uint8Array(data);
		if (type === 'IDAT') compressed.push(data);
	}
	if (header === undefined || (header.colorType === indexed && palette.length < 3)) {
		throw damaged();
	}
	const { width, height } = header;
	const colorAt = colorReader(header, palette);
	const pixels = new Uint8Array(width * height * 3);
	linesOf(header, compressed).forEach((line, row) => {
		for (let column = 0; column < width; column++) {
			pixels.set(colorAt(line, column), (row * width + column) * 3);
		}
	});
	return { width, height, pixels };
}

const crcTable = Array.from({ length: 256 }, (_, index) => {
	let value = index;
	for (let bit = 0; bit < 8; bit++) {
		value = (value >>> 1) ^ (0xedb88320 & -(value & 1));
	}
	return value;
});

function crcOf(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) {
		crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
	}
	return ~crc;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
	const bytes = new Uint8Array(data.length + 12);
	const view = new DataView(bytes.buffer);
	view.setUint32(0, data.length);
	[...type].forEach((letter, index) => view.setUint8(4 + index, letter.charCodeAt(0)));
	bytes.set(data, 8);
	view.setInt32(data.length + 8, crcOf(bytes.subarray(4, data.length + 8)));
	return bytes;
}

function joined(parts: Uint8Array[]): Uint8Array {
	const bytes = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
	let offset = 0;
	for (const part of parts) {
		bytes.set(part, offset);
		offset += part.length;
	}
	return bytes;
}

/** Each line as the differences to the one above, which packs well and is quick to work out. */
export function writePng({ width, height, pixels }: Picture): Uint8Array {
	const lineBytes = width * 3;
	const lines = new Uint8Array((lineBytes + 1) * height);
	const upFilter = 2;
	for (let row = 0; row < height; row++) {
		const start = row * (lineBytes + 1);
		lines[start] = upFilter;
		for (let index = 0; index < lineBytes; index++) {
			const above = pixels[(row - 1) * lineBytes + index] | 0;
			lines[start + 1 + index] = pixels[row * lineBytes + index] - above;
		}
	}
	const header = new Uint8Array(13);
	const view = new DataView(header.buffer);
	view.setUint32(0, width);
	view.setUint32(4, height);
	header.set([8, trueColor], 8);
	return joined([
		new Uint8Array(signature),
		chunk('IHDR', header),
		chunk('IDAT', zlibSync(lines)),
		chunk('IEND', new Uint8Array())
	]);
}
