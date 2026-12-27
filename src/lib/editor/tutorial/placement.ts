/** Where the card of a step goes: beside what it explains, and always inside the window. */

export interface Size {
	width: number;
	height: number;
}

export interface Box extends Size {
	left: number;
	top: number;
}

interface Position {
	left: number;
	top: number;
}

const gap = 14;
const margin = 8;

/** The smallest box around all of them. */
export function surrounding(boxes: Box[]): Box | undefined {
	if (boxes.length === 0) {
		return undefined;
	}
	const left = Math.min(...boxes.map((box) => box.left));
	const top = Math.min(...boxes.map((box) => box.top));
	const right = Math.max(...boxes.map((box) => box.left + box.width));
	const bottom = Math.max(...boxes.map((box) => box.top + box.height));
	return { left, top, width: right - left, height: bottom - top };
}

function inside(position: Position, card: Size, viewport: Size): Position {
	const clamped = (value: number, highest: number) => Math.max(margin, Math.min(value, highest));
	return {
		left: clamped(position.left, viewport.width - card.width - margin),
		top: clamped(position.top, viewport.height - card.height - margin)
	};
}

/** Right, left, below or above the spot; where none of them has room, in the spot's lower corner. */
export function cardPosition(spot: Box | undefined, card: Size, viewport: Size): Position {
	if (spot === undefined) {
		const centred = {
			left: (viewport.width - card.width) / 2,
			top: (viewport.height - card.height) / 2
		};
		return inside(centred, card, viewport);
	}
	const right = spot.left + spot.width;
	const bottom = spot.top + spot.height;
	if (right + gap + card.width + margin <= viewport.width) {
		return inside({ left: right + gap, top: spot.top }, card, viewport);
	}
	if (spot.left - gap - card.width >= margin) {
		return inside({ left: spot.left - gap - card.width, top: spot.top }, card, viewport);
	}
	if (bottom + gap + card.height + margin <= viewport.height) {
		return inside({ left: right - card.width, top: bottom + gap }, card, viewport);
	}
	if (spot.top - gap - card.height >= margin) {
		return inside({ left: spot.left, top: spot.top - gap - card.height }, card, viewport);
	}
	const corner = { left: right - card.width - gap, top: bottom - card.height - gap };
	return inside(corner, card, viewport);
}
