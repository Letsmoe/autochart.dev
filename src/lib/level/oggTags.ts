/**
 * Removes what a song file says about itself: the Vorbis comment header, which holds tags and embedded pictures,
 * and any stream besides the Vorbis one. The audio stays as it is.
 */

interface Page {
	flags: number;
	granule: bigint;
	serial: number;
	lacing: Uint8Array;
	body: Uint8Array;
}

const capture = [79, 103, 103, 83];
const headerLength = 27;
const continuedFlag = 1;
const firstPageFlag = 2;
const maxSegments = 255;
const headerPacketCount = 3;
// "\x03vorbis", an empty vendor, no comments and the framing bit.
const emptyComment = [3, 118, 111, 114, 98, 105, 115, 0, 0, 0, 0, 0, 0, 0, 0, 1];
const identification = [1, 118, 111, 114, 98, 105, 115];

const checksumTable = Array.from({ length: 256 }, (_, index) => {
	let value = index << 24;
	for (let bit = 0; bit < 8; bit++) {
		const carry = value & 0x80000000;
		value <<= 1;
		if (carry) {
			value ^= 0x04c11db7;
		}
	}
	return value >>> 0;
});

/** Ogg's CRC-32, which is not the zip one. A page's checksum field has to be zero while it is computed. */
function checksum(bytes: Uint8Array): number {
	let value = 0;
	for (const byte of bytes) {
		value = ((value << 8) ^ checksumTable[(value >>> 24) ^ byte]) >>> 0;
	}
	return value;
}

function startsWith(bytes: Uint8Array, offset: number, pattern: number[]): boolean {
	return pattern.every((value, index) => bytes[offset + index] === value);
}

export function isOggVorbis(bytes: Uint8Array): boolean {
	return (
		bytes.length > headerLength &&
		startsWith(bytes, 0, capture) &&
		vorbisSerial(readPages(bytes)) !== undefined
	);
}

/** Stops at the first byte that is not part of a whole page, which drops anything appended. */
function readPages(bytes: Uint8Array): Page[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const pages: Page[] = [];
	let offset = 0;
	while (offset + headerLength <= bytes.length && startsWith(bytes, offset, capture)) {
		const segments = bytes[offset + 26];
		const bodyStart = offset + headerLength + segments;
		const lacing = bytes.subarray(offset + headerLength, bodyStart);
		const end = bodyStart + lacing.reduce((sum, length) => sum + length, 0);
		if (end > bytes.length) {
			break;
		}
		pages.push({
			flags: bytes[offset + 5],
			granule: view.getBigInt64(offset + 6, true),
			serial: view.getUint32(offset + 14, true),
			lacing,
			body: bytes.subarray(bodyStart, end)
		});
		offset = end;
	}
	return pages;
}

function vorbisSerial(pages: Page[]): number | undefined {
	const first = pages.find(
		(page) => page.flags & firstPageFlag && startsWith(page.body, 0, identification)
	);
	return first?.serial;
}

/** The three header packets and the number of pages they fill. */
function headerPackets(pages: Page[]): { packets: Uint8Array[]; pageCount: number } {
	const packets: Uint8Array[] = [];
	let parts: Uint8Array[] = [];
	let pageCount = 0;
	while (packets.length < headerPacketCount && pageCount < pages.length) {
		const page = pages[pageCount];
		let offset = 0;
		for (const length of page.lacing) {
			parts.push(page.body.subarray(offset, offset + length));
			offset += length;
			if (length < maxSegments) {
				packets.push(joined(parts));
				parts = [];
			}
		}
		pageCount++;
	}
	return { packets, pageCount };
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

/** A packet ends with the first segment shorter than 255 bytes, which may be empty. */
function lacingOf(packet: Uint8Array): number[] {
	const full = Math.floor(packet.length / maxSegments);
	return [...new Array<number>(full).fill(maxSegments), packet.length % maxSegments];
}

/** Lays packets out on new pages, which hold no audio and so have the granule position 0. */
function pagesOf(packets: Uint8Array[], serial: number): Page[] {
	const lacing = packets.flatMap(lacingOf);
	const body = joined(packets);
	const pages: Page[] = [];
	let offset = 0;
	for (let first = 0; first < lacing.length; first += maxSegments) {
		const own = lacing.slice(first, first + maxSegments);
		const length = own.reduce((sum, value) => sum + value, 0);
		let flags = 0;
		if (first > 0 && lacing[first - 1] === maxSegments) {
			flags = continuedFlag;
		}
		pages.push({
			flags,
			granule: 0n,
			serial,
			lacing: Uint8Array.from(own),
			body: body.subarray(offset, offset + length)
		});
		offset += length;
	}
	return pages;
}

function pageBytes(page: Page, sequence: number): Uint8Array {
	const bytes = new Uint8Array(headerLength + page.lacing.length + page.body.length);
	const view = new DataView(bytes.buffer);
	bytes.set(capture);
	bytes[5] = page.flags;
	view.setBigInt64(6, page.granule, true);
	view.setUint32(14, page.serial, true);
	view.setUint32(18, sequence, true);
	bytes[26] = page.lacing.length;
	bytes.set(page.lacing, headerLength);
	bytes.set(page.body, headerLength + page.lacing.length);
	view.setUint32(22, checksum(bytes), true);
	return bytes;
}

/** Undefined if the file is not Ogg Vorbis. */
export function withoutSongTags(bytes: Uint8Array): Uint8Array | undefined {
	const all = readPages(bytes);
	const serial = vorbisSerial(all);
	if (serial === undefined) {
		return undefined;
	}
	const pages = all.filter((page) => page.serial === serial);
	const { packets, pageCount } = headerPackets(pages);
	if (packets.length !== headerPacketCount) {
		return undefined;
	}
	const [first, , setup] = packets;
	const [identificationPage] = pagesOf([first], serial);
	identificationPage.flags = firstPageFlag;
	const headers = [identificationPage, ...pagesOf([Uint8Array.from(emptyComment), setup], serial)];
	const rewritten = [...headers, ...pages.slice(pageCount)];
	return joined(rewritten.map(pageBytes));
}
