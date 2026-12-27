/** What a step makes of its field a while after it began. */
import { allCurves } from './easings';
import { pointHead, type Step } from './tracks';
import { turnShort } from './turning';

/** Where a value is written, and where the one is from which a step without a path starts. */
export interface StepRoom {
	readonly numbers: Float64Array;
	/** Numbers of one value. */
	readonly width: number;
	readonly nowAt: number;
	readonly fromAt: number;
}

/** Up to here, going through the points one by one is quicker than halving. */
const fewPoints = 8;

/** How many of a sorted list come at `limit` or before. */
export function countUpTo(
	length: number,
	limit: number,
	valueAt: (index: number) => number
): number {
	let low = 0;
	let high = length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (valueAt(middle) <= limit) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}
	return low;
}

/** The first point of a path after a time. `size` is how many numbers a point has. */
function pointAfter({ numbers, at, points }: Step, size: number, time: number): number {
	if (points > fewPoints) {
		return countUpTo(points, time, (index) => numbers[at + index * size]);
	}
	let index = 0;
	while (index < points && numbers[at + index * size] <= time) {
		index++;
	}
	return index;
}

function writeValueAt({ numbers, width, nowAt }: StepRoom, from: Float64Array, at: number): void {
	for (let part = 0; part < width; part++) {
		numbers[nowAt + part] = from[at + part];
	}
}

/** Catmull-Rom through the points around, the first and the last one counting twice. */
function writeCurve(room: StepRoom, step: Step, point: number, share: number): void {
	const { numbers, at, points } = step;
	const size = pointHead + room.width;
	const first = at + pointHead;
	const [square, cube] = [share * share, share * share * share];
	for (let part = 0; part < room.width; part++) {
		const a = numbers[first + Math.max(0, point - 2) * size + part];
		const b = numbers[first + (point - 1) * size + part];
		const c = numbers[first + point * size + part];
		const d = numbers[first + Math.min(points - 1, point + 1) * size + part];
		room.numbers[room.nowAt + part] =
			0.5 *
			(2 * b +
				(c - a) * share +
				(2 * a - 5 * b + 4 * c - d) * square +
				(3 * b - a - 3 * c + d) * cube);
	}
}

/** From the value at `atFrom` in `from` to the one at `atTo` in the step's own numbers. */
function writeBetween(
	room: StepRoom,
	{ numbers, isShort }: Step,
	from: Float64Array,
	atFrom: number,
	atTo: number,
	share: number
): void {
	if (isShort) {
		turnShort(from, atFrom, numbers, atTo, share, room.numbers, room.nowAt);
		return;
	}
	for (let part = 0; part < room.width; part++) {
		const start = from[atFrom + part];
		room.numbers[room.nowAt + part] = start + (numbers[atTo + part] - start) * share;
	}
}

/** Writes the value of a step with a path. `time` is the one within the path. */
export function followPath(room: StepRoom, step: Step, time: number): void {
	const { numbers, points } = step;
	const size = pointHead + room.width;
	const point = pointAfter(step, size, time);
	const at = step.at + Math.min(point, points - 1) * size;
	if (point === 0 || point === points) {
		writeValueAt(room, numbers, at + pointHead);
		return;
	}
	const start = numbers[at - size];
	const share = allCurves[numbers[at + 1]]((time - start) / (numbers[at] - start));
	if (numbers[at + 2] === 1) {
		writeCurve(room, step, point, share);
		return;
	}
	writeBetween(room, step, numbers, at - size + pointHead, at + pointHead, share);
}

/** Writes the value of a step without a path, which is where it goes if `share` is 1. */
export function goToValue(room: StepRoom, step: Step, share: number): void {
	if (share === 1) {
		writeValueAt(room, step.numbers, step.at);
		return;
	}
	writeBetween(room, step, room.numbers, room.fromAt, step.at, share);
}
