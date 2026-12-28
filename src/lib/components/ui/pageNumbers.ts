/** At least this many numbers fit beside each other, even on a phone. */
const mostShown = 7;

/**
 * The page numbers to offer: the first, the last and those around the current one. `undefined` stands for a gap.
 * There are always equally many entries, so that the numbers do not move away from under the pointer.
 */
export function shownPages(page: number, pageCount: number): (number | undefined)[] {
	if (pageCount <= mostShown) {
		return Array.from({ length: pageCount }, (_, index) => index + 1);
	}
	const inner = mostShown - 2;
	const start = Math.min(Math.max(2, page - Math.floor(inner / 2)), pageCount - inner);
	const middle: (number | undefined)[] = Array.from({ length: inner }, (_, index) => start + index);
	if (start > 2) {
		middle[0] = undefined;
	}
	if (start + inner < pageCount) {
		middle[inner - 1] = undefined;
	}
	return [1, ...middle, pageCount];
}
