/**
 * The beat grid of a level. Its first beat rarely falls on the song's start, so up to it the level runs at a
 * tempo that puts one whole number of beats before it.
 */
import type { ElementShow } from '#lib/elements/model.ts';
import {
	TempoMap,
	type BpmEvent,
	type Difficulty,
	type Level,
	type LevelObject
} from '#lib/level/index.ts';
import { listNames } from './operations';
import { retimedShow } from './showTempo';

export interface Grid {
	beatsPerMinute: number;
	/** Of some beat of the grid, from the song's start. */
	firstBeatSeconds: number;
}

const slowestBeats = 80;
const fastestBeats = 180;
const nearWholeTempo = 0.25;
const noOffsetSeconds = 0.005;

function median(values: number[]): number {
	const sorted = [...values].sort((first, second) => first - second);
	return sorted[Math.floor(sorted.length / 2)];
}

/** Seconds of one beat, fitted to all beats at once. */
function fittedPeriod(beatTimes: number[]): number {
	const gaps = beatTimes.slice(1).map((time, index) => time - beatTimes[index]);
	const typical = median(gaps);
	let count = 0;
	const counts = [0];
	for (const gap of gaps) {
		count += Math.max(1, Math.round(gap / typical));
		counts.push(count);
	}
	const meanCount = counts.reduce((sum, value) => sum + value, 0) / counts.length;
	const meanTime = beatTimes.reduce((sum, value) => sum + value, 0) / beatTimes.length;
	let covariance = 0;
	let variance = 0;
	counts.forEach((value, index) => {
		covariance += (value - meanCount) * (beatTimes[index] - meanTime);
		variance += (value - meanCount) ** 2;
	});
	return covariance / variance;
}

/** The grid that fits the beats heard in a song; undefined for too few of them. */
export function estimateGrid(beatTimes: number[]): Grid | undefined {
	if (beatTimes.length < 8) {
		return undefined;
	}
	let beatsPerMinute = 60 / fittedPeriod(beatTimes);
	if (!(beatsPerMinute > 0)) {
		return undefined;
	}
	while (beatsPerMinute < slowestBeats) {
		beatsPerMinute *= 2;
	}
	while (beatsPerMinute > fastestBeats) {
		beatsPerMinute /= 2;
	}
	if (Math.abs(beatsPerMinute - Math.round(beatsPerMinute)) < nearWholeTempo) {
		beatsPerMinute = Math.round(beatsPerMinute);
	}
	beatsPerMinute = Math.round(beatsPerMinute * 100) / 100;
	const period = 60 / beatsPerMinute;
	// Relative to the first beat, so that the remainders do not wrap around.
	const remainders = beatTimes.map((time) => {
		const beats = (time - beatTimes[0]) / period;
		return (beats - Math.round(beats)) * period;
	});
	let firstBeatSeconds = (beatTimes[0] + median(remainders)) % period;
	if (firstBeatSeconds < 0) {
		firstBeatSeconds += period;
	}
	return { beatsPerMinute, firstBeatSeconds: Math.round(firstBeatSeconds * 1000) / 1000 };
}

/** The tempo events of a level whose grid is the given one. */
export function gridEvents(grid: Grid): BpmEvent[] {
	const period = 60 / grid.beatsPerMinute;
	let offset = grid.firstBeatSeconds % period;
	if (offset < noOffsetSeconds || period - offset < noOffsetSeconds) {
		return [];
	}
	// A very short lead would need an absurd tempo, so it takes a whole beat more.
	if (offset < period / 2) {
		offset += period;
	}
	return [
		{ beat: 0, beatsPerMinute: 60 / offset },
		{ beat: 1, beatsPerMinute: grid.beatsPerMinute }
	];
}

export function gridOf(level: Level, difficulty: Difficulty): Grid {
	const events = difficulty.beatmap.bpmEvents;
	const tempo = new TempoMap(level.info.beatsPerMinute, events);
	const last = events[events.length - 1];
	if (last === undefined) {
		return { beatsPerMinute: level.info.beatsPerMinute, firstBeatSeconds: 0 };
	}
	const period = 60 / level.info.beatsPerMinute;
	const firstBeatSeconds = tempo.seconds(Math.ceil(last.beat)) % period;
	return {
		beatsPerMinute: level.info.beatsPerMinute,
		firstBeatSeconds: Math.round(firstBeatSeconds * 1000) / 1000
	};
}

/** Half of the time a note takes to arrive, as the game works it out. */
export function halfJumpBeats(
	beatsPerMinute: number,
	noteJumpSpeed: number,
	offset: number
): number {
	let beats = 4;
	while (((noteJumpSpeed * 60) / beatsPerMinute) * beats > 17.999) {
		beats /= 2;
	}
	return Math.max(0.25, beats + offset);
}

type Timed = LevelObject & { tailBeat?: number; duration?: number };

function retimed(item: Timed, convert: (beat: number) => number): Timed {
	const next = { ...item, beat: convert(item.beat) };
	if (item.tailBeat !== undefined) {
		next.tailBeat = convert(item.tailBeat);
	}
	if (item.duration !== undefined) {
		next.duration = convert(item.beat + item.duration) - next.beat;
	}
	return next;
}

function rounded(beat: number): number {
	return Math.round(beat * 10_000) / 10_000;
}

/** Finer, because a delay is added up for every copy. */
function showBeat(beat: number): number {
	return Math.round(beat * 1_000_000) / 1_000_000;
}

/** The note jump offset that keeps the notes in sight as long at another tempo. */
export function offsetAtTempo(
	difficulty: Difficulty,
	beatsPerMinute: number,
	otherBeatsPerMinute: number
): number {
	const { noteJumpSpeed, noteJumpOffset } = difficulty;
	const jumpSeconds =
		(halfJumpBeats(beatsPerMinute, noteJumpSpeed, noteJumpOffset) * 60) / beatsPerMinute;
	const jumpBeats = (jumpSeconds * otherBeatsPerMinute) / 60;
	return rounded(jumpBeats - halfJumpBeats(otherBeatsPerMinute, noteJumpSpeed, 0));
}

function retimedDifficulty(
	level: Level,
	difficulty: Difficulty,
	beatsPerMinute: number,
	events: BpmEvent[]
): Difficulty {
	const before = new TempoMap(level.info.beatsPerMinute, difficulty.beatmap.bpmEvents);
	const after = new TempoMap(beatsPerMinute, events);
	const convert = (beat: number) => rounded(after.beat(before.seconds(beat)));
	const beatmap = { ...difficulty.beatmap, bpmEvents: events };
	for (const name of listNames) {
		const items: Timed[] = beatmap[name];
		Object.assign(beatmap, { [name]: items.map((item) => retimed(item, convert)) });
	}
	const noteJumpOffset = offsetAtTempo(difficulty, level.info.beatsPerMinute, beatsPerMinute);
	return { ...difficulty, noteJumpOffset, beatmap };
}

/** The tempo events that a difficulty gets. */
type EventsFor = (difficulty: Difficulty) => BpmEvent[];

/** The light shows of the difficulties. Those that share one still do, unless their tempos differ. */
function retimedShows(
	level: Level,
	beatsPerMinute: number,
	eventsFor: EventsFor
): (ElementShow | undefined)[] {
	const known = new Map<ElementShow, Map<string, ElementShow>>();
	return level.difficulties.map((difficulty) => {
		const { elements, beatmap } = difficulty;
		if (elements === undefined) {
			return undefined;
		}
		const events = eventsFor(difficulty);
		const after = new TempoMap(beatsPerMinute, events);
		const byTempo = known.get(elements) || new Map<string, ElementShow>();
		known.set(elements, byTempo);
		const tempo = JSON.stringify([beatmap.bpmEvents, events]);
		const before = new TempoMap(level.info.beatsPerMinute, beatmap.bpmEvents);
		const convert = (beat: number) => showBeat(after.beat(before.seconds(beat)));
		const show = byTempo.get(tempo) || retimedShow(elements, convert);
		byTempo.set(tempo, show);
		return show;
	});
}

/** Other tempos for the level. Everything keeps its moment in the song. */
export function retimeTo(level: Level, beatsPerMinute: number, eventsFor: EventsFor): Level {
	const shows = retimedShows(level, beatsPerMinute, eventsFor);
	return {
		...level,
		info: { ...level.info, beatsPerMinute },
		difficulties: level.difficulties.map((difficulty, index) => {
			const next = retimedDifficulty(level, difficulty, beatsPerMinute, eventsFor(difficulty));
			const elements = shows[index];
			if (elements === undefined) {
				return next;
			}
			return { ...next, elements };
		})
	};
}

/** Another grid for the level. Everything keeps its moment in the song. */
export function retime(level: Level, grid: Grid): Level {
	const events = gridEvents(grid);
	return retimeTo(level, grid.beatsPerMinute, () => events);
}

export interface LevelTempo {
	beatsPerMinute: number;
	events: BpmEvent[];
	/** The events of the difficulties that have others than the first one. */
	others: Map<Difficulty, BpmEvent[]>;
}

export function tempoOf({ info, difficulties }: Level): LevelTempo {
	const [{ beatmap }] = difficulties;
	const usual = JSON.stringify(beatmap.bpmEvents);
	const others = new Map(
		difficulties
			.filter((difficulty) => JSON.stringify(difficulty.beatmap.bpmEvents) !== usual)
			.map((difficulty) => [difficulty, difficulty.beatmap.bpmEvents])
	);
	return { beatsPerMinute: info.beatsPerMinute, events: beatmap.bpmEvents, others };
}

/** The generator's own tolerance for calling a note on the beat. */
const snapSeconds = 0.025;
const snapDivisions = [4, 3];

function onGrid(beat: number, toleranceBeats: number): number {
	for (const divisions of snapDivisions) {
		const line = Math.round(beat * divisions) / divisions;
		if (Math.abs(line - beat) <= toleranceBeats) {
			return rounded(line);
		}
	}
	return beat;
}

export function snappedBeat(beat: number, beatsPerMinute: number): number {
	return onGrid(rounded(beat), (snapSeconds * beatsPerMinute) / 60);
}

/** Puts what is all but on a quarter or third of a beat exactly there, as a mapper would. */
export function snappedToGrid(level: Level): Level {
	const snap = (beat: number) => snappedBeat(beat, level.info.beatsPerMinute);
	const difficulties = level.difficulties.map((difficulty) => {
		const beatmap = { ...difficulty.beatmap };
		for (const name of listNames) {
			const items: Timed[] = beatmap[name];
			Object.assign(beatmap, { [name]: items.map((item) => retimed(item, snap)) });
		}
		return { ...difficulty, beatmap };
	});
	return { ...level, difficulties };
}
