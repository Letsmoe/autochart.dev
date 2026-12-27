/** Which square of a picture is kept: moved around and zoomed into, but never beyond its edges. */

export interface Crop {
	/** 1 keeps the largest square that fits. */
	zoom: number;
	/** The middle of the square, in the picture's pixels. */
	middleX: number;
	middleY: number;
}

export interface Size {
	width: number;
	height: number;
}

export interface Square {
	left: number;
	top: number;
	length: number;
}

export const mostZoom = 5;

function within(value: number, lowest: number, highest: number): number {
	return Math.min(highest, Math.max(lowest, value));
}

export function wholeCrop({ width, height }: Size): Crop {
	return { zoom: 1, middleX: width / 2, middleY: height / 2 };
}

/** The crop as far as it can be: zoomed no further than allowed and inside the picture. */
export function limitedCrop(picture: Size, { zoom, middleX, middleY }: Crop): Crop {
	const limitedZoom = within(zoom, 1, mostZoom);
	const half = Math.min(picture.width, picture.height) / limitedZoom / 2;
	return {
		zoom: limitedZoom,
		middleX: within(middleX, half, picture.width - half),
		middleY: within(middleY, half, picture.height - half)
	};
}

export function squareOf(picture: Size, crop: Crop): Square {
	const { zoom, middleX, middleY } = limitedCrop(picture, crop);
	const length = Math.min(picture.width, picture.height) / zoom;
	return { left: middleX - length / 2, top: middleY - length / 2, length };
}
