/** Objects that touch or hide each other. */
import type { Bomb, Note, Wall } from '#lib/level/index.ts';
import type { Hint } from './hint';
import {
	isNote,
	isSamePlace,
	objectsOf,
	sameMomentSeconds,
	touchingMetres,
	type Check,
	type JudgedLevel,
	type Timed
} from './judgedLevel';

const hiddenSeconds = 0.2;
/** Less than this after it, a note above or below is seen past the one in the middle. */
const seenPastSeconds = 0.075;
/** The length of a cut's reach in front of and behind a note. */
const closeMetres = 1.425;

type Object = Note | Bomb;

/** In front of the player's eyes. */
function isInMiddle({ x, y }: Object): boolean {
	return Math.abs(y - 1) < 0.5 && x > 0.5 && x < 2.5;
}

function isOtherHand(first: Object, second: Object): boolean {
	return isNote(first) && isNote(second) && first.color !== second.color;
}

function placeHint(first: Object, second: Object, gap: number, metres: number): Hint | undefined {
	const common = { beat: second.beat, objects: objectsOf(first, second) };
	if (metres < touchingMetres || gap < sameMomentSeconds) {
		return { ...common, rule: 'sharedPlace', message: 'Two objects share one place.' };
	}
	// Those in the middle are hidden, which says more
	if (isOtherHand(first, second) && !isInMiddle(second)) {
		const message = `Only ${metres.toFixed(1)} m behind a note of the other hand.`;
		return { ...common, rule: 'closeBehind', message };
	}
	return undefined;
}

/** Each object with the nearest one before it in its place. */
export const sharedPlaces: Check = (level) => {
	return level.objects.flatMap(({ item, seconds }, index) => {
		const speed = level.speedAt(seconds);
		for (let before = index - 1; before >= 0; before--) {
			const earlier = level.objects[before];
			const gap = seconds - earlier.seconds;
			if (gap * speed >= closeMetres && gap >= sameMomentSeconds) {
				break;
			}
			// Bombs may lie in each other
			if (!isNote(earlier.item) && !isNote(item)) {
				continue;
			}
			if (isSamePlace(earlier.item, item) && level.isSameSide(earlier.item.beat, item.beat)) {
				return placeHint(earlier.item, item, gap, gap * speed) || [];
			}
		}
		return [];
	});
};

/** Whether what comes `gap` seconds after an object in the middle is hidden by it. */
function isHidden(blocker: Object, item: Object, gap: number): boolean {
	if (gap <= sameMomentSeconds || gap >= hiddenSeconds || Math.abs(blocker.x - item.x) >= 0.5) {
		return false;
	}
	return isInMiddle(item) || gap > seenPastSeconds;
}

export const hiddenObjects: Check = (level) => {
	const hints: Hint[] = [];
	let blockers: Timed<Object>[] = [];
	for (const object of level.objects) {
		const { item, seconds } = object;
		blockers = blockers.filter((blocker) => seconds - blocker.seconds < hiddenSeconds);
		const blocker = blockers.find(
			(candidate) =>
				// A row of bombs is seen as one
				(isNote(candidate.item) || isNote(item)) &&
				isHidden(candidate.item, item, seconds - candidate.seconds) &&
				level.isSameSide(candidate.item.beat, item.beat)
		);
		if (blocker !== undefined) {
			const message = `Hidden until ${Math.round((seconds - blocker.seconds) * 1000)} ms before its cut.`;
			hints.push({
				rule: 'hidden',
				beat: item.beat,
				message,
				objects: objectsOf(blocker.item, item)
			});
		}
		if (isInMiddle(item)) {
			blockers.push(object);
		}
	}
	return hints;
};

/** Whether the middle of what lies there is between both ends, of which either may be the lower one. */
function isBetween(place: number, start: number, length: number): boolean {
	const middle = place + 0.5;
	return middle > Math.min(start, start + length) && middle < Math.max(start, start + length);
}

export function coversColumn(wall: Wall, column: number): boolean {
	return isBetween(column, wall.x, wall.width);
}

export function isInside({ x, y }: { x: number; y: number }, wall: Wall): boolean {
	return coversColumn(wall, x) && isBetween(y, wall.y, wall.height);
}

/** From the floor to above the head, so that only stepping aside helps. */
function isFull(wall: Wall): boolean {
	return wall.y <= 0 && wall.y + wall.height >= 3;
}

/** With a wall in the middle, the column past it is out of reach. */
function isBehind({ x }: Object, wall: Wall): boolean {
	if (!isFull(wall)) {
		return false;
	}
	return (x < 0.5 && coversColumn(wall, 1)) || (x > 2.5 && coversColumn(wall, 2));
}

function wallHint(level: JudgedLevel, item: Object, walls: Wall[]): Hint[] {
	const near = walls.filter((wall) => level.isSameSide(wall.beat, item.beat));
	const around = near.find((wall) => isInside(item, wall));
	if (around !== undefined) {
		const objects = { ...objectsOf(item), walls: [around] };
		const message = 'A note or bomb is inside a wall.';
		return [{ rule: 'inWall', beat: item.beat, message, objects }];
	}
	const before = near.find((wall) => wall.beat < item.beat && isBehind(item, wall));
	if (before === undefined || !isNote(item)) {
		return [];
	}
	const objects = { notes: [item], walls: [before] };
	return [{ rule: 'behindWall', beat: item.beat, message: 'A note is behind a wall.', objects }];
}

export const objectsAndWalls: Check = (level) => {
	let next = 0;
	let open: Wall[] = [];
	return level.objects.flatMap(({ item, seconds }) => {
		while (next < level.walls.length && level.walls[next].seconds <= seconds) {
			open.push(level.walls[next].item);
			next++;
		}
		open = open.filter((wall) => wall.beat + wall.duration >= item.beat);
		return wallHint(level, item, open);
	});
};
