/** The geometry of cutting a rectangle in two, in pixels with y pointing down. */

export interface Point {
	x: number;
	y: number;
}

export interface Size {
	width: number;
	height: number;
}

export interface RectangleCut {
	/** Where the cut enters and leaves the rectangle, in the direction of the blade. */
	from: Point;
	to: Point;
	/** Of length 1, pointing from the cut to the second half. */
	normal: Point;
	halves: [Point[], Point[]];
}

/** The logo's cut, for presses that have no direction. */
const defaultDirection: Point = { x: 1, y: -1 };
/** How far a cut is moved from where the pointer entered towards the middle, so no half is a sliver. */
const pullToMiddle = 0.75;

/** Positive on the side the normal points to. */
function distanceTo(line: { through: Point; normal: Point }, point: Point): number {
	const { through, normal } = line;
	return (point.x - through.x) * normal.x + (point.y - through.y) * normal.y;
}

function between(start: Point, end: Point, share: number): Point {
	return { x: start.x + (end.x - start.x) * share, y: start.y + (end.y - start.y) * share };
}

/** The part of a convex polygon on the side the normal points to (Sutherland-Hodgman). */
function clip(polygon: Point[], through: Point, normal: Point): Point[] {
	return polygon.flatMap((corner, index) => {
		const next = polygon[(index + 1) % polygon.length];
		const here = distanceTo({ through, normal }, corner);
		const there = distanceTo({ through, normal }, next);
		const kept: Point[] = [];
		if (here >= 0) kept.push(corner);
		if (here * there < 0) kept.push(between(corner, next, here / (here - there)));
		return kept;
	});
}

/** Cuts a rectangle along a direction, near the point where the pointer entered it. */
export function cutRectangle(size: Size, entry: Point, direction: Point): RectangleCut {
	let length = Math.hypot(direction.x, direction.y);
	let along = direction;
	if (length === 0) {
		along = defaultDirection;
		length = Math.hypot(along.x, along.y);
	}
	const unit = { x: along.x / length, y: along.y / length };
	const normal = { x: -unit.y, y: unit.x };
	const opposite = { x: unit.y, y: -unit.x };
	const middle = { x: size.width / 2, y: size.height / 2 };
	const through = between(entry, middle, pullToMiddle);
	const corners = [
		{ x: 0, y: 0 },
		{ x: size.width, y: 0 },
		{ x: size.width, y: size.height },
		{ x: 0, y: size.height }
	];
	const halves: RectangleCut['halves'] = [
		clip(corners, through, opposite),
		clip(corners, through, normal)
	];
	const onCut = halves[1]
		.filter((point) => Math.abs(distanceTo({ through, normal }, point)) < 0.001)
		.sort((first, second) => (first.x - second.x) * unit.x + (first.y - second.y) * unit.y);
	return { from: onCut[0], to: onCut[onCut.length - 1], normal, halves };
}

export interface Swing {
	/** The hand, around which the blade turns. */
	pivot: Point;
	/** From the hand to the tip. */
	reach: number;
	/** Degrees as in CSS: 0 points right, more turns clockwise. */
	fromAngle: number;
	toAngle: number;
}

const smallestReach = 240;
/** The cut lies this far out on the blade when the blade crosses it at a right angle. */
const cutShare = 0.72;
const halfSwingDegrees = 68;

/**
 * A swing around a hand beside the cut whose blade moves along the cut.
 *
 * The hand is below the cut; next to an upright cut it is on the side of the hand that holds it.
 */
export function swingAlong(from: Point, to: Point, hand: 'left' | 'right'): Swing {
	const length = Math.hypot(to.x - from.x, to.y - from.y);
	const unit = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
	let side = { x: -unit.y, y: unit.x };
	const isUpright = Math.abs(side.y) < 0.25;
	const isWrongSide = isUpright && side.x > 0 !== (hand === 'right');
	if (isWrongSide || (!isUpright && side.y < 0)) {
		side = { x: -side.x, y: -side.y };
	}
	const reach = Math.max(smallestReach, length * 1.15);
	const middle = between(from, to, 0.5);
	const pivot = {
		x: middle.x + side.x * reach * cutShare,
		y: middle.y + side.y * reach * cutShare
	};
	const middleAngle = (Math.atan2(-side.y, -side.x) * 180) / Math.PI;
	// The tip of a blade pointing to -side moves to (side.y, -side.x) when it turns clockwise
	const clockwise = Math.sign(unit.x * side.y - unit.y * side.x);
	return {
		pivot,
		reach,
		fromAngle: middleAngle - clockwise * halfSwingDegrees,
		toAngle: middleAngle + clockwise * halfSwingDegrees
	};
}
