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
