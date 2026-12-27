/** Lightens colours that would vanish on the dark ground of the preview and the timeline. */

/** How light a colour is at least, from 0 for black to 1 for white. */
const leastLuminance = 0.3;
const luminanceShares = [0.2126, 0.7152, 0.0722];

function toLinear(part: number): number {
	if (part <= 0.04045) {
		return part / 12.92;
	}
	return ((part + 0.055) / 1.055) ** 2.4;
}

function fromLinear(part: number): number {
	if (part <= 0.0031308) {
		return part * 12.92;
	}
	return 1.055 * part ** (1 / 2.4) - 0.055;
}

function linearParts(color: string): number[] {
	return [1, 3, 5].map((start) => toLinear(parseInt(color.slice(start, start + 2), 16) / 255));
}

/** The relative luminance of a colour such as `#c81414`. */
export function luminanceOf(color: string): number {
	return linearParts(color).reduce((sum, part, index) => sum + part * luminanceShares[index], 0);
}

/** The colour itself if it is light enough, else a lighter one of the same hue. */
export function visibleColor(color: string): string {
	const luminance = luminanceOf(color);
	if (luminance >= leastLuminance) {
		return color;
	}
	const parts = linearParts(color);
	// Black has no hue to keep, so white alone lightens it.
	const strongest = Math.max(...parts, 1e-6);
	const factor = Math.min(leastLuminance / Math.max(luminance, 1e-6), 1 / strongest);
	const reached = luminance * factor;
	const white = Math.max(0, (leastLuminance - reached) / (1 - reached));
	const hex = parts.map((part) => {
		const lightened = part * factor * (1 - white) + white;
		const byte = Math.round(Math.min(1, fromLinear(lightened)) * 255);
		return byte.toString(16).padStart(2, '0');
	});
	return `#${hex.join('')}`;
}
