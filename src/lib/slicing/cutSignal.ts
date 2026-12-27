/**
 * Connects what can be cut with what shows the cut: the katana and the sparks of the room.
 *
 * Buttons only come apart while a katana is on the page, see `isBladeDrawn`.
 */
import type { Point } from './cutGeometry';

/** In pixels of the window. */
export interface Cut {
	from: Point;
	to: Point;
	hand: 'left' | 'right';
}

type CutListener = (cut: Cut) => void;

const listeners = new Set<CutListener>();
let blades = 0;

/** Returns the function that ends listening. */
export function onCut(listener: CutListener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function announceCut(cut: Cut): void {
	listeners.forEach((listener) => listener(cut));
}

/** For the katana, as long as it is on the page. Returns the function that puts it away. */
export function drawBlade(): () => void {
	blades += 1;
	return () => (blades -= 1);
}

export function isBladeDrawn(): boolean {
	return blades > 0;
}
