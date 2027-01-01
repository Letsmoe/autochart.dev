/**
 * The length of an Ogg Vorbis file, read from its headers without decoding it: the granule position of the last
 * page counts samples, and the identification header holds the sample rate.
 */

// "\x01vorbis"
const vorbisIdentification = [1, 118, 111, 114, 98, 105, 115];
// "OggS"
const oggCapture = [79, 103, 103, 83];
// The largest page an Ogg stream can have.
const maxPageBytes = 65_307;

function matches(bytes: Uint8Array, offset: number, pattern: number[]): boolean {
	return pattern.every((value, index) => bytes[offset + index] === value);
}

function sampleRate(bytes: Uint8Array, view: DataView): number {
	for (let offset = 0; offset < Math.min(bytes.length - 16, maxPageBytes); offset++) {
		if (matches(bytes, offset, vorbisIdentification)) {
			return view.getUint32(offset + 12, true);
		}
	}
	return 0;
}

function lastGranule(bytes: Uint8Array, view: DataView): number {
	const lowest = Math.max(0, bytes.length - 2 * maxPageBytes);
	for (let offset = bytes.length - 14; offset >= lowest; offset--) {
		if (matches(bytes, offset, oggCapture)) {
			return Number(view.getBigInt64(offset + 6, true));
		}
	}
	return 0;
}

/** In hertz, or 0 if the file is not Ogg Vorbis. */
export function oggSampleRate(bytes: Uint8Array): number {
	if (bytes.length < 64 || !matches(bytes, 0, oggCapture)) {
		return 0;
	}
	return sampleRate(bytes, new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength));
}

/** 0 if the file is not Ogg Vorbis. */
export function oggDurationSeconds(bytes: Uint8Array): number {
	const rate = oggSampleRate(bytes);
	if (rate === 0) {
		return 0;
	}
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	return Math.max(0, lastGranule(bytes, view)) / rate;
}
