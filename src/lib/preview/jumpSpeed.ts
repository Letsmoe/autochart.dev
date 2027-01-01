/** The note jump speed over the course of a level. */
import type { JumpSpeedEvent, TempoMap } from '#lib/level/index.ts';
import { eased } from './lights/easing';

const slowest = 1;

/** What each event leads to, with the speed of the one before for those that keep it. */
function changeOf(events: readonly JumpSpeedEvent[], index: number): number {
	let source = index;
	while (source >= 0 && events[source].usePrevious === 1) {
		source -= 1;
	}
	if (source < 0) {
		return 0;
	}
	return events[source].change;
}

/** What is added to the difficulty's speed. An event is where the change that leads to it is over. */
export function jumpSpeedChange(
	events: readonly JumpSpeedEvent[],
	tempo: TempoMap,
	seconds: number
): number {
	const nextIndex = events.findIndex(({ beat }) => tempo.seconds(beat) > seconds);
	if (nextIndex < 0) {
		return changeOf(events, events.length - 1);
	}
	const from = changeOf(events, nextIndex - 1);
	const next = events[nextIndex];
	if (next.easing < 0 || next.usePrevious === 1) {
		return from;
	}
	let startSeconds = 0;
	if (nextIndex > 0) {
		startSeconds = tempo.seconds(events[nextIndex - 1].beat);
	}
	const share = (seconds - startSeconds) / (tempo.seconds(next.beat) - startSeconds);
	return from + (next.change - from) * eased(next.easing, Math.max(0, share));
}

/** All notes on their way change their speed at once; how long they take stays the same. */
export function withJumpSpeed<Jump extends { speed: number }>(jump: Jump, change: number): Jump {
	return { ...jump, speed: Math.max(slowest, jump.speed + change) };
}
