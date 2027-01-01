/**
 * A difficulty's notes as the model that turns the player learned them: moments with at most one note for each
 * hand. Several notes cut in one motion are the one that the saber meets first. Must do the same as instants.py
 * of the model's training.
 */
import type { GivenNote, InstantInFrames } from '#lib/generation/types.ts';
import { CutDirection, type Note, type TempoMap } from '#lib/level/index.ts';
import { isInGrid } from './continuation';

const framesPerSecond = 100;
const sameInstantSeconds = 0.01;
const sameSwingSeconds = 0.06;

const diagonal = Math.SQRT1_2;
/** To the right and up, by cut direction. */
const directionVectors = [
	[0, 1],
	[0, -1],
	[-1, 0],
	[1, 0],
	[-diagonal, diagonal],
	[diagonal, diagonal],
	[-diagonal, -diagonal],
	[diagonal, -diagonal]
];

interface TimedNote {
	seconds: number;
	note: Note;
}

/** Halves go to the even number, as in Python. */
function rounded(value: number): number {
	const below = Math.floor(value);
	if (value - below === 0.5) {
		return below + (below % 2);
	}
	return Math.round(value);
}

function continuesSwing(previous: TimedNote, next: TimedNote): boolean {
	const gap = next.seconds - previous.seconds;
	if (gap < sameInstantSeconds) return true;
	if (gap >= sameSwingSeconds) return false;
	const directions = [previous.note.direction, next.note.direction];
	return directions[0] === directions[1] || directions.includes(CutDirection.any);
}

/** Of the notes at the swing's start, the one furthest against the cut direction. */
function firstMet(swing: TimedNote[]): TimedNote {
	const start = swing.filter(({ seconds }) => seconds - swing[0].seconds < sameInstantSeconds);
	const directed = start.find(({ note }) => note.direction !== CutDirection.any);
	if (directed === undefined) {
		return start[0];
	}
	const { direction } = directed.note;
	const [right, up] = directionVectors[direction];
	const along = ({ note }: TimedNote) => note.x * right + note.y * up;
	const nearest = Math.min(...start.map(along));
	const first = start.find((timed) => along(timed) === nearest) as TimedNote;
	return { seconds: first.seconds, note: { ...first.note, direction } };
}

function swingsOf(notes: TimedNote[], color: number): TimedNote[] {
	const swings: TimedNote[][] = [];
	for (const timed of notes.filter(({ note }) => note.color === color)) {
		const latest = swings.at(-1);
		if (latest !== undefined && continuesSwing(latest[latest.length - 1], timed)) {
			latest.push(timed);
		} else {
			swings.push([timed]);
		}
	}
	return swings.map(firstMet);
}

/** Unless the hand already has a note there. */
function addNote(instant: InstantInFrames, { color, x, y, direction }: Note): void {
	const given: GivenNote = [x, y, direction];
	if (color === 0) {
		instant[1] ??= given;
		return;
	}
	instant[2] ??= given;
}

export function turningInstants(notes: Note[], tempo: TempoMap): InstantInFrames[] {
	const timed = notes
		.filter(isInGrid)
		.map((note) => ({ seconds: tempo.seconds(note.beat), note }))
		.sort((first, second) => first.seconds - second.seconds);
	const swings = [...swingsOf(timed, 0), ...swingsOf(timed, 1)];
	swings.sort((first, second) => first.seconds - second.seconds);

	const instants: InstantInFrames[] = [];
	let previousSeconds = -Infinity;
	for (const { seconds, note } of swings) {
		const frame = rounded(seconds * framesPerSecond);
		const latest = instants.at(-1);
		const isSame = seconds - previousSeconds < sameInstantSeconds || latest?.[0] === frame;
		if (latest !== undefined && isSame) {
			addNote(latest, note);
			continue;
		}
		const instant: InstantInFrames = [frame, null, null];
		addNote(instant, note);
		instants.push(instant);
		previousSeconds = seconds;
	}
	return instants;
}

/** The beat of the first note that belongs to an instant, whose frame is rounded. */
export function beatOfInstant(beats: number[], frame: number, tempo: TempoMap): number {
	const earliest = (frame - 0.5 - 1e-6) / framesPerSecond;
	return beats.find((beat) => tempo.seconds(beat) >= earliest) as number;
}
