/** The spectrogram as pictures that the timeline stretches to its zoom. */
import { framesPerSecond, rowCount, type Spectrogram } from './spectrogram';

/** Browsers limit how wide a picture may be, so a song is cut into several. */
const framesPerTile = 2048;

export interface SpectrogramTile {
	picture: OffscreenCanvas;
	startSeconds: number;
	endSeconds: number;
}

type Color = [number, number, number];

/** From silent to loud, each brighter than the one before. */
const colorStops: Color[] = [
	[8, 11, 22],
	[36, 34, 104],
	[134, 32, 142],
	[255, 72, 120],
	[255, 178, 92],
	[255, 246, 200]
];

/** Above 1, so that beats stand out from what sounds all the time. */
const contrast = 1.9;

function colorOf(level: number): Color {
	const place = (level / 255) ** contrast * (colorStops.length - 1);
	const below = Math.min(colorStops.length - 2, Math.floor(place));
	const [from, to] = [colorStops[below], colorStops[below + 1]];
	return from.map((part, index) => part + (to[index] - part) * (place - below)) as Color;
}

const levelColors = Array.from({ length: 256 }, (_, level) => colorOf(level));

function tileFrom({ frameCount, levels }: Spectrogram, firstFrame: number): SpectrogramTile {
	const width = Math.min(framesPerTile, frameCount - firstFrame);
	const image = new ImageData(width, rowCount);
	for (let pixel = 0; pixel < width * rowCount; pixel++) {
		const frame = firstFrame + (pixel % width);
		const row = rowCount - 1 - Math.floor(pixel / width);
		image.data.set([...levelColors[levels[frame * rowCount + row]], 255], pixel * 4);
	}
	const picture = new OffscreenCanvas(width, rowCount);
	const context = picture.getContext('2d') as OffscreenCanvasRenderingContext2D;
	context.putImageData(image, 0, 0);
	return {
		picture,
		startSeconds: firstFrame / framesPerSecond,
		endSeconds: (firstFrame + width) / framesPerSecond
	};
}

export function spectrogramTiles(spectrogram: Spectrogram): SpectrogramTile[] {
	const count = Math.ceil(spectrogram.frameCount / framesPerTile);
	return Array.from({ length: count }, (_, index) => tileFrom(spectrogram, index * framesPerTile));
}
