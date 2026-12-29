/** What `fpcalc` (Chromaprint) and `ffmpeg` work out from the untrusted song and cover of an upload. */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLock } from '#lib/server/storage/lock.ts';
import { levelLimits } from '#lib/shared/catalogue.ts';
import { picturePixels } from '#lib/shared/profiles.ts';
import { stagePicture } from '#lib/shared/stages.ts';
import { runTool } from './runTool';

export interface SongSound {
	fingerprint: Uint32Array;
	durationSeconds: number;
}

export const thumbnailPixels = 400;
const webpEncoding = ['-c:v', 'libwebp', '-quality', '85', '-f', 'webp'];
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

interface CroppedPicture {
	/** The demuxer for the input, so that ffmpeg does not guess. */
	inputFormat: string;
	width: number;
	height: number;
	extension: string;
	encoding: string[];
}

/** Writes the picture anew, cropped to the size and without metadata. */
function croppedTo(picture: Uint8Array, cropped: CroppedPicture): Promise<Uint8Array> {
	const { inputFormat, width, height, extension, encoding } = cropped;
	const size = `${width}:${height}`;
	return withInputFile(picture, async (path) => {
		const target = `${path}.${extension}`;
		await runTool('ffmpeg', [
			...['-hide_banner', '-nostdin', '-loglevel', 'error', '-threads', '1'],
			...['-protocol_whitelist', 'file', '-max_pixels', String(largestPicturePixels)],
			...['-f', inputFormat, '-i', path, '-frames:v', '1', '-map_metadata', '-1'],
			...['-vf', `scale=${size}:force_original_aspect_ratio=increase,crop=${size}`],
			...encoding,
			target
		]);
		return readFile(target);
	});
}

/** A square JPEG of a PNG or JPEG cover. Throws `ToolFailure` for a broken picture. */
export function thumbnailOf(cover: Uint8Array): Promise<Uint8Array> {
	let inputFormat = 'jpeg_pipe';
	if (isPng(cover)) inputFormat = 'png_pipe';
	const encoding = ['-pix_fmt', 'yuvj420p', '-c:v', 'mjpeg', '-q:v', '3', '-f', 'image2'];
	const size = { width: thumbnailPixels, height: thumbnailPixels };
	return croppedTo(cover, { inputFormat, ...size, extension: 'jpg', encoding });
}

function startsWith(content: Uint8Array, mark: string, offset = 0): boolean {
	return [...mark].every((letter, index) => content[offset + index] === letter.charCodeAt(0));
}

/** By the first bytes; nothing for what is not a PNG, JPEG or WebP picture. */
export function pictureFormatOf(picture: Uint8Array): string | undefined {
	if (startsWith(picture, '\x89PNG')) return 'png_pipe';
	if (startsWith(picture, '\xff\xd8\xff')) return 'jpeg_pipe';
	if (startsWith(picture, 'RIFF') && startsWith(picture, 'WEBP', 8)) return 'webp_pipe';
	return undefined;
}

/** A small square WebP, which no other stored file can equal. Throws `ToolFailure` for a broken picture. */
export function profilePictureOf(picture: Uint8Array, inputFormat: string): Promise<Uint8Array> {
	const size = { width: picturePixels, height: picturePixels };
	return croppedTo(picture, { inputFormat, ...size, extension: 'webp', encoding: webpEncoding });
}

/** The WebP of a saved stage. Throws `ToolFailure` for a broken picture. */
export function stagePictureOf(picture: Uint8Array, inputFormat: string): Promise<Uint8Array> {
	const encoding = webpEncoding;
	return croppedTo(picture, { inputFormat, ...stagePicture, extension: 'webp', encoding });
}
