/** Songs made up for tests, with `ffmpeg`. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const sampleRate = 11_025;
const chordSeconds = 0.25;
const encoded = new Map<string, Uint8Array>();

/** Numbers from 0 to 1, the same ones for the same name. */
function numbersFor(name: string): () => number {
	let state = createHash('sha256').update(name).digest().readUInt32LE();
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
	};
}

function chordSample(frequencies: number[], seconds: number): number {
	const tones = frequencies.map((frequency) => Math.sin(2 * Math.PI * frequency * seconds));
	const fade = Math.exp(-4 * (seconds % chordSeconds));
	return (tones.reduce((sum, tone) => sum + tone, 0) / tones.length) * fade;
}

/** Four chords a second, chosen by the name. */
function samplesOf(name: string, songSeconds: number): Int16Array {
	const next = numbersFor(name);
	const chords = Array.from({ length: Math.ceil(songSeconds / chordSeconds) }, () =>
		Array.from({ length: 3 }, () => 110 * 2 ** (Math.floor(next() * 48) / 12))
	);
	return Int16Array.from({ length: songSeconds * sampleRate }, (_, index) => {
		const seconds = index / sampleRate;
		return 20_000 * chordSample(chords[Math.floor(seconds / chordSeconds)], seconds);
	});
}

/** An Ogg Vorbis file. Another name gives another song, the same name always the same file. */
export function makeSong(name: string, songSeconds = 30): Uint8Array {
	const key = `${songSeconds} ${name}`;
	const known = encoded.get(key);
	if (known) return known;
	const song = execFileSync(
		'ffmpeg',
		[
			...['-v', 'error', '-f', 's16le', '-ar', String(sampleRate), '-ac', '1', '-i', 'pipe:0'],
			...['-c:a', 'libvorbis', '-fflags', '+bitexact', '-flags:a', '+bitexact'],
			...['-map_metadata', '-1', '-f', 'ogg', 'pipe:1']
		],
		{ input: new Uint8Array(samplesOf(name, songSeconds).buffer) }
	);
	encoded.set(key, new Uint8Array(song));
	return new Uint8Array(song);
}

/** Another file with the same recording: quieter, without its first two seconds and in a lower quality. */
export function alteredCopy(song: Uint8Array): Uint8Array {
	const copy = execFileSync(
		'ffmpeg',
		[
			...['-v', 'error', '-i', 'pipe:0', '-af', 'atrim=start=2,asetpts=PTS-STARTPTS,volume=0.6'],
			...['-c:a', 'libvorbis', '-q:a', '1', '-f', 'ogg', 'pipe:1']
		],
		{ input: song }
	);
	return new Uint8Array(copy);
}
