/**
 * Whether a recording is one play that can have happened. What contradicts itself is refused; what is only
 * unusual is flagged for a person. The limits leave room around what real players' recordings show.
 */
import { createHash } from 'node:crypto';
import { RequestError } from '#lib/server/requestError.ts';
import type { PlayFlag } from '#lib/shared/rankings/playFlags.ts';
import { closestBlade, frameAt, lengthOf, minus, swingAngle, tipOf, tipSpeed } from './movement';
import type { ScoredPlay } from './recalculatedScore';
import type { Frame, PlayEvent, Recording, Vector } from './recording';

const limits = {
	secondsAroundNote: 0.4,
	secondsBetweenFrames: 2,
	framesPerSecond: 20,
	secondsOutsideFrames: 0.5,
	/** Metres. */
	bladeFromCut: 0.5,
	degreesOfFullBefore: 100,
	degreesOfFullAfter: 60,
	degreesOfSlack: 35,
	speedFactor: 3,
	speedSlack: 3,
	/** Tracking slips now and then, so single cuts may break the limits. */
	oddCutShare: 0.25,
	oddCutsAlways: 5,
	metresFromHead: 2
};

const unusual = {
	fewestCuts: 60,
	oddCuts: 5,
	oddCutShare: 0.08,
	timingSpread: 0.008,
	exactCuts: 0.006,
	fullSwingShare: 0.995,
	fullSwingAccuracy: 0.985,
	tipSpeed: 80,
	smoothJerk: 300,
	wildJerk: 40_000,
	headSpread: 0.005,
	metresFromOther: 0.015
};

export type Measures = Record<string, number>;

export interface CheckedPlay {
	flags: PlayFlag[];
	measures: Measures;
	movementHash: string;
	/** Where the sabers were at evenly spaced moments, in millimetres, to find near copies. */
	signature: number[];
}

const signatureMoments = 32;

function refuse(reason: string): never {
	throw new RequestError(422, `This play cannot have happened as recorded: ${reason}.`);
}

function mean(values: number[]): number {
	return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

function spread(values: number[]): number {
	const center = mean(values);
	return Math.sqrt(mean(values.map((value) => (value - center) ** 2)));
}

function quantile(values: number[], share: number): number {
	if (values.length === 0) return 0;
	const sorted = [...values].sort((first, second) => first - second);
	return sorted[Math.floor(share * (sorted.length - 1))];
}

function assertFrames(frames: Frame[], events: PlayEvent[]): void {
	if (frames.length < 2) refuse('it has no movement');
	const start = frames[0].seconds;
	const end = frames[frames.length - 1].seconds;
	if (frames.length / Math.max(1, end - start) < limits.framesPerSecond) {
		refuse('it has too few moments');
	}
	const hasGap = frames.some(
		({ seconds }, index) =>
			index > 0 && seconds - frames[index - 1].seconds > limits.secondsBetweenFrames
	);
	if (hasGap) refuse('a part of the movement is missing');
	const isOutside = events.some(
		({ seconds }) =>
			seconds < start - limits.secondsOutsideFrames || seconds > end + limits.secondsOutsideFrames
	);
	if (isOutside) refuse('notes were hit while nothing was recorded');
	const isOutOfReach = frames.some(({ head, sabers }) =>
		sabers.some((saber) => lengthOf(minus(saber.position, head.position)) > limits.metresFromHead)
	);
	if (isOutOfReach) refuse('a saber is out of reach');
}

interface CutFit {
	bladeDistance: number;
	speed: number;
	isOdd: boolean;
}

function fitOf(frames: Frame[], event: PlayEvent): CutFit {
	const { color, cutPoint, saberSpeed, beforeRating, afterRating } = event;
	const index = frameAt(frames, event.seconds);
	const bladeDistance = closestBlade(frames, index, color, cutPoint);
	const speed = tipSpeed(frames, index, color);
	const missingBefore =
		beforeRating * limits.degreesOfFullBefore - swingAngle(frames, index, color, -1);
	const missingAfter =
		afterRating * limits.degreesOfFullAfter - swingAngle(frames, index, color, 1);
	const isOdd =
		bladeDistance > limits.bladeFromCut ||
		saberSpeed > speed * limits.speedFactor + limits.speedSlack ||
		Math.max(missingBefore, missingAfter) > limits.degreesOfSlack;
	return { bladeDistance, speed, isOdd };
}

function assertCuts(fits: CutFit[], cuts: PlayEvent[]): void {
	const isLate = cuts.some(
		({ seconds, noteSeconds }) => Math.abs(seconds - noteSeconds) > limits.secondsAroundNote
	);
	if (isLate) refuse('notes were cut when they were not there');
	const oddCount = fits.filter(({ isOdd }) => isOdd).length;
	if (oddCount > Math.max(limits.oddCutsAlways, fits.length * limits.oddCutShare)) {
		refuse('the cuts do not fit the movement of the sabers');
	}
}

/** Third differences of a tip's way, which a tracked hand never keeps small. */
function jerks(frames: Frame[], color: number): number[] {
	const tips = frames.map(({ sabers }) => tipOf(sabers[color]));
	return frames.slice(3).map(({ seconds }, index) => {
		const step = Math.max(0.001, (seconds - frames[index].seconds) / 3);
		const [first, second, third, fourth] = tips.slice(index, index + 4);
		const change = [0, 1, 2].map(
			(axis) => fourth[axis] - 3 * third[axis] + 3 * second[axis] - first[axis]
		) as Vector;
		return lengthOf(change) / step ** 3;
	});
}

function headSpread(frames: Frame[]): number {
	const spreads = [0, 1, 2].map((axis) => spread(frames.map(({ head }) => head.position[axis])));
	return lengthOf(spreads as Vector);
}

function signatureOf(frames: Frame[], hits: ScoredPlay['hits']): number[] {
	const moments = hits.map(({ event }) => event.noteSeconds);
	const start = Math.min(...moments.slice(0, 1));
	const end = Math.max(start, ...moments.slice(-1));
	return Array.from({ length: signatureMoments }, (_, index) => {
		const moment = start + ((end - start) * index) / (signatureMoments - 1);
		const frame = frames[Math.min(frames.length - 1, frameAt(frames, moment))];
		return frame.sabers.flatMap((saber) => tipOf(saber).map((value) => Math.round(value * 1000)));
	}).flat();
}

/** Metres between the sabers of two plays of one chart, at the same moments. */
export function signatureDistance(first: number[], second: number[]): number {
	if (first.length !== second.length || first.length === 0) return Infinity;
	return mean(first.map((value, index) => Math.abs(value - second[index]))) / 1000;
}

export function isNearCopy(signature: number[], others: number[][]): boolean {
	return others.some((other) => signatureDistance(signature, other) < unusual.metresFromOther);
}

/** Of the movement alone, so that another head on the same movement is recognised. */
function movementHashOf(frames: Frame[]): string {
	const hash = createHash('sha256');
	for (const { head, sabers } of frames) {
		const positions = [head, ...sabers].flatMap(({ position }) => position);
		hash.update(positions.map((value) => Math.round(value * 1000)).join());
	}
	return hash.digest('hex');
}

function flagsOf(measures: Measures, accuracy: number): PlayFlag[] {
	const hasManyCuts = measures.cutCount >= unusual.fewestCuts;
	const isPerfect =
		measures.fullSwingShare > unusual.fullSwingShare && accuracy > unusual.fullSwingAccuracy;
	const isRaised: Partial<Record<PlayFlag, boolean>> = {
		oddCuts: measures.oddCuts > Math.max(unusual.oddCuts, measures.cutCount * unusual.oddCutShare),
		exactTiming: hasManyCuts && measures.timingSpread < unusual.timingSpread,
		exactCuts: hasManyCuts && measures.meanCutDistance < unusual.exactCuts,
		perfectSwings: hasManyCuts && isPerfect,
		fastSabers: measures.fastestTip > unusual.tipSpeed,
		smoothMovement: measures.usualJerk < unusual.smoothJerk,
		wildMovement: measures.usualJerk > unusual.wildJerk,
		stillHead: measures.headSpread < unusual.headSpread
	};
	return (Object.keys(isRaised) as PlayFlag[]).filter((flag) => isRaised[flag]);
}

/** Throws RequestError for a play that contradicts itself. */
export function checkPlay(recording: Recording, scored: ScoredPlay, accuracy: number): CheckedPlay {
	const { frames, events } = recording;
	assertFrames(frames, events);
	const cuts = scored.hits.map(({ event }) => event).filter(({ kind }) => kind === 'cut');
	const swings = cuts.filter(({ isLink }) => !isLink);
	const fits = swings.map((event) => fitOf(frames, event));
	assertCuts(fits, swings);
	const usedHands = [0, 1].filter((color) => swings.some((event) => event.color === color));
	const speeds = usedHands.flatMap((color) =>
		frames.map((_, index) => tipSpeed(frames, index, color))
	);
	const measures = {
		cutCount: swings.length,
		oddCuts: fits.filter(({ isOdd }) => isOdd).length,
		timingSpread: spread(swings.map(({ seconds, noteSeconds }) => seconds - noteSeconds)),
		meanCutDistance: mean(swings.map(({ cutDistance }) => cutDistance)),
		fullSwingShare: mean(
			swings.map(({ beforeRating, afterRating }) => Number(beforeRating + afterRating > 1.99))
		),
		meanBladeDistance: mean(fits.map(({ bladeDistance }) => bladeDistance)),
		fastestTip: quantile(speeds, 0.999),
		usualJerk: quantile(
			usedHands.flatMap((color) => jerks(frames, color)),
			0.5
		),
		headSpread: headSpread(frames)
	};
	return {
		flags: flagsOf(measures, accuracy),
		measures,
		movementHash: movementHashOf(frames),
		signature: signatureOf(frames, scored.hits)
	};
}
