/** The code a headset shows, as its owner types it into one box per character. */

export const headsetCodeLength = 8;

export const emptyHeadsetCode: readonly string[] = Array.from(
	{ length: headsetCodeLength },
	() => ''
);

function plainCharacters(typed: string): string[] {
	return [...typed.toUpperCase().replace(/[^A-Z0-9]/g, '')];
}

/**
 * The boxes after something was typed or pasted into the one at `index`. It fills the boxes from there on; a whole
 * code fills all of them, wherever it was pasted.
 */
export function withTyped(boxes: readonly string[], index: number, typed: string): string[] {
	const characters = plainCharacters(typed);
	if (characters.length >= headsetCodeLength) return characters.slice(0, headsetCodeLength);
	return boxes.map((box, position) => characters[position - index] || box);
}

/** Where to go on typing, or the number of boxes behind the last one. */
export function boxAfter(index: number, typed: string): number {
	const { length } = plainCharacters(typed);
	return Math.min(index + length, headsetCodeLength);
}

export function withoutBox(boxes: readonly string[], index: number): string[] {
	return boxes.map((box, position) => (position === index ? '' : box));
}
