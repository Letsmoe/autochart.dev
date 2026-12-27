/** What a show should be like in every stretch of its song, from how the song goes: calm, lively, new or as before. */
import { measuresPerStretch } from './songMeasures';

/** How the network is asked for a stretch, next to what it hears. Each from 0 to 1. */
interface Wish {
	/** Compared to the shows of mappers: how many thin lines, how orderly, how many formations. */
	lines: number;
	order: number;
	variety: number;
	/** The share of formations that pulse or move, that are new here, and how many there are. */
	liveliness: number;
	change: number;
	fullness: number;
}

export interface PlannedStretch {
	/** The measures and the wish, as the network takes them. */
	input: number[];
	/** An earlier stretch that sounds the same and looks the same therefore. */
	like: number | undefined;
	/** From 0 to 1, how much is going on in the song. */
	energy: number;
	/** From 0 to 1, how much should be new here. */
	change: number;
}

const partStretches = 4;
const sameSound = 0.075;
/** The share of a song that may look like something before, for a song may sound the same all along. */
const mostRepeated = 0.33;
const clearChange = 0.11;
// Where songMeasures.ts puts them
const [firstLevel, levelCount] = [8, 4];
const changeFromBefore = 14;

function clamped(value: number): number {
	return Math.min(1, Math.max(0, value));
}

function energies(song: number[][]): number[] {
	const levels = song.map((measures) => {
		const [low, middle, high, onsets] = measures.slice(firstLevel, firstLevel + levelCount);
		return 0.35 * low + 0.2 * middle + 0.2 * high + 0.25 * onsets;
	});
	const [quietest, loudest] = [Math.min(...levels), Math.max(...levels)];
	return levels.map((level) => clamped((level - quietest) / Math.max(0.05, loudest - quietest)));
}

function partDistance(song: number[][], first: number, second: number): number {
	const beats = song
		.slice(first, first + partStretches)
		.flatMap((measures, index) =>
			measures
				.slice(0, firstLevel + levelCount)
				.map((value, at) => value - song[second + index][at])
		);
	return beats.reduce((sum, value) => sum + Math.abs(value), 0) / beats.length;
}

interface Likeness {
	part: number;
	earlier: number;
	distance: number;
}

/** The earlier part of the song that sounds most like this one. */
function closestPart(song: number[][], part: number): Likeness {
	const closest: Likeness = { part, earlier: 0, distance: Infinity };
	// The part right before is left out, so that a long drop goes on instead of starting again
	for (let earlier = 0; earlier < part - 1; earlier++) {
		const distance = partDistance(song, part * partStretches, earlier * partStretches);
		if (distance < closest.distance) {
			Object.assign(closest, { earlier, distance });
		}
	}
	return closest;
}

/** The first stretches of the parts that look like an earlier one, with those of the earlier ones. */
function repeatedParts(song: number[][]): Map<number, number> {
	const parts = Math.floor(song.length / partStretches);
	const alike = Array.from({ length: parts }, (_, part) => closestPart(song, part))
		.filter(({ distance }) => distance < sameSound)
		.toSorted((first, second) => first.distance - second.distance)
		.slice(0, Math.floor(parts * mostRepeated));
	return new Map(alike.map(({ part, earlier }) => [part, earlier]));
}

function changeWish(measures: number[], stretch: number): number {
	if (stretch === 0 || measures[changeFromBefore] > clearChange) {
		return 0.9;
	}
	if (stretch % partStretches === 0) {
		return 0.7;
	}
	return 0.1;
}

/** `amount` goes from 0, sparse, to 1, full. */
export function plannedStretches(song: number[][], amount: number): PlannedStretch[] {
	const energy = energies(song);
	const repeated = repeatedParts(song);
	return song.map((measures, stretch) => {
		const wish: Wish = {
			lines: 0.95,
			order: 0.95,
			variety: 0.75,
			liveliness: clamped(0.15 + 0.85 * energy[stretch]),
			change: changeWish(measures, stretch),
			fullness: clamped(0.2 + 0.45 * energy[stretch] + 0.6 * (amount - 0.5))
		};
		const like = repeated.get(Math.floor(stretch / partStretches));
		const planned = {
			input: [...measures.slice(0, measuresPerStretch), ...Object.values<number>({ ...wish })],
			energy: energy[stretch],
			change: wish.change
		};
		if (like === undefined) {
			return { ...planned, like };
		}
		return { ...planned, like: like * partStretches + (stretch % partStretches) };
	});
}
