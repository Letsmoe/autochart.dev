/** Cut directions drawn with the pointer. */
import { aimAt, type Aim } from './flow';

/** Shorter drags are taken for a click. */
export const shortestDrag = 16;
const stepDegrees = 45;
const fineStepDegrees = 5;

/** The aim of a drag in pixels, y pointing down; undefined for a click. */
export function aimOfDrag(x: number, y: number, isFine: boolean): Aim | undefined {
	if (Math.hypot(x, y) < shortestDrag) {
		return undefined;
	}
	let step = stepDegrees;
	if (isFine) {
		step = fineStepDegrees;
	}
	const angle = (Math.atan2(-y, x) * 180) / Math.PI;
	return aimAt(Math.round(angle / step) * step);
}
