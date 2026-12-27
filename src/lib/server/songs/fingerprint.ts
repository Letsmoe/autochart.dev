/**
 * Telling whether two songs are the same recording, by their Chromaprint fingerprints.
 *
 * A fingerprint is a list of 32-bit items, about eight for each second. The same recording gives nearly the
 * same items whatever its file format, volume or quality, only shifted if something was added or cut off at
 * its start. Songs that were sped up, pitched or played anew give others.
 */

/** About five seconds, compared as one. */
const blockItems = 40;
const secondsPerItem = 0.1238;
/** Unrelated music differs in about half of the bits, and rarely in less than a third. */
const matchingBitErrorRate = 0.25;
/** Silence and held tones repeat a few items and would match each other in any song. */
const leastDistinctItems = 8;
/** Of the shorter song. */
const matchingShare = 0.5;

/** The highest bits of an item, which are the same more often than all of them. */
const termShift = 4;
/** One in this many terms is kept for the search, always the same ones. */
const termSampling = 2;
const alignmentsTried = 5;

export interface Resemblance {
	/** How much of the recording the songs have in common. */
	matchedSeconds: number;
	/** The same as a share of the shorter song, from 0 to 1. */
	share: number;
}

function termOf(item: number): number {
	return item >>> termShift;
}

/** Spreads the terms evenly, so that sampling does not favour a kind of sound. */
function isSampled(term: number): boolean {
	return (Math.imul(term, 0x9e3779b1) >>> 16) % termSampling === 0;
}

/** What the database is searched by: songs that share none of these are not worth comparing. */
export function searchTerms(fingerprint: Uint32Array): number[] {
	const terms = [...fingerprint].map(termOf).filter(isSampled);
	return [...new Set(terms)];
}

function positionsByTerm(fingerprint: Uint32Array): Map<number, number[]> {
	const positions = new Map<number, number[]>();
	fingerprint.forEach((item, index) => {
		const known = positions.get(termOf(item)) || [];
		known.push(index);
		positions.set(termOf(item), known);
	});
	return positions;
}

/** The shifts between the songs that bring the most equal terms together. */
function likelyAlignments(first: Uint32Array, second: Uint32Array): number[] {
	const positions = positionsByTerm(first);
	const votes = new Map<number, number>();
	second.forEach((item, index) => {
		for (const position of positions.get(termOf(item)) || []) {
			const shift = position - index;
			votes.set(shift, (votes.get(shift) || 0) + 1);
		}
	});
	const ranked = [...votes].sort((one, other) => other[1] - one[1]);
	return ranked.slice(0, alignmentsTried).map(([shift]) => shift);
}

function bitCount(value: number): number {
	let bits = value - ((value >>> 1) & 0x55555555);
	bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
	return (((bits + (bits >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function isSameBlock(first: Uint32Array, second: Uint32Array): boolean {
	if (new Set(first).size < leastDistinctItems) return false;
	const differing = first.reduce(
		(sum, item, index) => sum + bitCount((item ^ second[index]) >>> 0),
		0
	);
	return differing <= matchingBitErrorRate * blockItems * 32;
}

function matchingItems(first: Uint32Array, second: Uint32Array, shift: number): number {
	const end = Math.min(first.length, second.length + shift) - blockItems;
	let matching = 0;
	for (let start = Math.max(0, shift); start <= end; start += blockItems) {
		const block = first.subarray(start, start + blockItems);
		const other = second.subarray(start - shift, start - shift + blockItems);
		if (isSameBlock(block, other)) matching += blockItems;
	}
	return matching;
}

export function resemblance(first: Uint32Array, second: Uint32Array): Resemblance {
	const shorterItems = Math.min(first.length, second.length);
	if (shorterItems < blockItems) return { matchedSeconds: 0, share: 0 };
	const matching = likelyAlignments(first, second).map((shift) =>
		matchingItems(first, second, shift)
	);
	const most = Math.max(0, ...matching);
	return { matchedSeconds: most * secondsPerItem, share: most / shorterItems };
}

export function isSameRecording(first: Uint32Array, second: Uint32Array): boolean {
	return resemblance(first, second).share >= matchingShare;
}
