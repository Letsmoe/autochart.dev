/** Colours as people choose them: a hue, how strong it is and how bright. */
export interface Hsv {
	/** In degrees, from 0 to 360. */
	hue: number;
	/** From 0 to 1. */
	saturation: number;
	/** From 0 to 1. */
	value: number;
}

/** How far red, green and blue lie behind the hue, in sixths of the circle. */
const partOffsets = [5, 3, 1];

/** Red, green and blue, from 0 to 255. */
export function rgbOfHsv({ hue, saturation, value }: Hsv): number[] {
	return partOffsets.map((offset) => {
		const position = (offset + hue / 60) % 6;
		const missing = Math.max(0, Math.min(position, 4 - position, 1));
		return Math.round(value * (1 - saturation * missing) * 255);
	});
}

/** The CSS colour, such as `#c81414`. */
export function hexOfHsv(color: Hsv): string {
	return `#${rgbOfHsv(color).map(byteHex).join('')}`;
}

function byteHex(byte: number): string {
	return byte.toString(16).padStart(2, '0');
}

/** A grey has no hue of its own and gets 0. */
export function hsvOfHex(hex: string): Hsv {
	const [red, green, blue] = [1, 3, 5].map(
		(start) => parseInt(hex.slice(start, start + 2), 16) / 255
	);
	const value = Math.max(red, green, blue);
	const spread = value - Math.min(red, green, blue);
	if (spread === 0) {
		return { hue: 0, saturation: 0, value };
	}
	const saturation = spread / value;
	if (value === red) {
		return { hue: (60 * ((green - blue) / spread) + 360) % 360, saturation, value };
	}
	if (value === green) {
		return { hue: 60 * ((blue - red) / spread + 2), saturation, value };
	}
	return { hue: 60 * ((red - green) / spread + 4), saturation, value };
}

/** What somebody typed as a colour in full, such as `#c81414` for `C81414` or `#fff`, or nothing if it is none. */
export function typedHex(text: string): string | undefined {
	const digits = text.trim().replace(/^#/, '').toLowerCase();
	if (/^[0-9a-f]{6}$/.test(digits)) {
		return `#${digits}`;
	}
	if (/^[0-9a-f]{3}$/.test(digits)) {
		return `#${[...digits].map((digit) => digit + digit).join('')}`;
	}
	return undefined;
}
