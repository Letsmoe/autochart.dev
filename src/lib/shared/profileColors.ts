/** Shades of a profile's colour that keep text readable, whatever colour was chosen. */

type Channels = [number, number, number];

export const defaultProfileColor = '#35c2ff';
/** The colours of `layout.css`. */
export const nightColor = '#040814';
export const mutedColor = '#a5bbd4';
export const inkColor = '#f2f8ff';

/** How much of a panel on a profile is its own colour; the rest of the stage shows through. */
export const panelOpacity = 0.86;
const panelTint = 0.12;
/** WCAG's minimum for body text. */
const textContrast = 4.5;
const lightenStep = 0.05;

function channelsOf(hex: string): Channels {
	return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)) as Channels;
}

function hexOf(channels: Channels): string {
	const parts = channels.map((channel) => Math.round(channel).toString(16).padStart(2, '0'));
	return `#${parts.join('')}`;
}

/** `share` of `second` in `first`. */
export function mixColors(first: string, second: string, share: number): string {
	const from = channelsOf(first);
	const to = channelsOf(second);
	return hexOf(from.map((channel, index) => channel + (to[index] - channel) * share) as Channels);
}

function linear(channel: number): number {
	const share = channel / 255;
	if (share <= 0.04045) return share / 12.92;
	return ((share + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
	const [red, green, blue] = channelsOf(hex).map(linear);
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastBetween(first: string, second: string): number {
	const [darker, lighter] = [luminance(first), luminance(second)].sort((one, other) => one - other);
	return (lighter + 0.05) / (darker + 0.05);
}

function readableOn(color: string, background: string): string {
	let shade = color;
	for (let share = lightenStep; contrastBetween(shade, background) < textContrast;) {
		shade = mixColors(color, '#ffffff', share);
		share += lightenStep;
	}
	return shade;
}

/** White or black, whichever reads better on the colour. */
export function inkOn(color: string): string {
	if (contrastBetween(color, '#ffffff') >= contrastBetween(color, '#000000')) return '#ffffff';
	return '#000000';
}

export interface ProfileShades {
	/** The chosen colour itself, for edges and glows. */
	base: string;
	/** Light enough to be text on the panels. */
	accent: string;
	/** Behind the text. */
	panel: string;
}

/** Without a chosen colour the site's blue. */
export function profileShades(color: string): ProfileShades {
	const base = color || defaultProfileColor;
	const panel = mixColors(nightColor, base, panelTint);
	// Against the brightest a panel can get, with a white stage showing through
	const brightest = mixColors('#ffffff', panel, panelOpacity);
	return { base, accent: readableOn(base, brightest), panel };
}
