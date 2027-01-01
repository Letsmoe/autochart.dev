/** What the generator is told about a difficulty's notes when it writes only a span of it. */
import type { Continuation, GivenInstant, GivenNote } from '#lib/generation/types.ts';
import {
	columnCount,
	rowCount,
	TempoMap,
	type Difficulty,
	type Level,
	type Note
} from '#lib/level/index.ts';

export interface Span {
	firstSeconds: number;
	endSeconds: number;
}

/** The generator's own step in time. */
const instantSeconds = 0.01;
/** Longer without notes is a break in the song, which says nothing about how dense the notes are. */
const breakSeconds = 3;
/** Fewer say too little about how dense they are. */
const fewestInstants = 12;

export function isInSpan(seconds: number, span: Span): boolean {
	return seconds >= span.firstSeconds && seconds < span.endSeconds;
}

/** Some mods place notes outside the grid, which the generator does not know. */
export function isInGrid({ x, y, direction }: Note): boolean {
	const isWhole = Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(direction);
	const isInside = x >= 0 && x < columnCount && y >= 0 && y < rowCount;
	return isWhole && isInside && direction >= 0 && direction <= 8;
}

function withNote(instant: GivenInstant, note: Note): void {
	const given: GivenNote = [note.x, note.y, note.direction];
	if (note.color === 0) {
		instant.left = instant.left || given;
		return;
	}
	instant.right = instant.right || given;
}

function instantsOf(notes: Note[], tempo: TempoMap): GivenInstant[] {
	const instants: GivenInstant[] = [];
	for (const note of notes.filter(isInGrid)) {
		const seconds = tempo.seconds(note.beat);
		let latest = instants[instants.length - 1];
		if (latest === undefined || seconds - latest.seconds >= instantSeconds) {
			latest = { seconds, left: null, right: null };
			instants.push(latest);
		}
		withNote(latest, note);
	}
	return instants;
}

/** How many moments with notes come in a second, breaks left out. */
export function densityOf(instants: GivenInstant[]): number | undefined {
	if (instants.length < fewestInstants) {
		return undefined;
	}
	const gaps = instants
		.slice(1)
		.map((instant, index) => instant.seconds - instants[index].seconds)
		.filter((gap) => gap <= breakSeconds);
	const seconds = gaps.reduce((sum, gap) => sum + gap, 0);
	if (seconds === 0) {
		return undefined;
	}
	return gaps.length / seconds;
}

/**
 * Notes are expected in time order, as every beatmap in the editor has them. Without a density, the span gets that
 * of the notes around it.
 */
export function continuationOf(
	level: Level,
	difficulty: Difficulty,
	span: Span,
	density?: number
): Continuation {
	const { notes, bpmEvents } = difficulty.beatmap;
	const tempo = new TempoMap(level.info.beatsPerMinute, bpmEvents);
	const given = instantsOf(notes, tempo).filter(({ seconds }) => !isInSpan(seconds, span));
	if (density !== undefined) {
		return { ...span, given, instantsPerSecond: density };
	}
	return { ...span, given, instantsPerSecond: densityOf(given) };
}
