/** Geometry of recorded sabers. Positions are in metres: x to the right, y up, z away from the player. */
import type { Frame, Pose, Vector } from './recording';

const bladeLength = 1;
/** The game places cut points where the blade's line meets the note, also beyond its tip. */
const reachOfLine = 1.9;
const millisecondsOfSwing = 400;
const stepsBetweenFrames = 4;

export function minus(first: Vector, second: Vector): Vector {
	return [first[0] - second[0], first[1] - second[1], first[2] - second[2]];
}

function dot(first: Vector, second: Vector): number {
	return first[0] * second[0] + first[1] * second[1] + first[2] * second[2];
}

export function lengthOf(vector: Vector): number {
	return Math.sqrt(dot(vector, vector));
}

function between(first: Vector, second: Vector, share: number): Vector {
	return [
		first[0] + (second[0] - first[0]) * share,
		first[1] + (second[1] - first[1]) * share,
		first[2] + (second[2] - first[2]) * share
	];
}

/** The way a saber points, with length 1. */
export function bladeOf({ rotation: [x, y, z, w] }: Pose): Vector {
	return [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
}

export function tipOf(pose: Pose): Vector {
	const { position } = pose;
	const blade = bladeOf(pose);
	return [
		position[0] + blade[0] * bladeLength,
		position[1] + blade[1] * bladeLength,
		position[2] + blade[2] * bladeLength
	];
}

function distanceToBlade(point: Vector, grip: Vector, tip: Vector): number {
	const blade = minus(tip, grip);
	const along = dot(minus(point, grip), blade) / Math.max(1e-6, dot(blade, blade));
	return lengthOf(minus(point, between(grip, tip, Math.min(reachOfLine, Math.max(0, along)))));
}

/** The first frame at or after a moment. */
export function frameAt(frames: Frame[], seconds: number): number {
	let low = 0;
	let high = frames.length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (frames[middle].seconds < seconds) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}
	return low;
}

/** How close the blade came to a point around a frame, also between the frames. */
export function closestBlade(frames: Frame[], index: number, color: number, point: Vector): number {
	let closest = Infinity;
	const last = Math.min(frames.length - 2, index + 1);
	for (let first = Math.max(0, index - 2); first <= last; first++) {
		const [before, after] = [frames[first].sabers[color], frames[first + 1].sabers[color]];
		const [firstTip, secondTip] = [tipOf(before), tipOf(after)];
		for (let step = 0; step <= stepsBetweenFrames; step++) {
			const share = step / stepsBetweenFrames;
			const grip = between(before.position, after.position, share);
			const tip = between(firstTip, secondTip, share);
			closest = Math.min(closest, distanceToBlade(point, grip, tip));
		}
	}
	return closest;
}

/** Metres per second of a saber's tip around a frame. */
export function tipSpeed(frames: Frame[], index: number, color: number): number {
	const before = frames[Math.max(0, index - 2)];
	const after = frames[Math.min(frames.length - 1, index + 1)];
	const seconds = Math.max(0.001, after.seconds - before.seconds);
	return lengthOf(minus(tipOf(after.sabers[color]), tipOf(before.sabers[color]))) / seconds;
}

/** The widest angle in degrees between the blade at a frame and any time shortly before (-1) or after it (1). */
export function swingAngle(
	frames: Frame[],
	index: number,
	color: number,
	direction: -1 | 1
): number {
	const center = Math.min(frames.length - 1, index);
	const blade = bladeOf(frames[center].sabers[color]);
	const furthest = millisecondsOfSwing / 1000;
	let widest = 1;
	for (let other = center; frames[other] !== undefined; other += direction) {
		if (Math.abs(frames[other].seconds - frames[center].seconds) > furthest) break;
		widest = Math.min(widest, dot(blade, bladeOf(frames[other].sabers[color])));
	}
	return (Math.acos(Math.max(-1, widest)) * 180) / Math.PI;
}
