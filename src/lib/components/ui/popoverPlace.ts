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

/** With a corner at the point, on the side of it that has room. */
export function placeAtPoint(popover: HTMLElement, { x, y }: { x: number; y: number }): void {
	const { offsetWidth, offsetHeight } = popover;
	let [left, top] = [x, y];
	if (left + offsetWidth > window.innerWidth - edge) left = x - offsetWidth;
	if (top + offsetHeight > window.innerHeight - edge) top = y - offsetHeight;
	popover.style.left = `${Math.max(edge, left)}px`;
	popover.style.top = `${Math.max(edge, top)}px`;
}
