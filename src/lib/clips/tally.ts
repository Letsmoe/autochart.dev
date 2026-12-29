/**
 * Score, accuracy and combo after every event. The points are worked out from the recording alone and scaled
 * to end at the numbers of the leaderboard.
 */
import { countUntil } from '#lib/preview/timeline.ts';
import { Multiplier } from '#lib/shared/rankings/multiplier.ts';
import type { PlayEvent } from '#lib/shared/rankings/recording.ts';

export interface Tally {
	seconds: number;
	combo: number;
	score: number;
	/** From 0 to 1. */
	accuracy: number;
}

export interface FinalResult {
	score: number;
	accuracy: number;
}

const points = { before: 70, center: 15, after: 30, link: 20 };
const widestCut = 0.3;

interface Running {
	seconds: number;
	combo: number;
	earned: number;
	possible: number;
}

function earnedBy(event: PlayEvent): number {
	if (event.isLink) return points.link;
	const exactness = 1 - Math.min(1, event.cutDistance / widestCut);
	return (
		Math.round(points.before * event.beforeRating) +
		Math.round(points.center * exactness) +
		Math.round(points.after * event.afterRating)
	);
}

function bestOf(event: PlayEvent): number {
	if (event.isLink) return points.link;
	return points.before + points.center + points.after;
}

function running(events: PlayEvent[]): Running[] {
	const inOrder = events
		.filter(({ kind }) => kind !== 'wallEnd')
		.toSorted((first, second) => first.seconds - second.seconds);
	const earnedMultiplier = new Multiplier();
	const possibleMultiplier = new Multiplier();
	let combo = 0;
	let earned = 0;
	let possible = 0;
	return inOrder.map((event) => {
		const isNote = event.kind !== 'bomb' && event.kind !== 'wallStart';
		if (isNote) possible += bestOf(event) * possibleMultiplier.hit();
		if (event.kind === 'cut') {
			combo++;
			earned += earnedBy(event) * earnedMultiplier.hit();
		} else {
			combo = 0;
			earnedMultiplier.mistake();
		}
		return { seconds: event.seconds, combo, earned, possible };
	});
}

export class PlayTally {
	private readonly entries: Tally[];

	constructor(events: PlayEvent[], final: FinalResult) {
		const entries = running(events);
		const last = entries.at(-1) || { earned: 0, possible: 0 };
		const scoreScale = final.score / Math.max(1, last.earned);
		const lastShare = last.earned / Math.max(1, last.possible);
		const accuracyScale = final.accuracy / Math.max(1e-6, lastShare);
		this.entries = entries.map(({ seconds, combo, earned, possible }) => ({
			seconds,
			combo,
			score: Math.round(earned * scoreScale),
			accuracy: Math.min(1, (earned / Math.max(1, possible)) * accuracyScale)
		}));
	}

	at(seconds: number): Tally {
		const count = countUntil(this.entries, seconds, (entry) => entry.seconds);
		if (count === 0) return { seconds: 0, combo: 0, score: 0, accuracy: 1 };
		return this.entries[count - 1];
	}
}
