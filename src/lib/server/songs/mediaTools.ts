/** What `fpcalc` (Chromaprint) and `ffmpeg` work out from the untrusted song and cover of an upload. */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLock } from '#lib/server/storage/lock.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import { runTool } from './runTool';

export interface SongSound {
	fingerprint: Uint32Array;
	durationSeconds: number;
}

const thumbnailPixels = 400;
const largestPicturePixels = 30_000_000;

/** One at a time, which bounds the memory all uploads together can take. */
const withToolLock = createLock();

function withInputFile<Result>(content: Uint8Array, run: (path: string) => Promise<Result>) {
	return withToolLock(async () => {
		const folder = await mkdtemp(join(tmpdir(), 'autochart-media-'));
		try {
			const path = join(folder, 'input');
			await writeFile(path, content);
			return await run(path);
		} finally {
			await rm(folder, { recursive: true, force: true });
		}
	});
}

/** Throws `ToolFailure` for a file that holds no sound or too little of it. */
export function listenTo(song: Uint8Array): Promise<SongSound> {
	return withInputFile(song, async (path) => {
		const length = ['-length', String(levelLimits.songSeconds)];
		const output = await runTool('fpcalc', ['-raw', '-json', ...length, path]);
		const { fingerprint, duration } = JSON.parse(output) as {
			fingerprint: number[];
			duration: number;
		};
		return { fingerprint: Uint32Array.from(fingerprint), durationSeconds: duration };
	});
}

function isPng(picture: Uint8Array): boolean {
	return picture[0] === 0x89 && picture[1] === 0x50;
}

/** A square JPEG of a PNG or JPEG cover. Throws `ToolFailure` for a broken picture. */
export function thumbnailOf(cover: Uint8Array): Promise<Uint8Array> {
	let format = 'jpeg_pipe';
	if (isPng(cover)) format = 'png_pipe';
	const size = `${thumbnailPixels}:${thumbnailPixels}`;
	return withInputFile(cover, async (path) => {
		const target = `${path}.jpg`;
		await runTool('ffmpeg', [
			...['-hide_banner', '-nostdin', '-loglevel', 'error', '-threads', '1'],
			...['-protocol_whitelist', 'file', '-max_pixels', String(largestPicturePixels)],
			...['-f', format, '-i', path, '-frames:v', '1', '-map_metadata', '-1'],
			...['-vf', `scale=${size}:force_original_aspect_ratio=increase,crop=${size}`],
			...['-pix_fmt', 'yuvj420p', '-c:v', 'mjpeg', '-q:v', '3', '-f', 'image2', target]
		]);
		return readFile(target);
	});
}
