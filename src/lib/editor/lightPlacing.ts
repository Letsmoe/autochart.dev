/** Putting light events on tracks. */
import type { Beatmap, LevelObject } from '#lib/level/index.ts';
import { listOfTrack, newEvent, trackEvents, type LightBrush, type Track } from './lighting';
import { insert, remove, type Edit } from './operations';

const beatTolerance = 0.002;

/** What a new event is like. */
export interface LightToPlace {
	brush: LightBrush;
	/** For rings and lasers. */
	value: number;
}

function isAt(beats: number[]): (event: LevelObject) => boolean {
	return (event) => beats.some((beat) => Math.abs(event.beat - beat) < beatTolerance);
}

/** An event on each track at each of the beats, in place of what is there. */
export function withLights(
	beatmap: Beatmap,
	tracks: Track[],
	beats: number[],
	{ brush, value }: LightToPlace
): Edit {
	const taken = trackEvents(beatmap, tracks).flatMap((events) => events.filter(isAt(beats)));
	let result = remove(beatmap, new Set(taken)).beatmap;
	const selection = new Set<LevelObject>();
	for (const track of tracks) {
		const events = beats.map((beat) => newEvent(track, beat, brush, value));
		result = insert(result, listOfTrack(track), events).beatmap;
		events.forEach((event) => selection.add(event));
	}
	return { beatmap: result, selection };
}

/** Every line of the grid from one beat to another, both included, whichever comes first. */
export function gridLines(start: number, end: number, snap: number): number[] {
	const first = Math.round(Math.min(start, end) * snap);
	const last = Math.round(Math.max(start, end) * snap);
	return Array.from({ length: last - first + 1 }, (_, index) => (first + index) / snap);
}
