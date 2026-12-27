/** Removes metadata such as places, names and file paths from a cover, and anything appended to it. */

const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const keptPngChunks = new Set([
	'IHDR',
	'PLTE',
	'IDAT',
	'IEND',
	'tRNS',
	'gAMA',
	'cHRM',
	'sRGB',
	'iCCP',
	'sBIT',
	'pHYs',
	'bKGD'
]);

const startOfImage = 0xd8;
const endOfImage = 0xd9;
const startOfScan = 0xda;
const comment = 0xfe;
const firstApplication = 0xe0;
const lastApplication = 0xef;
// JFIF, the colour profile and Adobe's colour transform change how the picture looks.
const keptApplications = new Set([0xe0, 0xe2, 0xee]);

export interface Picture {
	bytes: Uint8Array;
	extension: 'png' | 'jpg';
}

function startsWith(bytes: Uint8Array, pattern: number[]): boolean {
	return pattern.every((value, index) => bytes[index] === value);
}

function joined(parts: Uint8Array[]): Uint8Array {
	const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		result.set(part, offset);
		offset += part.length;
	}
	return result;
}

function cleanPng(bytes: Uint8Array): Uint8Array {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const parts = [bytes.subarray(0, pngSignature.length)];
	let offset = pngSignature.length;
	while (offset + 12 <= bytes.length) {
		const end = offset + 12 + view.getUint32(offset);
		const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
		if (end > bytes.length) {
			break;
		}
		if (keptPngChunks.has(type)) {
			parts.push(bytes.subarray(offset, end));
		}
		if (type === 'IEND') {
			break;
		}
		offset = end;
	}
	return joined(parts);
}

function isMetadata(marker: number): boolean {
	const isApplication = marker >= firstApplication && marker <= lastApplication;
	return marker === comment || (isApplication && !keptApplications.has(marker));
}

/** The end of a scan's compressed data: the next marker that is not part of it. */
function scanEnd(bytes: Uint8Array, start: number): number {
	for (let offset = start; offset + 1 < bytes.length; offset++) {
		const next = bytes[offset + 1];
		const isRestart = next >= 0xd0 && next <= 0xd7;
		if (bytes[offset] === 0xff && next !== 0 && next !== 0xff && !isRestart) {
			return offset;
		}
	}
	return bytes.length;
}

function cleanJpeg(bytes: Uint8Array): Uint8Array {
	const parts = [bytes.subarray(0, 2)];
	let offset = 2;
	while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
		const marker = bytes[offset + 1];
		if (marker === endOfImage) {
			break;
		}
		let end = offset + 2 + bytes[offset + 2] * 256 + bytes[offset + 3];
		if (marker === startOfScan) {
			end = scanEnd(bytes, end);
		}
		if (!isMetadata(marker)) {
			parts.push(bytes.subarray(offset, end));
		}
		offset = end;
	}
	parts.push(Uint8Array.from([0xff, endOfImage]));
	return joined(parts);
}

/** Undefined if the file is neither PNG nor JPEG. */
export function withoutPictureTags(bytes: Uint8Array): Picture | undefined {
	if (startsWith(bytes, pngSignature)) {
		return { bytes: cleanPng(bytes), extension: 'png' };
	}
	if (startsWith(bytes, [0xff, startOfImage, 0xff])) {
		return { bytes: cleanJpeg(bytes), extension: 'jpg' };
	}
	return undefined;
}
