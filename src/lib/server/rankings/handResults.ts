/** How each hand did in one play. */
import { cutScore, type ScoredPlay } from './recalculatedScore';

export interface HandResults {
	leftNotes: number;
	/** Share of the cut points of the hand's notes, 0 to 1; a missed note has none. */
	leftAccuracy: number;
	rightNotes: number;
	rightAccuracy: number;
}

type Hit = ScoredPlay['hits'][number];

function shareOfPoints(hits: Hit[]): number {
	let earned = 0;
	let possible = 0;
	for (const { event, object } of hits) {
		const { before, center, after, fixed } = object.points;
		possible += before[1] + center + after[1] + fixed;
		if (event.kind === 'cut') earned += cutScore(event, object);
	}
	return earned / Math.max(1, possible);
}

/** `color` is the saber's: 0 is the left one. Links and bombs do not count. */
export function handResultsOf(hits: ScoredPlay['hits']): HandResults {
	const notes = hits.filter(({ object }) => object.kind === 'note');
	const left = notes.filter(({ object }) => object.color === 0);
	const right = notes.filter(({ object }) => object.color === 1);
	return {
		leftNotes: left.length,
		leftAccuracy: shareOfPoints(left),
		rightNotes: right.length,
		rightAccuracy: shareOfPoints(right)
	};
}
