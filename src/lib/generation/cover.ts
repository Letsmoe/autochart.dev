/** The level's cover picture, and the small copy of it that the stage's colours are taken from. */

const coverSize = 512;
const sampleSize = 48;

export interface Cover {
	fileName: string;
	bytes: Uint8Array;
	/** Red, green and blue from 0 to 1. */
	pixels: [number, number, number][];
}

function canvasContext(size: number): OffscreenCanvasRenderingContext2D {
	const context = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true });
	if (!context) {
		throw new Error('This browser cannot draw the cover.');
	}
	return context;
}

/** Fills the square with the middle of the picture. */
function drawCentred(
	context: OffscreenCanvasRenderingContext2D,
	picture: ImageBitmap | OffscreenCanvas
): void {
	const side = Math.min(picture.width, picture.height);
	const left = (picture.width - side) / 2;
	const top = (picture.height - side) / 2;
	const size = context.canvas.width;
	context.drawImage(picture, left, top, side, side, 0, 0, size, size);
}

function pixelsOf(picture: ImageBitmap | OffscreenCanvas): [number, number, number][] {
	const context = canvasContext(sampleSize);
	drawCentred(context, picture);
	const { data } = context.getImageData(0, 0, sampleSize, sampleSize);
	return Array.from({ length: sampleSize * sampleSize }, (_, index) => [
		data[index * 4] / 255,
		data[index * 4 + 1] / 255,
		data[index * 4 + 2] / 255
	]);
}

async function encode(
	context: OffscreenCanvasRenderingContext2D,
	type: string
): Promise<Uint8Array> {
	const blob = await context.canvas.convertToBlob({ type, quality: 0.92 });
	return new Uint8Array(await blob.arrayBuffer());
}

/** A gradient whose hue follows from the title, with the title on it. */
async function drawnCover(title: string): Promise<Cover> {
	const context = canvasContext(coverSize);
	const hue = Array.from(title).reduce((sum, letter) => sum + letter.charCodeAt(0) * 37, 0) % 360;
	const gradient = context.createLinearGradient(0, 0, coverSize, coverSize);
	gradient.addColorStop(0, `hsl(${hue}, 70%, 45%)`);
	gradient.addColorStop(1, `hsl(${(hue + 70) % 360}, 70%, 15%)`);
	context.fillStyle = gradient;
	context.fillRect(0, 0, coverSize, coverSize);
	const pixels = pixelsOf(context.canvas);
	context.fillStyle = 'white';
	context.font = 'bold 44px sans-serif';
	context.textAlign = 'center';
	context.textBaseline = 'middle';
	context.fillText(title, coverSize / 2, coverSize / 2, coverSize - 40);
	return { fileName: 'cover.png', bytes: await encode(context, 'image/png'), pixels };
}

export async function makeCover(title: string, picture: Blob | undefined): Promise<Cover> {
	if (!picture) {
		return drawnCover(title);
	}
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(picture);
	} catch {
		throw new Error('The cover picture could not be read.');
	}
	const context = canvasContext(coverSize);
	drawCentred(context, bitmap);
	const bytes = await encode(context, 'image/jpeg');
	return { fileName: 'cover.jpg', bytes, pixels: pixelsOf(bitmap) };
}
