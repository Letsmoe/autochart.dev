/** Cut directions drawn with the pointer. */
import { CutDirection } from '#lib/level/index.ts';

/** Shorter drags are taken for a click. */
export const shortestDrag = 16;

/** Eighths of a turn from "right", clockwise as on the screen. */
const directionByEighth = [
	CutDirection.right,
	CutDirection.downRight,
	CutDirection.down,
	CutDirection.downLeft,
	CutDirection.left,
	CutDirection.upLeft,
	CutDirection.up,
	CutDirection.upRight
];

/** The direction of a drag in pixels, y pointing down; undefined for a click. */
export function directionOfDrag(x: number, y: number): number | undefined {
	if (Math.hypot(x, y) < shortestDrag) {
		return undefined;
	}
	const eighth = Math.round(Math.atan2(y, x) / (Math.PI / 4));
	return directionByEighth[(eighth + 8) % 8];
}
