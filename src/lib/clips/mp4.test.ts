import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { movieParts, type EncodedSample } from './mp4';

/** Real AAC frames of a second of tone, taken apart from what `ffmpeg` makes. */
function toneFrames(): EncodedSample[] {
	const stream = execFileSync('ffmpeg', [
		...['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=1'],
		...['-ac', '2', '-c:a', 'aac', '-f', 'adts', 'pipe:1']
	]);
	const frames: EncodedSample[] = [];
	let offset = 0;
	while (offset < stream.length) {
		const high = (stream[offset + 3] & 3) << 11;
		const length = high | (stream[offset + 4] << 3) | (stream[offset + 5] >> 5);
		const data = stream.subarray(offset + 7, offset + length);
		const presentation = frames.length * 1024;
		frames.push({ data, presentation, duration: 1024, isKey: true });
		offset += length;
	}
	return frames;
}

function probed(parts: Uint8Array[]): Record<string, string>[] {
	const directory = mkdtempSync(join(tmpdir(), 'mp4-'));
	const file = join(directory, 'clip.mp4');
	writeFileSync(file, Buffer.concat(parts));
	const result = execFileSync('ffprobe', [
		...['-v', 'error', '-show_streams', '-of', 'json', file]
	]).toString();
	execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-']);
	expect(readFileSync(file).subarray(4, 8).toString()).toBe('ftyp');
	rmSync(directory, { recursive: true });
	const { streams } = JSON.parse(result) as { streams: Record<string, string>[] };
	return streams;
}

describe('movieParts', () => {
	it('writes sound that players read, as long as asked for', () => {
		const samples = toneFrames();
		const configuration = new Uint8Array([0x11, 0x90]);
		const audio = { sampleRate: 48_000, channelCount: 2, configuration, samples, leadIn: 1024 };
		const [stream] = probed(movieParts({ seconds: 1, audio }));
		expect(stream.codec_name).toBe('aac');
		expect(Number(stream.duration)).toBeCloseTo(1, 2);
	});

	it('puts the index in front of the data', () => {
		const samples = toneFrames();
		const configuration = new Uint8Array([0x11, 0x90]);
		const audio = { sampleRate: 48_000, channelCount: 2, configuration, samples, leadIn: 0 };
		const [start, index, data] = movieParts({ seconds: 1, audio });
		expect(Buffer.from(start.subarray(4, 8)).toString()).toBe('ftyp');
		expect(Buffer.from(index.subarray(4, 8)).toString()).toBe('moov');
		expect(Buffer.from(data.subarray(4, 8)).toString()).toBe('mdat');
	});
});
