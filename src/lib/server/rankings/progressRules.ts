/** The weeks of a player's progress, and what has improved by more than chance. */
import {
	progressRanges,
	type ProgressRange,
	type ProgressWeek
} from '#lib/shared/rankings/progress.ts';
import type { HandResults } from './handResults';

export const improvementRules = {
	/** In the earlier and in the later half of the range. */
	fewestPlaysPerSide: 8,
	/** Of one range of stars on each side, to be compared. */
	fewestPlaysPerStarBand: 3,
	starBandWidth: 0.5,
	/** With fewer notes a hand's share says little. */
	fewestNotesPerHand: 20,
	leastAccuracyGain: 0.01,
	leastHandGain: 0.01,
	leastStarsGain: 0.5,
	leastSpeedGain: 0.3,
	standardErrorsAboveNoise: 2,
	mostSentences: 2
};

export interface PlaySample {
	playedAt: Date;
	accuracy: number;
	stars: number;
	notesPerSecond: number;
	handResults?: HandResults;
}

type HandPlay = PlaySample & { handResults: HandResults };

interface Halves<Play> {
	earlier: Play[];
	later: Play[];
}

interface Gain {
	gain: number;
	standardError: number;
}

interface BandComparison extends Gain {
	weight: number;
	earlierCount: number;
	laterCount: number;
}

const day = 86_400_000;
const week = 7 * day;
/** The first day of 1970 was a Thursday. */
const daysSinceMonday = 3 * day;

function weekNumber(date: Date): number {
	return Math.floor((date.getTime() + daysSinceMonday) / week);
}

function weekStartOf(number: number): Date {
	return new Date(number * week - daysSinceMonday);
}

function mean(values: number[]): number {
	return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]): number {
	const sorted = [...values].sort((first, second) => first - second);
	const middle = (sorted.length - 1) / 2;
	return (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2;
}

function varianceOfMean(values: number[]): number {
	const center = mean(values);
	const squares = values.reduce((sum, value) => sum + (value - center) ** 2, 0);
	return squares / Math.max(1, values.length - 1) / values.length;
}

/** The beginning of the range; undefined for everything. */
function rangeStart(range: ProgressRange, now: Date): Date | undefined {
	const weeks = progressRanges.find(({ id }) => id === range)?.weeks;
	if (weeks === undefined) return undefined;
	return weekStartOf(weekNumber(now) - weeks + 1);
}

export function samplesInRange(samples: PlaySample[], range: ProgressRange, now: Date) {
	const start = rangeStart(range, now);
	if (!start) return samples;
	return samples.filter(({ playedAt }) => playedAt >= start);
}

/** Share of the notes of one hand, over several plays. */
function handAccuracy(plays: HandPlay[], hand: 'left' | 'right'): number | undefined {
	const notes = plays.reduce((sum, { handResults }) => sum + handResults[`${hand}Notes`], 0);
	if (notes === 0) return undefined;
	const earned = plays.reduce(
		(sum, { handResults }) => sum + handResults[`${hand}Notes`] * handResults[`${hand}Accuracy`],
		0
	);
	return earned / notes;
}

function hasHands(sample: PlaySample): sample is HandPlay {
	return sample.handResults !== undefined;
}

function weekOf(number: number, samples: PlaySample[]): ProgressWeek {
	const weekStart = weekStartOf(number).toISOString().slice(0, 10);
	const plays = samples.filter(({ playedAt }) => weekNumber(playedAt) === number);
	if (plays.length === 0) return { weekStart, playCount: 0 };
	const handPlays = plays.filter(hasHands);
	return {
		weekStart,
		playCount: plays.length,
		accuracy: mean(plays.map(({ accuracy }) => accuracy)),
		stars: median(plays.map(({ stars }) => stars)),
		notesPerSecond: median(plays.map(({ notesPerSecond }) => notesPerSecond)),
		leftAccuracy: handAccuracy(handPlays, 'left'),
		rightAccuracy: handAccuracy(handPlays, 'right')
	};
}

/** Every week of the range up to this one, those without plays too. `samples` are oldest first. */
export function weeksOf(samples: PlaySample[], range: ProgressRange, now: Date): ProgressWeek[] {
	const shown = samplesInRange(samples, range, now);
	if (shown.length === 0) return [];
	const start = rangeStart(range, now) || shown[0].playedAt;
	const first = weekNumber(start);
	const count = weekNumber(now) - first + 1;
	return Array.from({ length: count }, (_, index) => weekOf(first + index, shown));
}

function halvesOf(samples: PlaySample[], start: Date, now: Date): Halves<PlaySample> {
	const middle = (start.getTime() + now.getTime()) / 2;
	return {
		earlier: samples.filter(({ playedAt }) => playedAt.getTime() < middle),
		later: samples.filter(({ playedAt }) => playedAt.getTime() >= middle)
	};
}

function starBand({ stars }: PlaySample): number {
	return Math.floor(stars / improvementRules.starBandWidth);
}

function compareBand(earlier: number[], later: number[]): BandComparison | undefined {
	const fewest = Math.min(earlier.length, later.length);
	if (fewest < improvementRules.fewestPlaysPerStarBand) return undefined;
	return {
		gain: mean(later) - mean(earlier),
		standardError: Math.sqrt(varianceOfMean(earlier) + varianceOfMean(later)),
		weight: fewest,
		earlierCount: earlier.length,
		laterCount: later.length
	};
}

/**
 * How much higher the later plays are, comparing only plays of the same band, so that another mix of levels
 * changes nothing. Undefined if too few plays can be compared.
 */
function gainBetween<Play extends PlaySample>(
	{ earlier, later }: Halves<Play>,
	valueOf: (play: Play) => number,
	bandOf: (play: Play) => number
): Gain | undefined {
	const valuesOf = (plays: Play[], band: number) =>
		plays.filter((play) => bandOf(play) === band).map(valueOf);
	const bands = [...new Set(earlier.map(bandOf))]
		.map((band) => compareBand(valuesOf(earlier, band), valuesOf(later, band)))
		.filter((comparison) => comparison !== undefined);
	const fewest = improvementRules.fewestPlaysPerSide;
	const earlierCount = bands.reduce((sum, band) => sum + band.earlierCount, 0);
	const laterCount = bands.reduce((sum, band) => sum + band.laterCount, 0);
	if (earlierCount < fewest || laterCount < fewest) return undefined;
	const weight = bands.reduce((sum, band) => sum + band.weight, 0);
	const gain = bands.reduce((sum, band) => sum + band.weight * band.gain, 0) / weight;
	const squares = bands.reduce((sum, band) => sum + (band.weight * band.standardError) ** 2, 0);
	return { gain, standardError: Math.sqrt(squares) / weight };
}

function isRealGain(found: Gain | undefined, least: number): boolean {
	if (!found) return false;
	const noise = improvementRules.standardErrorsAboveNoise * found.standardError;
	return found.gain >= least && found.gain > noise;
}

function hasEnoughNotes(sample: PlaySample): sample is HandPlay {
	if (!hasHands(sample)) return false;
	const { leftNotes, rightNotes } = sample.handResults;
	return Math.min(leftNotes, rightNotes) >= improvementRules.fewestNotesPerHand;
}

/** The gap between the hands is taken within each play, where both had the same level. */
function catchingUpSentence(halves: Halves<PlaySample>): string | undefined {
	const earlier = halves.earlier.filter(hasEnoughNotes);
	const later = halves.later.filter(hasEnoughNotes);
	if (earlier.length < improvementRules.fewestPlaysPerSide) return undefined;
	const leftLead = mean(
		earlier.map(({ handResults }) => handResults.leftAccuracy - handResults.rightAccuracy)
	);
	if (Math.abs(leftLead) < improvementRules.leastHandGain) return undefined;
	let weaker: 'left' | 'right' = 'left';
	let stronger: 'left' | 'right' = 'right';
	if (leftLead > 0) [weaker, stronger] = [stronger, weaker];
	const accuracyOfWeaker = ({ handResults }: HandPlay) => handResults[`${weaker}Accuracy`];
	const closeness = ({ handResults }: HandPlay) =>
		handResults[`${weaker}Accuracy`] - handResults[`${stronger}Accuracy`];
	const compared = { earlier, later };
	const closing = gainBetween(compared, closeness, starBand);
	const ofWeaker = gainBetween(compared, accuracyOfWeaker, starBand);
	// The stronger hand getting worse closes the gap as well, which is nothing to praise
	if (!isRealGain(closing, improvementRules.leastHandGain)) return undefined;
	if (!ofWeaker || ofWeaker.gain <= 0) return undefined;
	return `Your ${weaker} hand is catching up.`;
}

function accuracySentence(halves: Halves<PlaySample>): string | undefined {
	const found = gainBetween(halves, ({ accuracy }) => accuracy, starBand);
	if (!isRealGain(found, improvementRules.leastAccuracyGain)) return undefined;
	return 'You are more accurate on levels of similar difficulty.';
}

function starsSentence(halves: Halves<PlaySample>): string | undefined {
	const found = gainBetween(
		halves,
		({ stars }) => stars,
		() => 0
	);
	if (!isRealGain(found, improvementRules.leastStarsGain)) return undefined;
	return 'You are getting through harder levels.';
}

function speedSentence(halves: Halves<PlaySample>): string | undefined {
	const found = gainBetween(
		halves,
		({ notesPerSecond }) => notesPerSecond,
		() => 0
	);
	if (!isRealGain(found, improvementRules.leastSpeedGain)) return undefined;
	return 'You are keeping up with faster levels.';
}

/** Only what got better. `samples` are oldest first. */
export function improvementsOf(samples: PlaySample[], range: ProgressRange, now: Date): string[] {
	const shown = samplesInRange(samples, range, now);
	if (shown.length === 0) return [];
	const start = rangeStart(range, now) || shown[0].playedAt;
	const halves = halvesOf(shown, start, now);
	const sentences = [
		catchingUpSentence(halves),
		accuracySentence(halves),
		starsSentence(halves),
		speedSentence(halves)
	].filter((sentence) => sentence !== undefined);
	return sentences.slice(0, improvementRules.mostSentences);
}
