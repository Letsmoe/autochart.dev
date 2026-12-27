/** Colours as sRGB parts; above 1 is brighter than the screen's white and blooms. */
export type Rgb = [number, number, number];

export const black: Rgb = [0, 0, 0];

export function rgbOfCss(color: string): Rgb {
	const value = parseInt(color.slice(1), 16);
	return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export function scaledRgb(color: Rgb, factor: number): Rgb {
	return [color[0] * factor, color[1] * factor, color[2] * factor];
}

export function mixedRgb(from: Rgb, to: Rgb, share: number): Rgb {
	return [
		from[0] + (to[0] - from[0]) * share,
		from[1] + (to[1] - from[1]) * share,
		from[2] + (to[2] - from[2]) * share
	];
}
