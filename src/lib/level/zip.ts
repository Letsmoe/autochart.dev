/** Zip archives with limits against hostile files. */
import { Inflate, zipSync, type Zippable } from 'fflate';
import { LevelError } from './errors';

/** `entryBytes` and `totalBytes` are unpacked sizes. */
export interface ZipLimits {
	archiveBytes: number;
	entries: number;
	entryBytes: number;
	totalBytes: number;
}

export const levelLimits: ZipLimits = {
	archiveBytes: 40 * 1024 * 1024,
	entries: 200,
	entryBytes: 80 * 1024 * 1024,
	totalBytes: 200 * 1024 * 1024
};

const endSignature = 0x06054b50;
const centralSignature = 0x02014b50;
const localSignature = 0x04034b50;
const endLength = 22;
const maxCommentLength = 0xffff;
const stored = 0;
const deflated = 8;
const encryptedFlag = 1;
// Compressed input is fed to the inflater in slices, so a bomb is noticed before it has grown far.
const inflateSliceBytes = 16 * 1024;

interface Entry {
	name: string;
	method: number;
	compressedSize: number;
	size: number;
	headerOffset: number;
}

const damaged = () => new LevelError('This zip file is damaged.');

/**
 * The files of an archive by their paths, with a folder around all of them left out: the one holding Info.dat,
 * if there is one, and then nothing outside it. Throws LevelError.
 */
export function unzip(
	archive: Uint8Array,
	limits: ZipLimits = levelLimits
): Map<string, Uint8Array> {
	if (archive.length > limits.archiveBytes) {
		throw new LevelError('The level is larger than 40 MB.');
	}
	const entries = readDirectory(archive, limits).filter((entry) => !entry.name.endsWith('/'));
	entries.forEach((entry) => checkPath(entry.name));
	const files = new Map<string, Uint8Array>();
	let remaining = limits.totalBytes;
	for (const entry of entries) {
		const content = readEntry(archive, entry, Math.min(remaining, limits.entryBytes));
		remaining -= content.length;
		files.set(entry.name, content);
	}
	return withoutCommonFolder(files);
}

export function zip(files: Map<string, Uint8Array>): Uint8Array {
	const contents: Zippable = {};
	for (const [name, content] of files) {
		contents[name] = [content, { level: compressionLevel(name) }];
	}
	return zipSync(contents);
}

/** Songs and pictures are compressed already. */
function compressionLevel(name: string): 0 | 6 {
	if (/\.(egg|ogg|jpe?g|png|mp4|webm)$/i.test(name)) {
		return 0;
	}
	return 6;
}

function findEnd(view: DataView): number {
	const lowest = Math.max(0, view.byteLength - endLength - maxCommentLength);
	for (let offset = view.byteLength - endLength; offset >= lowest; offset--) {
		if (view.getUint32(offset, true) === endSignature) {
			return offset;
		}
	}
	throw new LevelError('This is not a zip file.');
}

// The numeric offsets below are the field positions of the zip format's records.
function readDirectory(archive: Uint8Array, limits: ZipLimits): Entry[] {
	const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
	const end = findEnd(view);
	const count = view.getUint16(end + 10, true);
	if (count > limits.entries) {
		throw new LevelError('The zip file holds too many files.');
	}
	let offset = view.getUint32(end + 16, true);
	const entries: Entry[] = [];
	for (let index = 0; index < count; index++) {
		if (offset + 46 > archive.length || view.getUint32(offset, true) !== centralSignature) {
			throw damaged();
		}
		if (view.getUint16(offset + 8, true) & encryptedFlag) {
			throw new LevelError('Encrypted zip files cannot be read.');
		}
		const nameLength = view.getUint16(offset + 28, true);
		const nameBytes = archive.subarray(offset + 46, offset + 46 + nameLength);
		entries.push({
			name: new TextDecoder().decode(nameBytes),
			method: view.getUint16(offset + 10, true),
			compressedSize: view.getUint32(offset + 20, true),
			size: view.getUint32(offset + 24, true),
			headerOffset: view.getUint32(offset + 42, true)
		});
		offset +=
			46 + nameLength + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
	}
	return entries;
}

function checkPath(path: string): void {
	const parts = path.split('/');
	const isUnsafe =
		path.startsWith('/') ||
		path.includes('\\') ||
		path.includes(':') ||
		path.includes('\0') ||
		parts.includes('..');
	if (isUnsafe) {
		throw new LevelError('The zip file holds a file with an unsafe path.');
	}
}

function compressedContent(archive: Uint8Array, entry: Entry): Uint8Array {
	const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
	const header = entry.headerOffset;
	if (header + 30 > archive.length || view.getUint32(header, true) !== localSignature) {
		throw damaged();
	}
	const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
	if (start + entry.compressedSize > archive.length) {
		throw damaged();
	}
	return archive.subarray(start, start + entry.compressedSize);
}

function readEntry(archive: Uint8Array, entry: Entry, maxBytes: number): Uint8Array {
	const content = compressedContent(archive, entry);
	if (entry.size > maxBytes || (entry.method === stored && content.length > maxBytes)) {
		throw new LevelError('The level unpacks to more than is allowed.');
	}
	if (entry.method === stored) {
		return content.slice();
	}
	if (entry.method !== deflated) {
		throw new LevelError('The zip file uses a compression that cannot be read.');
	}
	return inflate(content, maxBytes);
}

function inflate(content: Uint8Array, maxBytes: number): Uint8Array {
	const chunks: Uint8Array[] = [];
	let length = 0;
	const inflater = new Inflate((chunk) => {
		length += chunk.length;
		if (length > maxBytes) {
			throw new LevelError('The level unpacks to more than is allowed.');
		}
		chunks.push(chunk);
	});
	try {
		for (let start = 0; start < content.length; start += inflateSliceBytes) {
			const end = start + inflateSliceBytes;
			inflater.push(content.subarray(start, end), end >= content.length);
		}
	} catch (failure) {
		if (failure instanceof LevelError) {
			throw failure;
		}
		throw damaged();
	}
	return joined(chunks, length);
}

function joined(chunks: Uint8Array[], length: number): Uint8Array {
	const result = new Uint8Array(length);
	let offset = 0;
	for (const chunk of chunks) {
		result.set(chunk, offset);
		offset += chunk.length;
	}
	return result;
}

function withoutCommonFolder(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
	const info = [...files.keys()].find((name) => /(^|\/)info\.dat$/i.test(name));
	if (info === undefined) {
		return files;
	}
	const folder = info.slice(0, info.lastIndexOf('/') + 1);
	const inside = [...files].filter(([name]) => name.startsWith(folder));
	return new Map(inside.map(([name, content]) => [name.slice(folder.length), content]));
}
