/** The path of an arc through the grid. */
import type { Arc } from '#lib/level/index.ts';
import { cellHeight, cellX, directionOf } from './noteMotion';

// How far an arc keeps to the cut's direction at its ends, in metres, at a multiplier of 1.
const bend = 2.4;

/** Where the arc is when `share` of its time has passed. */
export function arcPoint(arc: Arc, share: number): { x: number; y: number } {
	const out = directionOf(arc.direction);
	const into = directionOf(arc.tailDirection);
	const from = { x: cellX(arc.x), y: cellHeight(arc.y) };
	const to = { x: cellX(arc.tailX), y: cellHeight(arc.tailY) };
	const head = bend * arc.headMultiplier;
	const tail = bend * arc.tailMultiplier;
	return {
		x: bezier(from.x, from.x + out.x * head, to.x - into.x * tail, to.x, share),
		y: bezier(from.y, from.y + out.y * head, to.y - into.y * tail, to.y, share)
	};
}

function bezier(
	start: number,
	afterStart: number,
	beforeEnd: number,
	end: number,
	share: number
): number {
	const rest = 1 - share;
	return (
		rest ** 3 * start +
		3 * rest ** 2 * share * afterStart +
		3 * rest * share ** 2 * beforeEnd +
		share ** 3 * end
	);
}
