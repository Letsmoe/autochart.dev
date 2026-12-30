/** The colours a level takes from its cover, chosen as the generator does it in the mod's `stage_colors.cpp`. */
import type { Color } from '#lib/level/index.ts';

/** Each part from 0 to 1. */
export interface Rgb {
	r: number;
	g: number;
	b: number;
}

export interface CoverColors {
	saberLeft: Color;
	saberRight: Color;
	environmentLeft: Color;
	environmentRight: Color;
	boostLeft: Color;
	boostRight: Color;
}

interface HueColor {
	/** Degrees from red over green to blue. */
	hue: number;
	saturation: number;
}

interface HueShare {
	weight: number;
	saturationSum: number;
}

const hueCount = 36;
const degreesPerHue = 360 / hueCount;
/** Paler or darker pixels do not show a colour. */
const minChroma = 0.12;
/** Of all pixels, counted by how colourful they are. */
const minColorfulness = 0.003;
/** Lights closer than this look alike. */
const minHueDifference = 45;
/** Notes closer than this could be taken for the other hand's. */
const minHandHueDifference = 100;
/** Of the strongest colour; a rarer one is chance. */
const minShareOfStrongest = 0.08;
const minHandShareOfStrongest = 0.02;
/** Blue, pink and orange: one of them is far enough from any hue. */
const substituteHandHues = [205, 340, 45];
/** Turns the hue where the picture has too few colours. */
const substituteTurn = 30;
const minSaturation = 0.7;
const maxSaturation = 0.95;

function grey(brightness: number): Color {
	return { r: brightness, g: brightness, b: brightness, a: 1 };
}

/** The notes are no brighter, as their arrows are white, and no darker, as black shows no saber. */
const greyColors: CoverColors = {
	saberLeft: grey(0.6),
	saberRight: grey(0.2),
	environmentLeft: grey(0.95),
	environmentRight: grey(0.55),
	boostLeft: grey(0.75),
	boostRight: grey(0.4)
};

function strongestPart({ r, g, b }: Rgb): number {
	return Math.max(r, g, b);
}

function chromaOf(color: Rgb): number {
	return strongestPart(color) - Math.min(color.r, color.g, color.b);
}

function hueOf(color: Rgb): number {
	const { r, g, b } = color;
	const chroma = chromaOf(color);
	if (r === strongestPart(color)) {
		return ((6 + (g - b) / chroma) * 60) % 360;
	}
	if (g === strongestPart(color)) {
		return (2 + (b - r) / chroma) * 60;
	}
	return (4 + (r - g) / chroma) * 60;
}

function hueDifference(first: number, second: number): number {
	const difference = Math.abs(first - second);
	return Math.min(difference, 360 - difference);
}

function lightOf({ hue, saturation }: HueColor): Color {
	const part = (offset: number): number => {
		const position = (offset + hue / 60) % 6;
		return 1 - saturation * Math.min(1, Math.max(0, Math.min(position, 4 - position)));
	};
	return { r: part(5), g: part(3), b: part(1), a: 1 };
}

function huesOf(pixels: Rgb[]): HueShare[] {
	const shares = Array.from({ length: hueCount }, () => ({ weight: 0, saturationSum: 0 }));
	for (const pixel of pixels) {
		const chroma = chromaOf(pixel);
		if (chroma < minChroma) {
			continue;
		}
		const share = shares[Math.floor(hueOf(pixel) / degreesPerHue) % hueCount];
		share.weight += chroma;
		share.saturationSum += (chroma * chroma) / strongestPart(pixel);
	}
	return shares;
}

/** Joins every hue with its neighbours, so that a colour on the border of two counts fully. */
function joinedShares(shares: HueShare[]): HueShare[] {
	return shares.map((share, hue) => {
		const before = shares[(hue + hueCount - 1) % hueCount];
		const after = shares[(hue + 1) % hueCount];
		return {
			weight: before.weight + share.weight + after.weight,
			saturationSum: before.saturationSum + share.saturationSum + after.saturationSum
		};
	});
}

/** The picture's colours with at least this share of the strongest one's weight, strongest first. */
function colorsByWeight(joined: HueShare[], minShare: number): HueColor[] {
	const strongest = Math.max(...joined.map(({ weight }) => weight));
	return joined
		.map((share, hue) => ({ ...share, hue: (hue + 0.5) * degreesPerHue }))
		.filter(({ weight }) => weight > 0 && weight >= minShare * strongest)
		.sort((first, second) => second.weight - first.weight)
		.map(({ hue, weight, saturationSum }) => ({
			hue,
			saturation: Math.min(maxSaturation, Math.max(minSaturation, saturationSum / weight))
		}));
}

function lightColors(joined: HueShare[]): HueColor[] {
	const colors: HueColor[] = [];
	for (const color of colorsByWeight(joined, minShareOfStrongest)) {
		if (colors.every(({ hue }) => hueDifference(hue, color.hue) >= minHueDifference)) {
			colors.push(color);
		}
	}
	return colors.slice(0, 4);
}

function turned({ hue, saturation }: HueColor, degrees: number): HueColor {
	return { hue: (hue + degrees + 360) % 360, saturation };
}

/** Fills up with neighbours of the colours that are there. */
function completed(found: HueColor[], other: HueColor): HueColor[] {
	const colors = [...found];
	if (colors.length === 1) {
		colors.push(other);
	}
	if (colors.length === 2) {
		colors.push(turned(colors[0], substituteTurn));
	}
	if (colors.length === 3) {
		colors.push(turned(colors[1], substituteTurn));
	}
	return colors;
}

function warmerFirst(first: HueColor, second: HueColor): [Color, Color] {
	if (hueDifference(second.hue, 0) < hueDifference(first.hue, 0)) {
		return [lightOf(second), lightOf(first)];
	}
	return [lightOf(first), lightOf(second)];
}

/** The strongest of the picture's colours that cannot be mixed up with the given one. */
function otherHand(joined: HueShare[], strongest: HueColor): HueColor {
	const isApart = (hue: number): boolean =>
		hueDifference(hue, strongest.hue) >= minHandHueDifference;
	const inPicture = colorsByWeight(joined, minHandShareOfStrongest).find(({ hue }) => isApart(hue));
	if (inPicture !== undefined) {
		return inPicture;
	}
	const hue = substituteHandHues.find(isApart) as number;
	return { hue, saturation: strongest.saturation };
}

/** The first light and one hand have the picture's strongest colour. A picture without colours gives white and grey. */
export function colorsOfPixels(pixels: Rgb[]): CoverColors {
	const shares = huesOf(pixels);
	const colorfulness = shares.reduce((sum, { weight }) => sum + weight, 0);
	if (colorfulness === 0 || colorfulness < minColorfulness * pixels.length) {
		return greyColors;
	}
	const joined = joinedShares(shares);
	const found = lightColors(joined);
	const other = otherHand(joined, found[0]);
	const [saberLeft, saberRight] = warmerFirst(found[0], other);
	const lights = completed(found, other).map(lightOf);
	const [environmentLeft, environmentRight, boostLeft, boostRight] = lights;
	return { saberLeft, saberRight, environmentLeft, environmentRight, boostLeft, boostRight };
}

const sampleSize = 48;

/** Rejects if the browser cannot read the picture. */
export async function coverColors(picture: Uint8Array): Promise<CoverColors> {
	const bitmap = await createImageBitmap(new Blob([picture as BlobPart]));
	const canvas = new OffscreenCanvas(sampleSize, sampleSize);
	const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
	context.drawImage(bitmap, 0, 0, sampleSize, sampleSize);
	bitmap.close();
	const { data } = context.getImageData(0, 0, sampleSize, sampleSize);
	const pixels = Array.from({ length: sampleSize * sampleSize }, (_, index) => ({
		r: data[index * 4] / 255,
		g: data[index * 4 + 1] / 255,
		b: data[index * 4 + 2] / 255
	}));
	return colorsOfPixels(pixels);
}
