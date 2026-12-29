/** What the editor works out from the song and the cover, in the browser. */
import type { Level } from '#lib/level/index.ts';

export const peaksPerSecond = 100;

/** The loudest sample of every hundredth of a second, from 0 to 1. */
export async function waveformOf(song: Uint8Array): Promise<Float32Array> {
	const context = new OfflineAudioContext(1, 1, 44_100);
	const audio = await context.decodeAudioData(song.slice().buffer);
	const samples = audio.getChannelData(0);
	const length = audio.sampleRate / peaksPerSecond;
	const peaks = new Float32Array(Math.ceil(samples.length / length));
	for (let peak = 0; peak < peaks.length; peak++) {
		const window = samples.subarray(Math.floor(peak * length), Math.floor((peak + 1) * length));
		peaks[peak] = window.reduce((loudest, sample) => Math.max(loudest, Math.abs(sample)), 0);
	}
	return peaks;
}

export interface Section {
	seconds: number;
	name: string;
}

const sectionSeconds = 4;
const loudnessStep = 0.18;

function average(values: Float32Array): number {
	return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Splits where the song gets clearly louder or quieter. */
export function sectionsOfSound(peaks: Float32Array): Section[] {
	const length = sectionSeconds * peaksPerSecond;
	const count = Math.floor(peaks.length / length);
	const loudness = Array.from({ length: count }, (_, index) =>
		average(peaks.subarray(index * length, (index + 1) * length))
	);
	const loudest = Math.max(...loudness, 0.0001);
	const sections: Section[] = [];
	let level = -1;
	loudness.forEach((value, index) => {
		const share = value / loudest;
		if (Math.abs(share - level) < loudnessStep) {
			return;
		}
		level = share;
		sections.push({ seconds: index * sectionSeconds, name: `Part ${sections.length + 1}` });
	});
	return sections;
}

export interface Rgb {
	r: number;
	g: number;
	b: number;
}

async function pixelsOf(picture: Uint8Array, size: number): Promise<Uint8ClampedArray> {
	const bitmap = await createImageBitmap(new Blob([picture as BlobPart]));
	const canvas = new OffscreenCanvas(size, size);
	const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
	context.drawImage(bitmap, 0, 0, size, size);
	bitmap.close();
	return context.getImageData(0, 0, size, size).data;
}

interface HueBucket {
	weight: number;
	sum: [number, number, number];
}

const hueBuckets = 12;

function hueOf(red: number, green: number, blue: number): number {
	const angle = Math.atan2(Math.sqrt(3) * (green - blue), 2 * red - green - blue);
	const turns = angle / (2 * Math.PI);
	return Math.floor((turns + 1) * hueBuckets + 0.5) % hueBuckets;
}

function addPixel(buckets: HueBucket[], red: number, green: number, blue: number): void {
	const strongest = Math.max(red, green, blue);
	const colorfulness = strongest - Math.min(red, green, blue);
	if (colorfulness < 0.15) {
		return;
	}
	const bucket = buckets[hueOf(red, green, blue)];
	bucket.weight += colorfulness;
	bucket.sum[0] += (red / strongest) * colorfulness;
	bucket.sum[1] += (green / strongest) * colorfulness;
	bucket.sum[2] += (blue / strongest) * colorfulness;
}

/** Up to four colours that stand out in a picture, made bright enough for lights. */
export async function coverColors(picture: Uint8Array): Promise<Rgb[]> {
	const pixels = await pixelsOf(picture, 48);
	const buckets: HueBucket[] = Array.from({ length: hueBuckets }, () => ({
		weight: 0,
		sum: [0, 0, 0]
	}));
	for (let index = 0; index < pixels.length; index += 4) {
		addPixel(buckets, pixels[index] / 255, pixels[index + 1] / 255, pixels[index + 2] / 255);
	}
	const strong = buckets
		.filter((bucket) => bucket.weight > 1)
		.sort((first, second) => second.weight - first.weight);
	return strong.slice(0, 4).map(({ weight, sum }) => ({
		r: sum[0] / weight,
		g: sum[1] / weight,
		b: sum[2] / weight
	}));
}

const coverSize = 512;
const maxCoverBytes = 1_000_000;

/** A cover the level format takes: PNG or JPEG of modest size, or a square JPEG made of it. */
export async function coverFile(file: File): Promise<{ name: string; bytes: Uint8Array }> {
	const bitmap = await createImageBitmap(file);
	const fits = file.size <= maxCoverBytes && ['image/png', 'image/jpeg'].includes(file.type);
	if (fits && bitmap.width === bitmap.height) {
		bitmap.close();
		let name = 'cover.png';
		if (file.type === 'image/jpeg') {
			name = 'cover.jpg';
		}
		return { name, bytes: new Uint8Array(await file.arrayBuffer()) };
	}
	const canvas = new OffscreenCanvas(coverSize, coverSize);
	const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
	const side = Math.min(bitmap.width, bitmap.height);
	const [left, top] = [(bitmap.width - side) / 2, (bitmap.height - side) / 2];
	context.drawImage(bitmap, left, top, side, side, 0, 0, coverSize, coverSize);
	bitmap.close();
	const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
	return { name: 'cover.jpg', bytes: new Uint8Array(await blob.arrayBuffer()) };
}

/** The level with this picture in place of its cover. Rejects if the browser cannot read it. */
export async function withCover(level: Level, picture: File): Promise<Level> {
	const { name, bytes } = await coverFile(picture);
	const replaced = [level.info.coverFileName, name];
	const kept = [...level.files].filter(([other]) => !replaced.includes(other));
	return {
		...level,
		info: { ...level.info, coverFileName: name },
		files: new Map([...kept, [name, bytes]])
	};
}
