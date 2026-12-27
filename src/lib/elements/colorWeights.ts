/**
 * Colours as weights: a fixed red, green and blue, and how much of each colour of the level is added. Blending
 * them number by number gives the same as blending the colours, whatever those are at the moment.
 */
import { namedColors } from './model';

/** Numbers of one colour: red, green, blue, the named colours, and that of the followed light. */
export const colorWidth = 3 + namedColors.length + 1;
const lightWeight = colorWidth - 1;

const names: readonly string[] = [...namedColors, 'light'];
const opposites: Record<string, string> = {
	left: 'right',
	right: 'left',
	leftBoost: 'rightBoost',
	rightBoost: 'leftBoost'
};

/** Red, green and blue of the named colours, one after the other. */
export type Palette = Float64Array;

/** From colours in the order of `namedColors`. */
export function paletteOf(colors: readonly (readonly number[])[]): Palette {
	return new Float64Array(colors.flat());
}

/** From 0 to 1 each, of a colour like `#ff2d8e`. */
export function rgbNumbers(color: string): [number, number, number] {
	const value = parseInt(color.slice(1), 16);
	return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export function writeColor(target: Float64Array, at: number, color: string): void {
	const name = names.indexOf(color);
	if (name >= 0) {
		target[at + 3 + name] = 1;
		return;
	}
	target.set(rgbNumbers(color), at);
}

export function swappedColor(color: string): string {
	return opposites[color] || color;
}

/** For each weight of a named colour, the one it has on the other side of the lane. */
const swappedNames = namedColors.map((name) => namedColors.indexOf(swappedColor(name) as 'left'));

/** What a channel's light gives to its colour. */
export interface DrivenLight {
	rgb: readonly number[];
	/** Of the colours that are not the light's own. */
	strength: number;
}

/** Writes red, green and blue of the colour at `at` to `result`. */
export function mixColor(
	weights: Float64Array,
	at: number,
	palette: Palette,
	{ rgb, strength }: DrivenLight,
	isSwapped: boolean,
	result: Float64Array
): void {
	for (let part = 0; part < 3; part++) {
		result[part] = weights[at + part];
	}
	for (let name = 0; name < namedColors.length; name++) {
		const weight = weights[at + 3 + name];
		if (weight !== 0) {
			addNamed(palette, name, weight, isSwapped, result);
		}
	}
	const own = weights[at + lightWeight];
	for (let part = 0; part < 3; part++) {
		result[part] = Math.max(0, result[part] * strength + rgb[part] * own);
	}
}

function addNamed(
	palette: Palette,
	name: number,
	weight: number,
	isSwapped: boolean,
	result: Float64Array
): void {
	let shown = name;
	if (isSwapped) {
		shown = swappedNames[name];
	}
	for (let part = 0; part < 3; part++) {
		result[part] += palette[shown * 3 + part] * weight;
	}
}
