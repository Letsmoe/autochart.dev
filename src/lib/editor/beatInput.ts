/** Beats as the mapper types them. */

export interface BeatRange {
	firstBeat: number;
	/** No longer a part of it. */
	endBeat: number;
}

const number = String.raw`\d+(?:[.,]\d+)?`;
const rangePattern = new RegExp(`^(${number})\\s*[-–]\\s*(${number})$`);
const relativePattern = new RegExp(`^([+-])\\s*(${number})$`);
const beatPattern = new RegExp(`^${number}$`);

function numberOf(text: string): number {
	return Number(text.replace(',', '.'));
}

export function beatOf(text: string): number | undefined {
	const trimmed = text.trim();
	if (!beatPattern.test(trimmed)) {
		return undefined;
	}
	return numberOf(trimmed);
}

/** `2-4`, one beat as `3`, or `+6` and `-2` for what comes after and before the cursor. */
export function beatRangeOf(text: string, cursorBeat: number): BeatRange | undefined {
	const single = beatOf(text);
	if (single !== undefined) {
		return { firstBeat: single, endBeat: single + 1 };
	}
	const relative = relativePattern.exec(text.trim());
	if (relative?.[1] === '+') {
		return { firstBeat: cursorBeat, endBeat: cursorBeat + numberOf(relative[2]) };
	}
	if (relative !== null) {
		return { firstBeat: cursorBeat - numberOf(relative[2]), endBeat: cursorBeat };
	}
	const range = rangePattern.exec(text.trim());
	if (range === null) {
		return undefined;
	}
	const ends = [numberOf(range[1]), numberOf(range[2])];
	return { firstBeat: Math.min(...ends), endBeat: Math.max(...ends) };
}
