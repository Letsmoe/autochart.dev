/** The document itself never scrolls, so the browser cannot keep the place on a page: these do it for its parts. */

/** The page between header and footer, see `PageFrame.svelte`, and every part of it that scrolls by itself. */
function scrollers(): HTMLElement[] {
	return [...document.querySelectorAll<HTMLElement>('#content, #content .scroll-box')];
}

export function readScrollPositions(): number[] {
	return scrollers().map((scroller) => scroller.scrollTop);
}

/** Parts without a position start at their top. */
export function applyScrollPositions(positions: number[]): void {
	for (const [index, scroller] of scrollers().entries()) {
		scroller.scrollTop = positions[index] || 0;
	}
}
