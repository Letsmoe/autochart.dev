/**
 * How alike the movement of two plays of one chart is. A copy that somebody moved to the side, shifted in time
 * or mirrored is still a copy, so the plays are laid over each other first.
 */
import type { PlayAlignment } from '#lib/shared/rankings/verification.ts';
import { frameAt, lengthOf, minus, tipOf } from './movement';
import type { Frame, Vector } from './recording';

const moments = 32;
const valuesPerMoment = 6;
const secondsBetweenLags = 0.005;
const mostLags = 50;

/** Song time of the first and the last note. */
export interface NoteSpan {
	start: number;
	end: number;
}

export interface Likeness extends PlayAlignment {
	/** Metres between the tips of the sabers, on average. */
	distance: number;
}

type Variant = Pick<PlayAlignment, 'seconds' | 'isMirrored'> & { signature: number[] };

function tipBetween(frames: Frame[], color: number, seconds: number): Vector {
	const next = Math.min(frames.length - 1, frameAt(frames, seconds));
	const [before, after] = [frames[Math.max(0, next - 1)], frames[next]];
	const [first, second] = [tipOf(before.sabers[color]), tipOf(after.sabers[color])];
	const length = Math.max(0.0001, after.seconds - before.seconds);
	const share = Math.min(1, Math.max(0, (seconds - before.seconds) / length));
	return first.map((value, axis) => value + (second[axis] - value) * share) as Vector;
}

/** Where both tips are at evenly spaced moments, in millimetres. */
export function signatureOf(frames: Frame[], { start, end }: NoteSpan, lag = 0): number[] {
	return Array.from({ length: moments }, (_, index) => {
		const seconds = start + ((end - start) * index) / (moments - 1) + lag;
		return [0, 1].flatMap((color) =>
			tipBetween(frames, color, seconds).map((value) => Math.round(value * 1000))
		);
	}).flat();
}

/** The other hand on the other side. */
function mirrored(signature: number[]): number[] {
	return signature.map((_, index) => {
		const inMoment = index % valuesPerMoment;
		const value = signature[index - inMoment + ((inMoment + 3) % valuesPerMoment)];
		if (index % 3 === 0) return -value;
		return value;
	});
}

function variantsOf(frames: Frame[], span: NoteSpan): Variant[] {
	return Array.from({ length: 2 * mostLags + 1 }, (_, index) => {
		const seconds = (index - mostLags) * secondsBetweenLags;
		const signature = signatureOf(frames, span, seconds);
		return [
			{ seconds, isMirrored: false, signature },
			{ seconds, isMirrored: true, signature: mirrored(signature) }
		];
	}).flat();
}

function pointsBetween(first: number[], second: number[]): Vector[] {
	return Array.from({ length: first.length / 3 }, (_, index) => {
		const at = index * 3;
		return [0, 1, 2].map((axis) => (first[at + axis] - second[at + axis]) / 1000) as Vector;
	});
}

function meanOf(points: Vector[]): Vector {
	return [0, 1, 2].map(
		(axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length
	) as Vector;
}

function compare(known: number[], { seconds, isMirrored, signature }: Variant): Likeness {
	const apart = pointsBetween(known, signature);
	const shift = meanOf(apart);
	const distance =
		apart.reduce((sum, point) => sum + lengthOf(minus(point, shift)), 0) / apart.length;
	return { distance, seconds, isMirrored, shift };
}

/** The most alike of the known plays, given by their signatures, and how to lay the new play over it. */
export function mostAlike<Known extends { signature: number[] }>(
	frames: Frame[],
	span: NoteSpan,
	known: Known[]
): (Likeness & { known: Known }) | undefined {
	const variants = variantsOf(frames, span);
	let best: (Likeness & { known: Known }) | undefined;
	for (const other of known) {
		if (other.signature.length !== moments * valuesPerMoment) continue;
		for (const variant of variants) {
			const likeness = compare(other.signature, variant);
			if (best === undefined || likeness.distance < best.distance) {
				best = { ...likeness, known: other };
			}
		}
	}
	return best;
}
