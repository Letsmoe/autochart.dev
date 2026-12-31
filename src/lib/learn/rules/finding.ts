/** What a lesson finds wrong with a level, and what its rules look at. */
import type { Beatmap, Note, TempoMap } from '#lib/level/index.ts';
import type { Song } from '../songs.ts';

export interface Finding {
	/** Missing for what concerns the whole section. */
	beat?: number;
	message: string;
}

export interface Work {
	beatmap: Beatmap;
	song: Song;
	tempo: TempoMap;
}

export type Rule = (work: Work) => Finding[];

/** The beats the learner works on, after the count-in bar. */
export interface Section {
	first: number;
	end: number;
}

export const beatTolerance = 0.02;

export function handName(color: number): string {
	return ['left', 'right'][color];
}

export function beatText(beat: number): string {
	return `beat ${Math.round(beat * 100) / 100}`;
}

export function at(beat: number, message: string): Finding {
	return { beat, message };
}

export function isOn(beat: number, beats: number[]): boolean {
	return beats.some((other) => Math.abs(other - beat) < beatTolerance);
}

export function within(beat: number, { first, end }: Section): boolean {
	return beat > first - beatTolerance && beat < end - beatTolerance;
}

export function secondsBetween(work: Work, first: number, second: number): number {
	return work.tempo.seconds(second) - work.tempo.seconds(first);
}

export function byBeat(first: { beat: number }, second: { beat: number }): number {
	return first.beat - second.beat;
}

/** The beats that have a note, however many. */
export function moments(notes: Note[]): number[] {
	const beats: number[] = [];
	for (const note of [...notes].sort(byBeat)) {
		if (beats.length === 0 || note.beat - beats[beats.length - 1] >= beatTolerance) {
			beats.push(note.beat);
		}
	}
	return beats;
}
