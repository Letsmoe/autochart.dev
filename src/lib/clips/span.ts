/** Which part of a play goes into a clip. */
import { countUntil } from '#lib/preview/timeline.ts';
import type { PlayEvent } from '#lib/shared/rankings/recording.ts';

export const shortestSpanSeconds = 10;
export const longestSpanSeconds = 30;
export const suggestedSpanSeconds = 15;

export interface Span {
	start: number;
	length: number;
}

const stepSeconds = 0.5;
/** Cuts that interrupt the combo weigh this much against the others. */
const mistakeWeight = 4;

/** A span of a whole number of half seconds that lies within the play. */
export function fittedSpan({ start, length }: Span, playSeconds: number): Span {
	let fittedLength = Math.min(longestSpanSeconds, Math.max(shortestSpanSeconds, length));
	fittedLength = Math.min(fittedLength, playSeconds);
	const latest = Math.max(0, playSeconds - fittedLength);
	return { start: Math.min(latest, Math.max(0, start)), length: fittedLength };
}

/** Cuts and the longest run of them in a row count for a span, mistakes against it. */
function worthOf(events: PlayEvent[], { start, length }: Span): number {
	const secondsOf = (event: PlayEvent) => event.seconds;
	const first = countUntil(events, start, secondsOf);
	const end = countUntil(events, start + length, secondsOf);
	let cuts = 0;
	let run = 0;
	let longestRun = 0;
	for (let index = first; index < end; index++) {
		if (events[index].kind === 'cut') {
			cuts++;
			run++;
			longestRun = Math.max(longestRun, run);
			continue;
		}
		cuts -= mistakeWeight;
		run = 0;
	}
	return cuts + longestRun;
}

/** The densest part with a long combo. */
export function suggestedSpan(
	events: PlayEvent[],
	playSeconds: number,
	length = suggestedSpanSeconds
): Span {
	const counted = events
		.filter(({ kind }) => kind !== 'wallEnd')
		.toSorted((first, second) => first.seconds - second.seconds);
	let best = fittedSpan({ start: 0, length }, playSeconds);
	let bestWorth = worthOf(counted, best);
	for (let start = stepSeconds; start <= playSeconds - best.length; start += stepSeconds) {
		const span = { start, length: best.length };
		const worth = worthOf(counted, span);
		if (worth > bestWorth) {
			best = span;
			bestWorth = worth;
		}
	}
	return best;
}
