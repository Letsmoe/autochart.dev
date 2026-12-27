/** A small copy of a level's cover for lists. */
import type { Level } from '#lib/level/index.ts';

const sidePixels = 320;
const quality = 0.8;

const known = new WeakMap<Uint8Array, Promise<Blob | undefined>>();

async function drawnSmall(cover: Uint8Array): Promise<Blob | undefined> {
	try {
		const picture = await createImageBitmap(new Blob([cover as BlobPart]));
		const side = Math.min(picture.width, picture.height);
		const canvas = new OffscreenCanvas(sidePixels, sidePixels);
		const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
		const [left, top] = [(picture.width - side) / 2, (picture.height - side) / 2];
		context.drawImage(picture, left, top, side, side, 0, 0, sidePixels, sidePixels);
		picture.close();
		return await canvas.convertToBlob({ type: 'image/jpeg', quality });
	} catch {
		// A picture the browser cannot read; lists then draw a cover of their own
		return undefined;
	}
}

export async function smallCoverOf(level: Level): Promise<Blob | undefined> {
	const cover = level.files.get(level.info.coverFileName);
	if (cover === undefined) {
		return undefined;
	}
	const drawn = known.get(cover) || drawnSmall(cover);
	known.set(cover, drawn);
	return drawn;
}
