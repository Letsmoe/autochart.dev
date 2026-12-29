/** Where a popover opens. */
const edge = 8;

/** Below its button, or above it where there is no room, and never over the window's edge. */
export function placeAtButton(popover: HTMLElement, button: Element): void {
	const anchor = button.getBoundingClientRect();
	const { offsetWidth, offsetHeight } = popover;
	let left = anchor.left;
	if (left + offsetWidth > window.innerWidth - edge) left = anchor.right - offsetWidth;
	let top = anchor.bottom + edge;
	if (top + offsetHeight > window.innerHeight) top = anchor.top - offsetHeight - edge;
	popover.style.left = `${Math.max(edge, left)}px`;
	popover.style.top = `${Math.max(edge, top)}px`;
}
