/** Which lamps of a group an event box takes, and in which order. */
import type { LightFilter } from '#lib/level/index.ts';
import { chance } from './motion';

const everyNthType = 2;
// Bits of the filter's fields.
const keepOrder = 1;
const randomElements = 2;
const limitsDelays = 1;
const limitsValues = 2;

/** The lamps in runs that act as one, as many runs as the filter's chunks ask for. */
function chunksOf(lampCount: number, chunkCount: number): number[][] {
	let count = lampCount;
	if (chunkCount > 0 && chunkCount < lampCount) {
		count = chunkCount;
	}
	return Array.from({ length: count }, (_, chunk) => {
		const start = Math.floor((chunk * lampCount) / count);
		const end = Math.floor(((chunk + 1) * lampCount) / count);
		return Array.from({ length: end - start }, (_, offset) => start + offset);
	});
}

function selected(filter: LightFilter, chunks: number[][]): number[][] {
	if (filter.type === everyNthType) {
		const step = Math.max(1, filter.param1);
		return chunks.filter(
			(_, order) => order >= filter.param0 && (order - filter.param0) % step === 0
		);
	}
	const size = Math.ceil(chunks.length / Math.max(1, filter.param0));
	return chunks.slice(filter.param1 * size, (filter.param1 + 1) * size);
}

/** The same order for the same seed. */
function shuffled(chunks: number[][], seed: number): number[][] {
	const ranks = new Map(chunks.map((chunk, order) => [chunk, chance(seed, order)]));
	return [...chunks].sort((first, second) => Number(ranks.get(first)) - Number(ranks.get(second)));
}

function limited(filter: LightFilter, chunks: number[][]): number[][] {
	if (filter.limit > 0 && filter.limit < 1) {
		return chunks.slice(0, Math.ceil(chunks.length * filter.limit));
	}
	return chunks;
}

export interface FilteredLamps {
	/** Lamp numbers grouped by their place in the order of delays and spreads. */
	chunks: number[][];
	/** Over how many places the delays, and the spread of the values, run. */
	delayCount: number;
	valueCount: number;
}

/** The fields of the filter are described at `LightFilter`. */
export function filteredLamps(filter: LightFilter, lampCount: number): FilteredLamps {
	const all = chunksOf(lampCount, filter.chunks);
	if (filter.reversed === 1) {
		all.reverse();
	}
	const taken = selected(filter, all);
	let chunks = limited(filter, taken);
	if ((filter.randomType & randomElements) !== 0) {
		chunks = limited(filter, shuffled(taken, filter.seed));
	}
	if ((filter.randomType & keepOrder) !== 0) {
		const chosen = new Set(chunks);
		chunks = taken.filter((chunk) => chosen.has(chunk));
	}
	const counts = [taken.length, chunks.length];
	return {
		chunks,
		delayCount: counts[Number((filter.limitAffects & limitsDelays) !== 0)],
		valueCount: counts[Number((filter.limitAffects & limitsValues) !== 0)]
	};
}
