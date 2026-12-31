/**
 * Synthesises the songs of the lessons into `static/learn/`. Needs ffmpeg with libvorbis.
 *
 *     bun tools/makeLessonMusic.ts [folder for WAV copies]
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { songs, type Song, type Tone } from '../src/lib/learn/songs.ts';

const sampleRate = 44100;
const tailSeconds = 1;
const peak = 0.85;

/** One sample of a sound, by the seconds since its start. */
type Voice = (seconds: number) => number;

let noiseState = 1;

/** Repeatable, so that the files only change with the music. */
function noise(): number {
	noiseState = (noiseState * 48271) % 2147483647;
	return (noiseState / 2147483647) * 2 - 1;
}

function frequencyOf(pitch: number): number {
	return 440 * 2 ** ((pitch - 69) / 12);
}

function sine(frequency: number, seconds: number): number {
	return Math.sin(2 * Math.PI * frequency * seconds);
}

const kick: Voice = (seconds) => {
	const phase = 48 * seconds + (110 / 28) * (1 - Math.exp(-seconds * 28));
	return Math.sin(2 * Math.PI * phase) * Math.exp(-seconds * 11);
};

const snare: Voice = (seconds) => {
	const body = sine(190, seconds) * Math.exp(-seconds * 22);
	return 0.5 * body + 0.55 * noise() * Math.exp(-seconds * 20);
};

function highNoise(decay: number): Voice {
	let previous = 0;
	return (seconds) => {
		const next = noise();
		const high = next - previous;
		previous = next;
		return high * 0.5 * Math.exp(-seconds * decay);
	};
}

/** Fades in and out, so that no tone clicks. */
function envelope(seconds: number, lengthSeconds: number, attack: number): number {
	const rising = Math.min(1, seconds / attack);
	const falling = Math.min(1, Math.max(0, lengthSeconds - seconds) / 0.06);
	return rising * falling;
}

function bass(frequency: number, lengthSeconds: number): Voice {
	return (seconds) => {
		const wave = sine(frequency, seconds) + 0.3 * sine(frequency * 2, seconds);
		return wave * envelope(seconds, lengthSeconds, 0.005);
	};
}

function lead(frequency: number, lengthSeconds: number): Voice {
	return (seconds) => {
		const wave =
			sine(frequency, seconds) +
			0.35 * sine(frequency * 2, seconds) +
			0.15 * sine(frequency * 3, seconds);
		const pluck = 0.45 + 0.55 * Math.exp(-seconds * 4);
		return wave * pluck * envelope(seconds, lengthSeconds, 0.006);
	};
}

function pad(frequency: number, lengthSeconds: number): Voice {
	return (seconds) => {
		const wave = sine(frequency, seconds) + sine(frequency * 1.004, seconds);
		return wave * envelope(seconds, lengthSeconds, 0.25);
	};
}

function add(track: Float32Array, voice: Voice, start: number, length: number, gain: number): void {
	const first = Math.round(start * sampleRate);
	const count = Math.min(track.length - first, Math.round(length * sampleRate));
	for (let index = 0; index < count; index++) {
		track[first + index] += voice(index / sampleRate) * gain;
	}
}

interface Mix {
	track: Float32Array;
	beatSeconds: number;
}

function addHits(
	mix: Mix,
	beats: number[],
	voice: () => Voice,
	length: number,
	gain: number
): void {
	for (const beat of beats) {
		add(mix.track, voice(), beat * mix.beatSeconds, length, gain);
	}
}

function addTones(
	mix: Mix,
	tones: Tone[],
	voice: (frequency: number, lengthSeconds: number) => Voice,
	gain: number
): void {
	for (const tone of tones) {
		const length = tone.beats * mix.beatSeconds;
		const sound = voice(frequencyOf(tone.pitch), length);
		add(mix.track, sound, tone.beat * mix.beatSeconds, length, gain);
	}
}

function synthesise(song: Song): Float32Array {
	const beatSeconds = 60 / song.beatsPerMinute;
	const length = Math.ceil((song.beats * beatSeconds + tailSeconds) * sampleRate);
	const mix = { track: new Float32Array(length), beatSeconds };
	addHits(mix, song.kick, () => kick, 0.4, 0.9);
	addHits(mix, song.snare, () => snare, 0.25, 0.55);
	addHits(mix, song.hat, () => highNoise(70), 0.08, 0.2);
	addHits(mix, song.crash, () => highNoise(3.5), 1.2, 0.28);
	addTones(mix, song.bass, bass, 0.28);
	addTones(mix, song.chords, pad, 0.035);
	addTones(mix, song.lead, lead, 0.2);
	return mix.track;
}

/** 16 bit mono. */
function wavOf(track: Float32Array): Buffer {
	const loudest = track.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
	const data = Buffer.alloc(track.length * 2);
	track.forEach((sample, index) => {
		data.writeInt16LE(Math.round((sample / loudest) * peak * 32767), index * 2);
	});
	const header = Buffer.alloc(44);
	header.write('RIFF', 0);
	header.writeUInt32LE(36 + data.length, 4);
	header.write('WAVEfmt ', 8);
	header.writeUInt32LE(16, 16);
	header.writeUInt16LE(1, 20);
	header.writeUInt16LE(1, 22);
	header.writeUInt32LE(sampleRate, 24);
	header.writeUInt32LE(sampleRate * 2, 28);
	header.writeUInt16LE(2, 32);
	header.writeUInt16LE(16, 34);
	header.write('data', 36);
	header.writeUInt32LE(data.length, 40);
	return Buffer.concat([header, data]);
}

function encode(wav: string, ogg: string): void {
	const options = ['-y', '-loglevel', 'error', '-i', wav, '-map_metadata', '-1'];
	const result = spawnSync('ffmpeg', [...options, '-c:a', 'libvorbis', '-q:a', '3', ogg], {
		stdio: 'inherit'
	});
	if (result.status !== 0) {
		throw new Error(`ffmpeg could not write ${ogg}.`);
	}
}

const target = join(import.meta.dirname, '..', 'static', 'learn');
const scratch = mkdtempSync(join(tmpdir(), 'lesson-music-'));
const wavFolder = process.argv[2] || scratch;
mkdirSync(target, { recursive: true });
mkdirSync(wavFolder, { recursive: true });
for (const song of Object.values(songs)) {
	const wav = join(wavFolder, `${song.id}.wav`);
	writeFileSync(wav, wavOf(synthesise(song)));
	encode(wav, join(target, `${song.id}.ogg`));
}
rmSync(scratch, { recursive: true });
