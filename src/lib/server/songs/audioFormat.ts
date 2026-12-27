/** Which kinds of song files the mod can read, told by how they begin. */

/** A mark at a place near the start of the file. */
interface Mark {
	offset: number;
	text: string;
	extension: string;
}

const marks: Mark[] = [
	{ offset: 0, text: 'ID3', extension: '.mp3' },
	{ offset: 0, text: 'OggS', extension: '.ogg' },
	{ offset: 0, text: 'fLaC', extension: '.flac' },
	{ offset: 8, text: 'WAVE', extension: '.wav' },
	{ offset: 4, text: 'ftyp', extension: '.m4a' }
];

/** An MP3 without a tag at its start begins with a frame of layer III. */
function isBareMp3(file: Uint8Array): boolean {
	return file[0] === 0xff && (file[1] & 0xe6) === 0xe2;
}

/** With the dot; undefined for anything that is no song. */
export function songExtension(file: Uint8Array): string | undefined {
	const start = String.fromCharCode(...file.subarray(0, 16));
	const mark = marks.find(({ offset, text }) => start.startsWith(text, offset));
	if (mark) return mark.extension;
	if (isBareMp3(file)) return '.mp3';
	return undefined;
}
